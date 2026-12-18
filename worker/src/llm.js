import { spawn } from "node:child_process";

const ENGINE_CONFIG = {
  agy: {
    label: "Gemini (agy CLI)",
    getCommand: () => process.env.AGY_PATH || "agy",
    getArgs: () => {
      const args = ["-p", "--output-format", "text", "--disable-slash-commands"];
      const model = (process.env.AGY_MODEL || "").trim();
      if (model) args.push("--model", model);
      return args;
    },
  },
  claude: {
    label: "Claude (claude CLI)",
    getCommand: () => process.env.CLAUDE_PATH || "claude",
    getArgs: () => {
      const args = ["-p", "--output-format", "text"];
      const model = (process.env.CLAUDE_MODEL || "").trim();
      if (model) args.push("--model", model);
      return args;
    },
  },
  codex: {
    label: "ChatGPT (codex CLI)",
    getCommand: () => process.env.CODEX_PATH || "codex",
    getArgs: () => {
      const args = ["exec", "--skip-git-repo-check"];
      const model = (process.env.CODEX_MODEL || "").trim();
      if (model) args.push("--model", model);
      args.push("-");
      return args;
    },
  },
};

export function getAiEngineLabel(engineId = "agy") {
  return ENGINE_CONFIG[engineId]?.label || ENGINE_CONFIG.agy.label;
}

/**
 * Windows'ta cmd.exe tırnak/Türkçe karakter kaçış sorunlarını önlemek için
 * prompt metnini argüman yerine stdin üzerinden seçili AI CLI'a (agy / claude / codex) gönderir.
 */
export function runLlmPrompt(
  promptText,
  { engine = "agy", timeoutMs = 120_000 } = {}
) {
  const cfg = ENGINE_CONFIG[engine];
  if (!cfg) {
    return Promise.reject(
      new Error(`Desteklenmeyen AI motoru: ${engine} (agy, claude veya codex olmalı)`)
    );
  }

  const command = cfg.getCommand();
  const args = cfg.getArgs();

  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      shell: process.platform === "win32",
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";
    let finished = false;

    const timer = setTimeout(() => {
      if (finished) return;
      finished = true;
      child.kill();
      reject(
        new Error(
          `${cfg.label} çağrısı zaman aşımına uğradı (${timeoutMs / 1000} sn).`
        )
      );
    }, timeoutMs);

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");

    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });

    child.on("error", (err) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      reject(
        new Error(
          `${cfg.label} çalıştırılamadı (${command}): ${err.message}. CLI'ın kurulu, giriş yapılmış ve PATH içinde olduğundan emin ol.`
        )
      );
    });

    child.on("close", (code) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (code !== 0 && !stdout.trim()) {
        reject(
          new Error(
            `${cfg.label} hata koduyla kapandı (${code}): ${stderr.trim() || "Çıktı yok"}`
          )
        );
        return;
      }
      resolve(stdout.trim());
    });

    child.stdin.write(promptText, "utf8");
    child.stdin.end();
  });
}

function extractJsonObject(rawText, engineLabel) {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
    }
    throw new Error(`${engineLabel} çıktısından geçerli JSON ayrıştırılamadı.`);
  }
}

/**
 * Kullanıcının doğal dilde yazdığı metni seçili platformlar için
 * optimize edilmiş arama sorgularına çevirir.
 */
export async function expandSearchQueries(userQuery, platforms, engine = "agy") {
  const platformList = platforms.join(", ");
  const prompt = `Sen bir sosyal medya video arama uzmanısın.
Kullanıcının doğal dilde yazdığı arama isteğini şu platformlar için en iyi sonuç getirecek arama sorgularına dönüştür: ${platformList}.

Kurallar:
- Her istenen platform için 2 adet kısa, net, aranabilir sorgu üret.
- YouTube: Açıklayıcı video başlığı tarzında arama cümleleri.
- TikTok: Kısa anahtar kelimeler (gerekiyorsa 1-2 popüler hashtag).
- Instagram: Reels keşfine uygun kısa anahtar kelimeler / hashtag'ler.
- X: Kısa anahtar kelimeler (operatör ekleme, arama sağlayıcısı kendi filtreler).
- Kullanıcının dilini koru (Türkçe ise Türkçe; konu uluslararası/teknik ise 2. sorguyu İngilizce yapabilirsin).
- SADECE geçerli bir JSON objesi döndür, başka hiçbir açıklama yazma.

Beklenen JSON formatı:
{
  "youtube": ["sorgu 1", "sorgu 2"],
  "tiktok": ["sorgu 1", "sorgu 2"],
  "instagram": ["sorgu 1", "sorgu 2"],
  "x": ["sorgu 1", "sorgu 2"]
}

Kullanıcı isteği:
"""
${userQuery}
"""`;

  const raw = await runLlmPrompt(prompt, { engine });
  const parsed = extractJsonObject(raw, getAiEngineLabel(engine));

  const result = {};
  for (const p of platforms) {
    const arr = Array.isArray(parsed?.[p])
      ? parsed[p].map((s) => String(s).trim()).filter(Boolean)
      : [];
    result[p] = arr.length > 0 ? arr.slice(0, 2) : [userQuery];
  }
  return result;
}

/**
 * Bulunan video adaylarını seçili AI CLI'a verip alakasızları eler,
 * en alakalıları öne alır ve her birine 1 cümlelik Türkçe açıklama ekler.
 */
export async function rankAndFilterResults(userQuery, candidates, engine = "agy") {
  if (!candidates || candidates.length === 0) return [];

  const compact = candidates.slice(0, 40).map((item, idx) => ({
    idx,
    platform: item.platform,
    title: (item.title || "").slice(0, 140),
    author: item.author || "",
    views: item.views,
    likes: item.likes,
    description: (item.description || "").slice(0, 180),
  }));

  const prompt = `Aşağıdaki video adaylarını kullanıcının arama isteğine göre değerlendir.
Alakasız veya spam sonuçları ele; alakalı olanları en alakalıdan başlayarak sırala.
Her seçilen video için Türkçe, en fazla 1 cümlelik kısa bir "reason" (neden alakalı) yaz.
SADECE geçerli bir JSON objesi döndür.

Format:
{
  "selected": [
    { "idx": 0, "reason": "Konuyla birebir ilgili uygulamalı anlatım." }
  ]
}

Kullanıcı isteği:
"""
${userQuery}
"""

Aday videolar:
${JSON.stringify(compact)}`;

  try {
    const raw = await runLlmPrompt(prompt, { engine, timeoutMs: 120_000 });
    const parsed = extractJsonObject(raw, getAiEngineLabel(engine));
    const selected = Array.isArray(parsed?.selected) ? parsed.selected : [];

    if (selected.length === 0) {
      return candidates;
    }

    const ranked = [];
    const used = new Set();

    for (const entry of selected) {
      const idx = Number(entry?.idx);
      if (
        Number.isInteger(idx) &&
        idx >= 0 &&
        idx < candidates.length &&
        !used.has(idx)
      ) {
        used.add(idx);
        ranked.push({
          ...candidates[idx],
          reason:
            typeof entry.reason === "string" && entry.reason.trim()
              ? entry.reason.trim()
              : null,
        });
      }
    }

    return ranked.length > 0 ? ranked : candidates;
  } catch (err) {
    console.warn(
      `[llm:${engine}] Sonuç sıralama atlandı, ham sonuçlar dönülüyor:`,
      err.message
    );
    return candidates;
  }
}
