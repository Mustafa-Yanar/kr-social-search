const SITE_FILTERS = {
  tiktok: "site:tiktok.com",
  instagram: "site:instagram.com/reel OR site:instagram.com/p",
  x: "site:x.com OR site:twitter.com",
};

function isLikelyPlatformUrl(platform, url) {
  if (!url || typeof url !== "string") return false;
  const lower = url.toLowerCase();
  if (platform === "tiktok") return lower.includes("tiktok.com/");
  if (platform === "instagram") return lower.includes("instagram.com/");
  if (platform === "x") {
    return (
      (lower.includes("x.com/") || lower.includes("twitter.com/")) &&
      lower.includes("/status/")
    );
  }
  return true;
}

async function querySerper(endpoint, q, apiKey, num = 8) {
  const res = await fetch(`https://google.serper.dev/${endpoint}`, {
    method: "POST",
    headers: {
      "X-API-KEY": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ q, num, gl: "tr", hl: "tr" }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Serper API hatası (${res.status}): ${text.slice(0, 200)}`);
  }

  return res.json();
}

export async function searchWithSerper(platform, queries) {
  const apiKey = process.env.SERPER_API_KEY;
  if (!apiKey) {
    throw new Error(
      "Windows worker .env dosyasında SERPER_API_KEY tanımlı değil."
    );
  }

  const siteFilter = SITE_FILTERS[platform];
  if (!siteFilter) return [];

  const items = [];

  for (const q of queries) {
    const scopedQuery = `(${siteFilter}) ${q}`;

    // Önce Google Videos, sonra organik web sonuçlarından video/reel/post topla
    const [videosRes, searchRes] = await Promise.allSettled([
      querySerper("videos", scopedQuery, apiKey, 6),
      querySerper("search", scopedQuery, apiKey, 6),
    ]);

    if (videosRes.status === "fulfilled") {
      for (const v of videosRes.value.videos || []) {
        if (!isLikelyPlatformUrl(platform, v.link)) continue;
        items.push({
          platform,
          title: v.title || "",
          url: v.link,
          thumbnail: v.imageUrl || null,
          author: v.channel || v.source || null,
          views: null,
          likes: null,
          duration: v.duration || null,
          publishedAt: v.date || null,
          description: v.snippet || null,
          source: "serper-videos",
        });
      }
    }

    if (searchRes.status === "fulfilled") {
      for (const r of searchRes.value.organic || []) {
        if (!isLikelyPlatformUrl(platform, r.link)) continue;
        items.push({
          platform,
          title: r.title || "",
          url: r.link,
          thumbnail: r.imageUrl || null,
          author: null,
          views: null,
          likes: null,
          duration: null,
          publishedAt: r.date || null,
          description: r.snippet || null,
          source: "serper-web",
        });
      }
    }
  }

  return items;
}
