export type PlatformId = "youtube" | "tiktok" | "instagram" | "x";

export type ProviderId =
  | "serper"
  | "apify"
  | "rapidapi"
  | "scrapecreators"
  | "ensembledata";

export type AiEngineId = "agy" | "claude" | "codex";

export type JobStatus =
  | "pending"
  | "expanding"
  | "searching"
  | "ranking"
  | "done"
  | "error";

export interface VideoItem {
  platform: PlatformId;
  title: string;
  url: string;
  thumbnail: string | null;
  author: string | null;
  views: number | null;
  likes: number | null;
  duration: string | null;
  publishedAt: string | null;
  description?: string | null;
  reason?: string | null;
  score?: number | null;
  source?: string;
}

export interface GeneratedQueries {
  youtube?: string[];
  tiktok?: string[];
  instagram?: string[];
  x?: string[];
}

export interface SearchJob {
  id: string;
  user_id: string;
  user_email: string;
  query: string;
  provider: ProviderId;
  ai_engine?: AiEngineId;
  platforms: PlatformId[];
  status: JobStatus;
  status_detail: string | null;
  generated_queries: GeneratedQueries | null;
  results: VideoItem[];
  error_message: string | null;
  created_at: string;
  completed_at: string | null;
}

export const PROVIDERS: {
  id: ProviderId;
  label: string;
  badge: string;
  description: string;
}[] = [
  {
    id: "serper",
    label: "Serper.dev (+ yt-dlp)",
    badge: "Hızlı",
    description: "Google Video/Web araması + lokal yt-dlp metrik tamamlama",
  },
  {
    id: "apify",
    label: "Apify",
    badge: "Derin",
    description: "Doğrudan platform içi scraper actor'ları",
  },
  {
    id: "rapidapi",
    label: "RapidAPI",
    badge: "API",
    description: "Hızlı sosyal medya RapidAPI endpoint'leri",
  },
  {
    id: "scrapecreators",
    label: "ScrapeCreators",
    badge: "API",
    description: "TikTok, Instagram ve X için özel JSON API",
  },
  {
    id: "ensembledata",
    label: "EnsembleData",
    badge: "API",
    description: "Sosyal medya arama ve metrik API'si",
  },
];

export const AI_ENGINES: {
  id: AiEngineId;
  label: string;
  cli: string;
  description: string;
}[] = [
  {
    id: "agy",
    label: "Gemini (agy CLI)",
    cli: "agy",
    description: "Antigravity CLI üzerinden Gemini",
  },
  {
    id: "claude",
    label: "Claude (claude CLI)",
    cli: "claude",
    description: "Claude Code CLI üzerinden Claude",
  },
  {
    id: "codex",
    label: "ChatGPT (codex CLI)",
    cli: "codex",
    description: "OpenAI Codex CLI üzerinden ChatGPT",
  },
];

export const PLATFORMS: {
  id: PlatformId;
  label: string;
  colorClass: string;
}[] = [
  { id: "youtube", label: "YouTube", colorClass: "bg-red-500/15 text-red-300 border-red-500/30" },
  { id: "tiktok", label: "TikTok", colorClass: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30" },
  { id: "instagram", label: "Instagram", colorClass: "bg-pink-500/15 text-pink-300 border-pink-500/30" },
  { id: "x", label: "X", colorClass: "bg-zinc-500/20 text-zinc-200 border-zinc-500/40" },
];
