const DEFAULT_ACTORS = {
  tiktok: process.env.APIFY_TIKTOK_ACTOR || "clockworks~tiktok-scraper",
  instagram: process.env.APIFY_INSTAGRAM_ACTOR || "apify~instagram-scraper",
  x: process.env.APIFY_X_ACTOR || "apidojo~tweet-scraper",
};

function buildActorInput(platform, queries) {
  if (platform === "tiktok") {
    return {
      searchQueries: queries,
      resultsPerPage: 8,
    };
  }
  if (platform === "instagram") {
    return {
      search: queries[0],
      searchType: "hashtag",
      resultsLimit: 10,
    };
  }
  return {
    searchTerms: queries.map((q) => `${q} filter:videos`),
    maxItems: 10,
  };
}

function normalizeApifyItem(platform, raw) {
  if (!raw || typeof raw !== "object") return null;

  if (platform === "tiktok") {
    const url = raw.webVideoUrl || raw.url;
    if (!url) return null;
    return {
      platform,
      title: raw.text || raw.desc || "TikTok Videosu",
      url,
      thumbnail: raw.videoMeta?.coverUrl || raw.covers?.[0] || null,
      author: raw.authorMeta?.name || raw.authorMeta?.nickName || null,
      views: typeof raw.playCount === "number" ? raw.playCount : null,
      likes: typeof raw.diggCount === "number" ? raw.diggCount : null,
      duration: raw.videoMeta?.duration ? `${raw.videoMeta.duration}s` : null,
      publishedAt: raw.createTimeISO || null,
      description: raw.text || null,
      source: "apify",
    };
  }

  if (platform === "instagram") {
    const url = raw.url || (raw.shortCode ? `https://www.instagram.com/reel/${raw.shortCode}/` : null);
    if (!url) return null;
    return {
      platform,
      title: (raw.caption || "Instagram Reel").slice(0, 120),
      url,
      thumbnail: raw.displayUrl || raw.thumbnailUrl || null,
      author: raw.ownerUsername || raw.ownerFullName || null,
      views: typeof raw.videoViewCount === "number" ? raw.videoViewCount : (typeof raw.videoPlayCount === "number" ? raw.videoPlayCount : null),
      likes: typeof raw.likesCount === "number" ? raw.likesCount : null,
      duration: raw.videoDuration ? `${Math.round(raw.videoDuration)}s` : null,
      publishedAt: raw.timestamp || null,
      description: raw.caption || null,
      source: "apify",
    };
  }

  // X
  const url = raw.url || raw.twitterUrl;
  if (!url) return null;
  return {
    platform,
    title: (raw.text || raw.fullText || "X Gönderisi").slice(0, 140),
    url,
    thumbnail: raw.media?.[0]?.media_url_https || null,
    author: raw.author?.userName ? `@${raw.author.userName}` : raw.author?.name || null,
    views: typeof raw.viewCount === "number" ? raw.viewCount : null,
    likes: typeof raw.likeCount === "number" ? raw.likeCount : null,
    duration: null,
    publishedAt: raw.createdAt || null,
    description: raw.text || raw.fullText || null,
    source: "apify",
  };
}

export async function searchWithApify(platform, queries) {
  const token = process.env.APIFY_TOKEN;
  if (!token) {
    throw new Error("Windows worker .env dosyasında APIFY_TOKEN tanımlı değil.");
  }

  const actorId = DEFAULT_ACTORS[platform];
  if (!actorId) return [];

  const url = `https://api.apify.com/v2/acts/${encodeURIComponent(
    actorId
  )}/run-sync-get-dataset-items?token=${encodeURIComponent(token)}&timeout=60`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(buildActorInput(platform, queries)),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Apify (${platform}) hatası (${res.status}): ${text.slice(0, 200)}`);
  }

  const data = await res.json();
  if (!Array.isArray(data)) return [];

  return data
    .map((item) => normalizeApifyItem(platform, item))
    .filter(Boolean);
}
