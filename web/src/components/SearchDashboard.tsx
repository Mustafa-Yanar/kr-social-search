"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import {
  Search,
  LogOut,
  Loader2,
  Sparkles,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Shield,
  SlidersHorizontal,
  Bot,
} from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase";
import {
  AI_ENGINES,
  PLATFORMS,
  PROVIDERS,
  type AiEngineId,
  type PlatformId,
  type ProviderId,
  type SearchJob,
} from "@/lib/types";
import { HistorySidebar } from "./HistorySidebar";
import { VideoCard } from "./VideoCard";

interface SearchDashboardProps {
  user: User;
}

const STATUS_LABELS: Record<SearchJob["status"], string> = {
  pending: "Windows worker bekleniyor...",
  expanding: "AI motoru arama sorgularını oluşturuyor...",
  searching: "Seçili platformlarda videolar aranıyor...",
  ranking: "AI motoru sonuçları analiz edip sıralıyor...",
  done: "Tamamlandı",
  error: "Hata oluştu",
};

export function SearchDashboard({ user }: SearchDashboardProps) {
  const [jobs, setJobs] = useState<SearchJob[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [emailFilter, setEmailFilter] = useState<string>("all");

  // Search form state
  const [query, setQuery] = useState("");
  const [provider, setProvider] = useState<ProviderId>("serper");
  const [aiEngine, setAiEngine] = useState<AiEngineId>("agy");
  const [selectedPlatforms, setSelectedPlatforms] = useState<PlatformId[]>([
    "youtube",
    "tiktok",
    "instagram",
    "x",
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Results UI state
  const [activeTab, setActiveTab] = useState<"all" | PlatformId>("all");
  const [showQueries, setShowQueries] = useState(false);

  const userEmail = user.email ?? "";

  useEffect(() => {
    const supabase = getSupabaseClient();
    let mounted = true;

    async function loadInitial() {
      const [{ data: adminRow }, { data: jobRows, error }] = await Promise.all([
        supabase
          .from("admin_users")
          .select("email")
          .ilike("email", userEmail)
          .maybeSingle(),
        supabase
          .from("search_jobs")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(50),
      ]);

      if (!mounted) return;
      setIsAdmin(Boolean(adminRow));

      if (!error && jobRows) {
        const typed = jobRows as SearchJob[];
        setJobs(typed);
        if (typed.length > 0) {
          setSelectedJobId((prev) => prev ?? typed[0].id);
        }
      }
    }

    loadInitial();

    const channel = supabase
      .channel("search_jobs_live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "search_jobs" },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const inserted = payload.new as SearchJob;
            setJobs((prev) => {
              if (prev.some((j) => j.id === inserted.id)) return prev;
              return [inserted, ...prev];
            });
          } else if (payload.eventType === "UPDATE") {
            const updated = payload.new as SearchJob;
            setJobs((prev) =>
              prev.map((j) => (j.id === updated.id ? updated : j))
            );
          } else if (payload.eventType === "DELETE") {
            const deletedId = (payload.old as { id?: string })?.id;
            if (!deletedId) return;
            setJobs((prev) => prev.filter((j) => j.id !== deletedId));
            setSelectedJobId((prev) => (prev === deletedId ? null : prev));
          }
        }
      )
      .subscribe();

    return () => {
      mounted = false;
      supabase.removeChannel(channel);
    };
  }, [userEmail]);

  const uniqueEmails = useMemo(() => {
    const set = new Set(jobs.map((j) => j.user_email));
    return Array.from(set).sort();
  }, [jobs]);

  const filteredJobs = useMemo(() => {
    if (!isAdmin || emailFilter === "all") return jobs;
    return jobs.filter((j) => j.user_email === emailFilter);
  }, [jobs, isAdmin, emailFilter]);

  const selectedJob = useMemo(() => {
    return (
      filteredJobs.find((j) => j.id === selectedJobId) ??
      filteredJobs[0] ??
      null
    );
  }, [filteredJobs, selectedJobId]);

  const visibleVideos = useMemo(() => {
    const list = selectedJob?.results ?? [];
    if (activeTab === "all") return list;
    return list.filter((v) => v.platform === activeTab);
  }, [selectedJob, activeTab]);

  const platformCounts = useMemo(() => {
    const counts: Record<PlatformId, number> = {
      youtube: 0,
      tiktok: 0,
      instagram: 0,
      x: 0,
    };
    for (const v of selectedJob?.results ?? []) {
      if (v.platform in counts) counts[v.platform] += 1;
    }
    return counts;
  }, [selectedJob]);

  function togglePlatform(id: PlatformId) {
    setSelectedPlatforms((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
    );
  }

  async function handleSearch(e: FormEvent) {
    e.preventDefault();
    setSubmitError(null);

    const trimmed = query.trim();
    if (!trimmed) return;
    if (selectedPlatforms.length === 0) {
      setSubmitError("En az bir platform seçmelisin.");
      return;
    }

    setSubmitting(true);
    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from("search_jobs")
        .insert({
          user_id: user.id,
          user_email: userEmail,
          query: trimmed,
          provider,
          ai_engine: aiEngine,
          platforms: selectedPlatforms,
          status: "pending",
          status_detail: "Windows worker bekleniyor...",
        })
        .select()
        .single();

      if (error) throw error;
      if (data) {
        const created = data as SearchJob;
        setJobs((prev) =>
          prev.some((j) => j.id === created.id) ? prev : [created, ...prev]
        );
        setSelectedJobId(created.id);
        setActiveTab("all");
        setQuery("");
      }
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Arama başlatılamadı."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteJob(jobId: string) {
    const supabase = getSupabaseClient();
    await supabase.from("search_jobs").delete().eq("id", jobId);
    setJobs((prev) => prev.filter((j) => j.id !== jobId));
    if (selectedJobId === jobId) {
      setSelectedJobId(null);
    }
  }

  async function handleSignOut() {
    const supabase = getSupabaseClient();
    await supabase.auth.signOut();
  }

  const selectedProviderMeta =
    PROVIDERS.find((p) => p.id === provider) ?? PROVIDERS[0];

  const isRunning =
    selectedJob &&
    ["pending", "expanding", "searching", "ranking"].includes(
      selectedJob.status
    );

  return (
    <div className="min-h-screen flex flex-col bg-zinc-950">
      {/* Top Bar */}
      <header className="h-16 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md sticky top-0 z-20 px-4 lg:px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
            <Search className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-sm font-semibold text-zinc-100 leading-tight">
              KR Social Search
            </h1>
            <p className="text-[11px] text-zinc-400">
              CLI AI (Gemini / Claude / ChatGPT) + Çoklu Platform Arama
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {isAdmin && (
            <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 text-[11px] font-medium text-indigo-300">
              <Shield className="h-3 w-3" />
              Admin
            </span>
          )}
          <span className="hidden md:inline text-xs text-zinc-400">
            {userEmail}
          </span>
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 px-3 py-1.5 text-xs text-zinc-300 transition cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Çıkış
          </button>
        </div>
      </header>

      {/* Main Layout */}
      <div className="flex-1 flex flex-col lg:flex-row">
        <HistorySidebar
          jobs={filteredJobs}
          selectedJobId={selectedJob?.id ?? null}
          onSelect={(id) => {
            setSelectedJobId(id);
            setActiveTab("all");
          }}
          onDelete={handleDeleteJob}
          isAdmin={isAdmin}
          emailFilter={emailFilter}
          onEmailFilterChange={setEmailFilter}
          uniqueEmails={uniqueEmails}
        />

        <main className="flex-1 min-w-0 p-4 lg:p-8 max-w-6xl w-full mx-auto space-y-6">
          {/* Search Box */}
          <form
            onSubmit={handleSearch}
            className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-4 lg:p-5 space-y-4 shadow-xl"
          >
            <div className="space-y-1.5">
              <label
                htmlFor="search-input"
                className="text-xs font-medium text-zinc-300 flex items-center gap-1.5"
              >
                <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
                Ne aramak istiyorsun? (Doğal dilde yaz, seçtiğin AI CLI platformlara çevirsin)
              </label>
              <textarea
                id="search-input"
                rows={3}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                    handleSearch(e);
                  }
                }}
                placeholder="Örn: Evde espresso yaparken yapılan en yaygın hatalar ve çözüm önerileri..."
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950/80 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 resize-none"
              />
            </div>

            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              {/* Platforms */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-medium text-zinc-400 block">
                  Platformlar
                </span>
                <div className="flex flex-wrap gap-2">
                  {PLATFORMS.map((p) => {
                    const active = selectedPlatforms.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => togglePlatform(p.id)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                          active
                            ? p.colorClass
                            : "border-zinc-800 bg-zinc-950 text-zinc-500 hover:text-zinc-300"
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* AI Engine + Provider dropdown + Submit */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3 flex-wrap">
                <div className="space-y-1.5 min-w-[185px]">
                  <label
                    htmlFor="ai-engine-select"
                    className="text-[11px] font-medium text-zinc-400 flex items-center gap-1"
                  >
                    <Bot className="h-3 w-3" />
                    AI Motoru (CLI)
                  </label>
                  <select
                    id="ai-engine-select"
                    value={aiEngine}
                    onChange={(e) => setAiEngine(e.target.value as AiEngineId)}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 focus:border-indigo-500 focus:outline-none"
                  >
                    {AI_ENGINES.map((engine) => (
                      <option key={engine.id} value={engine.id}>
                        {engine.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5 min-w-[210px]">
                  <label
                    htmlFor="provider-select"
                    className="text-[11px] font-medium text-zinc-400 flex items-center gap-1"
                  >
                    <SlidersHorizontal className="h-3 w-3" />
                    TikTok / IG / X Sağlayıcısı
                  </label>
                  <select
                    id="provider-select"
                    value={provider}
                    onChange={(e) => setProvider(e.target.value as ProviderId)}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 focus:border-indigo-500 focus:outline-none"
                  >
                    {PROVIDERS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label} — {p.badge}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={submitting || !query.trim()}
                  className="rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 px-5 py-2 text-sm font-medium text-white transition flex items-center justify-center gap-2 cursor-pointer shrink-0 h-[38px]"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Search className="h-4 w-4" />
                  )}
                  Ara
                </button>
              </div>
            </div>

            <p className="text-[11px] text-zinc-500">
              YouTube her zaman resmi YouTube Data API v3 ile taranır.{" "}
              <span className="text-zinc-400">
                Seçili sağlayıcı: {selectedProviderMeta.description}.
              </span>
            </p>

            {submitError && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
                {submitError}
              </div>
            )}
          </form>

          {/* Active Job View */}
          {selectedJob ? (
            <section className="space-y-4">
              {/* Job Header & Status */}
              <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <h2 className="text-base font-semibold text-zinc-100">
                      {selectedJob.query}
                    </h2>
                    <div className="flex items-center gap-2 flex-wrap text-xs text-zinc-400">
                      <span>
                        Sağlayıcı:{" "}
                        <strong className="text-zinc-200">
                          {PROVIDERS.find((p) => p.id === selectedJob.provider)
                            ?.label ?? selectedJob.provider}
                        </strong>
                      </span>
                      <span>•</span>
                      <span>
                        AI:{" "}
                        <strong className="text-zinc-200">
                          {AI_ENGINES.find(
                            (e) => e.id === (selectedJob.ai_engine ?? "agy")
                          )?.label ?? (selectedJob.ai_engine ?? "agy")}
                        </strong>
                      </span>
                      {isAdmin && (
                        <>
                          <span>•</span>
                          <span>
                            Hesap:{" "}
                            <strong className="text-indigo-300">
                              {selectedJob.user_email}
                            </strong>
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {selectedJob.generated_queries && (
                    <button
                      type="button"
                      onClick={() => setShowQueries((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-300 hover:border-zinc-700 cursor-pointer"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
                      AI Sorguları
                      {showQueries ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>
                  )}
                </div>

                {/* Live Progress */}
                {isRunning && (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-amber-200">
                    <Loader2 className="h-4 w-4 animate-spin shrink-0 text-amber-400" />
                    <span>
                      {selectedJob.status_detail ||
                        STATUS_LABELS[selectedJob.status]}
                    </span>
                  </div>
                )}

                {selectedJob.status === "error" && (
                  <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-red-200">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-red-400" />
                    <div>
                      <p className="font-medium">Arama tamamlanamadı</p>
                      <p className="text-red-300/90 mt-0.5">
                        {selectedJob.error_message ||
                          "Bilinmeyen bir hata oluştu."}
                      </p>
                    </div>
                  </div>
                )}

                {selectedJob.status === "done" && selectedJob.error_message && (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-200">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-400" />
                    <div>
                      <p className="font-medium">
                        Kısmi sonuç döndü (bazı platformlarda uyarı var)
                      </p>
                      <p className="text-amber-300/90 mt-0.5">
                        {selectedJob.error_message}
                      </p>
                    </div>
                  </div>
                )}

                {/* Expanded Queries Preview */}
                {showQueries && selectedJob.generated_queries && (
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    {PLATFORMS.map((p) => {
                      const list = selectedJob.generated_queries?.[p.id];
                      if (!list || list.length === 0) return null;
                      return (
                        <div key={p.id} className="space-y-1">
                          <span className="font-medium text-zinc-300">
                            {p.label}
                          </span>
                          <ul className="space-y-1 text-zinc-400">
                            {list.map((q, idx) => (
                              <li
                                key={idx}
                                className="rounded bg-zinc-900 px-2 py-1 font-mono text-[11px]"
                              >
                                {q}
                              </li>
                            ))}
                          </ul>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Platform Filter Tabs */}
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setActiveTab("all")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                    activeTab === "all"
                      ? "bg-indigo-600 text-white"
                      : "bg-zinc-900 text-zinc-400 hover:text-zinc-200 border border-zinc-800"
                  }`}
                >
                  Tümü ({selectedJob.results?.length ?? 0})
                </button>
                {PLATFORMS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setActiveTab(p.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                      activeTab === p.id
                        ? "bg-indigo-600 text-white"
                        : "bg-zinc-900 text-zinc-400 hover:text-zinc-200 border border-zinc-800"
                    }`}
                  >
                    {p.label} ({platformCounts[p.id]})
                  </button>
                ))}
              </div>

              {/* Video Grid */}
              {visibleVideos.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                  {visibleVideos.map((video, idx) => (
                    <VideoCard key={`${video.url}-${idx}`} video={video} />
                  ))}
                </div>
              ) : (
                !isRunning && (
                  <div className="rounded-2xl border border-dashed border-zinc-800 p-10 text-center text-sm text-zinc-500">
                    {selectedJob.status === "done"
                      ? "Bu filtrede gösterilecek video bulunamadı."
                      : "Sonuçlar burada listelenecek."}
                  </div>
                )
              )}
            </section>
          ) : (
            <div className="rounded-2xl border border-dashed border-zinc-800 p-12 text-center space-y-2">
              <p className="text-sm text-zinc-300 font-medium">
                Henüz arama seçilmedi
              </p>
              <p className="text-xs text-zinc-500">
                Yukarıdaki kutuya aramak istediğin konuyu yaz; Windows
                bilgisayarındaki agy worker otomatik tetiklenip videoları
                burada listelesin.
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
