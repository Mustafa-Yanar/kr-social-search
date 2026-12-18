import "dotenv/config";
import { createClient } from "@supabase/supabase-js";
import {
  expandSearchQueries,
  getAiEngineLabel,
  rankAndFilterResults,
} from "./llm.js";
import { searchAllPlatforms } from "./providers/index.js";
import { enrichMissingMetrics } from "./enrich.js";
import { applyCustomScoring } from "./scoring.js";

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error(
    "[HATA] .env dosyasında SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY zorunludur."
  );
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});

const activeJobIds = new Set();
let isProcessingQueue = false;
const jobQueue = [];

async function updateJob(id, patch) {
  const { error } = await supabase
    .from("search_jobs")
    .update(patch)
    .eq("id", id);

  if (error) {
    console.error(`[job:${id}] Güncelleme hatası:`, error.message);
  }
}

async function processJob(job) {
  const { id, query, provider, platforms, user_email } = job;
  const aiEngine = job.ai_engine || "agy";
  const aiLabel = getAiEngineLabel(aiEngine);
  console.log(
    `\n▶ Yeni arama [${id.slice(0, 8)}] (${user_email}) | ai=${aiEngine} | sağlayıcı=${provider} | "${query}"`
  );

  try {
    // 1. Atomik kilit: Aynı anda birden fazla worker açıksa yalnızca biri işi devralır
    const { data: claimed, error: claimError } = await supabase
      .from("search_jobs")
      .update({
        status: "expanding",
        status_detail: `${aiLabel} platformlara özel arama sorgularını üretiyor...`,
      })
      .eq("id", id)
      .eq("status", "pending")
      .select("id")
      .maybeSingle();

    if (claimError) {
      throw new Error(`İş kilitlenemedi: ${claimError.message}`);
    }
    if (!claimed) {
      console.log(`  ↷ İş [${id.slice(0, 8)}] başka bir worker tarafından alınmış, atlandı.`);
      return;
    }

    const generatedQueries = await expandSearchQueries(query, platforms, aiEngine);
    console.log("  ✓ Sorgular üretildi:", JSON.stringify(generatedQueries));

    // 2. Platformlarda paralel arama yap
    await updateJob(id, {
      status: "searching",
      status_detail: `Platformlar taranıyor (${platforms.join(", ")})...`,
      generated_queries: generatedQueries,
    });

    const { items: rawItems, errors } = await searchAllPlatforms({
      provider,
      platforms,
      generatedQueries,
    });

    if (rawItems.length === 0 && errors.length > 0) {
      throw new Error(errors.join(" | "));
    }

    console.log(`  ✓ ${rawItems.length} aday video bulundu.`);

    // 3. Eksik metrik varsa (ör. Serper) lokal yt-dlp ile tamamla
    const enrichedItems = await enrichMissingMetrics(rawItems);

    // 4. Seçili AI CLI ile alaka eleme & kısa özet
    await updateJob(id, {
      status: "ranking",
      status_detail: `${aiLabel} ${enrichedItems.length} videoyu analiz edip sıralıyor...`,
    });

    const rankedItems = await rankAndFilterResults(query, enrichedItems, aiEngine);

    // 5. İleride eklenecek özel puanlama kancası (şimdilik passthrough)
    const finalItems = applyCustomScoring(rankedItems);

    await updateJob(id, {
      status: "done",
      status_detail:
        errors.length > 0
          ? `Tamamlandı (bazı platform uyarıları: ${errors.join(" ; ")})`
          : "Tamamlandı",
      results: finalItems,
      error_message: errors.length > 0 ? errors.join(" | ") : null,
      completed_at: new Date().toISOString(),
    });

    console.log(`  ✓ İş tamamlandı: ${finalItems.length} video kaydedildi.`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`  ✗ İş hatası [${id.slice(0, 8)}]:`, message);
    await updateJob(id, {
      status: "error",
      status_detail: "Hata oluştu",
      error_message: message,
      completed_at: new Date().toISOString(),
    });
  } finally {
    activeJobIds.delete(id);
  }
}

async function drainQueue() {
  if (isProcessingQueue) return;
  isProcessingQueue = true;
  try {
    while (jobQueue.length > 0) {
      const nextJob = jobQueue.shift();
      if (!nextJob) break;
      await processJob(nextJob);
    }
  } finally {
    isProcessingQueue = false;
  }
}

function enqueueJob(job) {
  if (!job?.id || job.status !== "pending") return;
  if (activeJobIds.has(job.id)) return;
  activeJobIds.add(job.id);
  jobQueue.push(job);
  drainQueue();
}

async function fetchPendingJobs() {
  const { data, error } = await supabase
    .from("search_jobs")
    .select("*")
    .eq("status", "pending")
    .order("created_at", { ascending: true })
    .limit(10);

  if (error) {
    console.error("[worker] Bekleyen işler okunamadı:", error.message);
    return;
  }

  for (const job of data || []) {
    enqueueJob(job);
  }
}

async function start() {
  console.log("====================================================");
  console.log("  KR Social Search — Windows Local Worker Başlatıldı");
  console.log("====================================================");
  console.log("Supabase Realtime dinleniyor (tünelsiz bağlantı)...");

  // Başlangıçta birikmiş pending iş varsa hemen al
  await fetchPendingJobs();

  // Anlık Realtime dinleyici
  const channel = supabase
    .channel("worker_search_jobs")
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "search_jobs",
      },
      (payload) => {
        enqueueJob(payload.new);
      }
    )
    .subscribe((status) => {
      console.log(`[realtime] Bağlantı durumu: ${status}`);
    });

  // Uyku modundan uyanma / ağ kopması sonrası yedek kontrol (15 sn)
  const safetyInterval = setInterval(fetchPendingJobs, 15_000);

  process.on("SIGINT", async () => {
    console.log("\nWorker kapatılıyor...");
    clearInterval(safetyInterval);
    await supabase.removeChannel(channel);
    process.exit(0);
  });
}

start();
