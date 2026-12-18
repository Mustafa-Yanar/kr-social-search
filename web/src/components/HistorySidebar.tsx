"use client";

import {
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Trash2,
  Users,
} from "lucide-react";
import { AI_ENGINES, PROVIDERS, type SearchJob } from "@/lib/types";
import { formatDateTimeTr } from "@/lib/format";

interface HistorySidebarProps {
  jobs: SearchJob[];
  selectedJobId: string | null;
  onSelect: (jobId: string) => void;
  onDelete: (jobId: string) => void;
  isAdmin: boolean;
  emailFilter: string;
  onEmailFilterChange: (email: string) => void;
  uniqueEmails: string[];
}

function StatusIcon({ status }: { status: SearchJob["status"] }) {
  if (status === "done") {
    return <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />;
  }
  if (status === "error") {
    return <AlertCircle className="h-3.5 w-3.5 text-red-400 shrink-0" />;
  }
  return <Loader2 className="h-3.5 w-3.5 text-amber-400 animate-spin shrink-0" />;
}

export function HistorySidebar({
  jobs,
  selectedJobId,
  onSelect,
  onDelete,
  isAdmin,
  emailFilter,
  onEmailFilterChange,
  uniqueEmails,
}: HistorySidebarProps) {
  return (
    <aside className="w-full lg:w-80 shrink-0 border-b lg:border-b-0 lg:border-r border-zinc-800/80 bg-zinc-950/60 flex flex-col lg:max-h-[calc(100vh-4rem)]">
      <div className="p-4 border-b border-zinc-800/80 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5" />
            Arama Geçmişi ({jobs.length})
          </h2>
        </div>

        {isAdmin && (
          <div className="space-y-1">
            <label
              htmlFor="admin-email-filter"
              className="text-[11px] text-zinc-400 flex items-center gap-1"
            >
              <Users className="h-3 w-3 text-indigo-400" />
              Hesap Filtresi (Admin)
            </label>
            <select
              id="admin-email-filter"
              value={emailFilter}
              onChange={(e) => onEmailFilterChange(e.target.value)}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200 focus:border-indigo-500 focus:outline-none"
            >
              <option value="all">Tüm Hesaplar</option>
              {uniqueEmails.map((mail) => (
                <option key={mail} value={mail}>
                  {mail}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-zinc-800/50 max-h-64 lg:max-h-none">
        {jobs.length === 0 ? (
          <div className="p-6 text-center text-xs text-zinc-500">
            Henüz bir arama yok. Sağdaki kutudan ilk aramanı başlatabilirsin.
          </div>
        ) : (
          jobs.map((job) => {
            const isSelected = job.id === selectedJobId;
            const providerLabel =
              PROVIDERS.find((p) => p.id === job.provider)?.label ?? job.provider;
            const engineCli =
              AI_ENGINES.find((e) => e.id === (job.ai_engine ?? "agy"))?.cli ??
              "agy";

            return (
              <div
                key={job.id}
                onClick={() => onSelect(job.id)}
                className={`group p-3.5 cursor-pointer transition flex items-start justify-between gap-2 ${
                  isSelected
                    ? "bg-indigo-500/10 border-l-2 border-l-indigo-500"
                    : "hover:bg-zinc-900/60 border-l-2 border-l-transparent"
                }`}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5">
                    <StatusIcon status={job.status} />
                    <p className="text-xs font-medium text-zinc-200 truncate">
                      {job.query}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap text-[10px] text-zinc-500">
                    <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 text-indigo-300">
                      {engineCli}
                    </span>
                    <span className="rounded bg-zinc-800/80 px-1.5 py-0.5 text-zinc-300">
                      {providerLabel}
                    </span>
                    <span>•</span>
                    <span>{job.results?.length ?? 0} video</span>
                    <span>•</span>
                    <span>{formatDateTimeTr(job.created_at)}</span>
                  </div>

                  {isAdmin && (
                    <p className="text-[10px] text-indigo-300/80 truncate">
                      {job.user_email}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  title="Kaydı sil"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(job.id);
                  }}
                  className="opacity-0 group-hover:opacity-100 p-1 text-zinc-500 hover:text-red-400 transition cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
