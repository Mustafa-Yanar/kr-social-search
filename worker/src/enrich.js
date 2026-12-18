import { spawn } from "node:child_process";

let ytdlpAvailable = null;

function formatSeconds(totalSeconds) {
  const sec = Number(totalSeconds);
  if (!Number.isFinite(sec) || sec <= 0) return null;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${m}:${String(s).padStart(2, "0")}`;
}

function checkYtDlpInstalled() {
  if (ytdlpAvailable !== null) return Promise.resolve(ytdlpAvailable);
  return new Promise((resolve) => {
    const child = spawn("yt-dlp", ["--version"], {
      shell: process.platform === "win32",
      windowsHide: true,
      stdio: "ignore",
    });
    child.on("error", () => {
      ytdlpAvailable = false;
      resolve(false);
    });
    child.on("close", (code) => {
      ytdlpAvailable = code === 0;
      resolve(ytdlpAvailable);
    });
  });
}

function fetchMetadataWithYtDlp(url, timeoutMs = 12_000) {
  return new Promise((resolve) => {
    const child = spawn(
      "yt-dlp",
      ["--dump-json", "--skip-download", "--no-playlist", "--no-warnings", url],
      {
        shell: process.platform === "win32",
        windowsHide: true,
        stdio: ["ignore", "pipe", "ignore"],
      }
    );

    let out = "";
    let done = false;

    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      child.kill();
      resolve(null);
    }, timeoutMs);

    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      out += chunk;
    });

    child.on("error", () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(null);
    });

    child.on("close", (code) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (code !== 0 || !out.trim()) {
        resolve(null);
        return;
      }
      try {
        const firstLine = out.trim().split(/\r?\n/)[0];
        resolve(JSON.parse(firstLine));
      } catch {
        resolve(null);
      }
    });
  });
}

/**
 * İzlenme / beğeni / süre / kapak bilgisi eksik olan videoları
 * Windows'ta kuruluysa yt-dlp üzerinden paralel (max 3 eşzamanlı) tamamlar.
 */
export async function enrichMissingMetrics(videos) {
  if (process.env.ENABLE_YTDLP_ENRICH === "false") return videos;

  const installed = await checkYtDlpInstalled();
  if (!installed) return videos;

  const needsEnrich = videos.filter(
    (v) =>
      v.platform !== "youtube" &&
      (v.views === null || v.likes === null || !v.thumbnail || !v.duration)
  );
  if (needsEnrich.length === 0) return videos;

  const queue = [...needsEnrich.slice(0, 12)];
  const enrichedByUrl = new Map();

  async function worker() {
    while (queue.length > 0) {
      const item = queue.shift();
      if (!item) break;
      const meta = await fetchMetadataWithYtDlp(item.url);
      if (!meta) continue;

      let publishedAt = item.publishedAt;
      if (!publishedAt && meta.timestamp) {
        publishedAt = new Date(meta.timestamp * 1000).toISOString();
      } else if (!publishedAt && typeof meta.upload_date === "string" && meta.upload_date.length === 8) {
        const d = meta.upload_date;
        publishedAt = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
      }

      enrichedByUrl.set(item.url, {
        ...item,
        title: item.title || meta.title || meta.fulltitle || item.title,
        thumbnail: item.thumbnail || meta.thumbnail || null,
        author: item.author || meta.uploader || meta.channel || null,
        views: item.views ?? (typeof meta.view_count === "number" ? meta.view_count : null),
        likes: item.likes ?? (typeof meta.like_count === "number" ? meta.like_count : null),
        duration: item.duration || formatSeconds(meta.duration),
        publishedAt,
      });
    }
  }

  await Promise.all([worker(), worker(), worker()]);

  return videos.map((v) => enrichedByUrl.get(v.url) ?? v);
}
