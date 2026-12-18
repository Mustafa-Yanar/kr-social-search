"use client";

import {
  ExternalLink,
  Eye,
  Heart,
  Clock,
  Calendar,
  User,
  Sparkles,
  Play,
} from "lucide-react";
import { PLATFORMS, type VideoItem } from "@/lib/types";
import { formatCompactNumber, formatDateTr } from "@/lib/format";

interface VideoCardProps {
  video: VideoItem;
}

export function VideoCard({ video }: VideoCardProps) {
  const platformMeta =
    PLATFORMS.find((p) => p.id === video.platform) ?? PLATFORMS[0];

  return (
    <article className="group flex flex-col rounded-2xl border border-zinc-800/80 bg-zinc-900/50 overflow-hidden hover:border-zinc-700 hover:bg-zinc-900/80 transition">
      <a
        href={video.url}
        target="_blank"
        rel="noopener noreferrer"
        className="relative block aspect-video w-full bg-zinc-950 overflow-hidden"
      >
        {video.thumbnail ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={video.thumbnail}
            alt={video.title}
            loading="lazy"
            className="h-full w-full object-cover group-hover:scale-[1.03] transition duration-300"
          />
        ) : (
          <div className="h-full w-full flex flex-col items-center justify-center text-zinc-600 gap-2">
            <Play className="h-8 w-8" />
            <span className="text-xs">Önizleme yok</span>
          </div>
        )}

        <span
          className={`absolute top-2.5 left-2.5 rounded-lg border px-2 py-0.5 text-[11px] font-medium backdrop-blur-md ${platformMeta.colorClass}`}
        >
          {platformMeta.label}
        </span>

        {video.duration && (
          <span className="absolute bottom-2.5 right-2.5 rounded-md bg-black/80 px-1.5 py-0.5 text-[11px] font-mono text-zinc-100 flex items-center gap-1">
            <Clock className="h-3 w-3 text-zinc-400" />
            {video.duration}
          </span>
        )}
      </a>

      <div className="flex flex-1 flex-col p-4 gap-2.5">
        <a
          href={video.url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm font-medium text-zinc-100 leading-snug line-clamp-2 hover:text-indigo-300 transition"
        >
          {video.title || "Başlıksız video"}
        </a>

        <div className="flex items-center gap-2 text-xs text-zinc-400">
          <User className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
          <span className="truncate">{video.author || "Bilinmeyen hesap"}</span>
        </div>

        {video.reason && (
          <div className="rounded-xl bg-indigo-500/10 border border-indigo-500/20 px-2.5 py-2 text-xs text-indigo-200/90 leading-relaxed flex items-start gap-1.5">
            <Sparkles className="h-3.5 w-3.5 shrink-0 mt-0.5 text-indigo-400" />
            <span>{video.reason}</span>
          </div>
        )}

        <div className="mt-auto pt-2.5 border-t border-zinc-800/80 flex items-center justify-between gap-2 text-[11px] text-zinc-400">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="inline-flex items-center gap-1" title="İzlenme">
              <Eye className="h-3.5 w-3.5 text-zinc-500" />
              {formatCompactNumber(video.views)}
            </span>
            <span className="inline-flex items-center gap-1" title="Beğeni">
              <Heart className="h-3.5 w-3.5 text-zinc-500" />
              {formatCompactNumber(video.likes)}
            </span>
            <span className="inline-flex items-center gap-1" title="Tarih">
              <Calendar className="h-3.5 w-3.5 text-zinc-500" />
              {formatDateTr(video.publishedAt)}
            </span>
          </div>

          <a
            href={video.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-indigo-400 hover:text-indigo-300 font-medium shrink-0"
          >
            Aç
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>
    </article>
  );
}
