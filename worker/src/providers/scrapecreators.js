const BASE_URL = "https://api.scrapecreators.com/v1";

async function scGet(path, apiKey) {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { "x-api-key": apiKey },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(
      `ScrapeCreators hatası (${res.status}): ${text.slice(0, 200)}`
    );
  }
  return res.json();
}

export async function searchWithScrapeCreators(platform, queries) {
  const apiKey = process.env.SCRAPECREATORS_API_KEY;
  if (!apiKey) {
    throw new Error(
      "Windows worker .env dosyasında SCRAPECREATORS_API_KEY tanımlı değil."
    );
  }

  const q = queries[0];
  if (!q) return [];

  if (platform === "tiktok") {
    const data = await scGet(
      `/tiktok/search/keyword?query=${encodeURIComponent(q)}`,
      apiKey
    );
    const list = data?.search_item_list || data?.videos || data?.data || [];
    return list.slice(0, 10).map((entry) => {
      const v = entry.aweme_info || entry;
      const author = v.author?.unique_id || v.author?.nickname || null;
      const id = v.aweme_id || v.id;
      return {
        platform: "tiktok",
        title: v.desc || "TikTok Videosu",
        url:
          v.share_url ||
          (author && id
            ? `https://www.tiktok.com/@${author}/video/${id}`
            : ""),
        thumbnail: v.video?.cover?.url_list?.[0] || null,
        author,
        views: typeof v.statistics?.play_count === "number" ? v.statistics.play_count : null,
        likes: typeof v.statistics?.digg_count === "number" ? v.statistics.digg_count : null,
        duration: v.video?.duration
          ? `${Math.round(v.video.duration / 1000)}s`
          : null,
        publishedAt: v.create_time
          ? new Date(v.create_time * 1000).toISOString()
          : null,
        description: v.desc || null,
        source: "scrapecreators",
      };
    }).filter((item) => item.url);
  }

  if (platform === "instagram") {
    const data = await scGet(
      `/instagram/reels/search?query=${encodeURIComponent(q)}`,
      apiKey
    );
    const list = data?.reels || data?.items || data?.data || [];
    return list.slice(0, 10).map((item) => ({
      platform: "instagram",
      title: (item.caption?.text || item.caption || "Instagram Reel").slice(0, 120),
      url:
        item.url ||
        (item.code ? `https://www.instagram.com/reel/${item.code}/` : ""),
      thumbnail: item.thumbnail_url || item.display_url || null,
      author: item.user?.username || item.owner?.username || null,
      views: typeof item.play_count === "number" ? item.play_count : null,
      likes: typeof item.like_count === "number" ? item.like_count : null,
      duration: item.video_duration ? `${Math.round(item.video_duration)}s` : null,
      publishedAt: item.taken_at
        ? new Date(item.taken_at * 1000).toISOString()
        : null,
      description: item.caption?.text || item.caption || null,
      source: "scrapecreators",
    })).filter((item) => item.url);
  }

  // X
  const data = await scGet(
    `/twitter/search?query=${encodeURIComponent(q)}`,
    apiKey
  );
  const list = data?.tweets || data?.data || [];
  return list.slice(0, 10).map((t) => ({
    platform: "x",
    title: (t.text || t.full_text || "X Gönderisi").slice(0, 140),
    url: t.url || "",
    thumbnail: t.media?.[0]?.media_url_https || null,
    author: t.user?.screen_name ? `@${t.user.screen_name}` : null,
    views: typeof t.views === "number" ? t.views : null,
    likes: typeof t.favorite_count === "number" ? t.favorite_count : null,
    duration: null,
    publishedAt: t.created_at || null,
    description: t.text || t.full_text || null,
    source: "scrapecreators",
  })).filter((item) => item.url);
}
