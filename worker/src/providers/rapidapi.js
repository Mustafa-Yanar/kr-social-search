const HOSTS = {
  tiktok: process.env.RAPIDAPI_TIKTOK_HOST || "tiktok-scraper7.p.rapidapi.com",
  instagram:
    process.env.RAPIDAPI_INSTAGRAM_HOST ||
    "instagram-scraper-api2.p.rapidapi.com",
  x: process.env.RAPIDAPI_X_HOST || "twitter-api45.p.rapidapi.com",
};

async function rapidGet(url, host, apiKey) {
  const res = await fetch(url, {
    headers: {
      "x-rapidapi-key": apiKey,
      "x-rapidapi-host": host,
    },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`RapidAPI (${host}) hatası (${res.status}): ${text.slice(0, 200)}`);
  }
  return res.json();
}

export async function searchWithRapidApi(platform, queries) {
  const apiKey = process.env.RAPIDAPI_KEY;
  if (!apiKey) {
    throw new Error("Windows worker .env dosyasında RAPIDAPI_KEY tanımlı değil.");
  }

  const host = HOSTS[platform];
  const q = queries[0];
  if (!host || !q) return [];

  if (platform === "tiktok") {
    const url = `https://${host}/feed/search?keywords=${encodeURIComponent(q)}&count=10`;
    const data = await rapidGet(url, host, apiKey);
    const videos = data?.data?.videos || data?.videos || [];
    return videos.map((v) => ({
      platform: "tiktok",
      title: v.title || "TikTok Videosu",
      url:
        v.author?.unique_id && v.video_id
          ? `https://www.tiktok.com/@${v.author.unique_id}/video/${v.video_id}`
          : v.play || "",
      thumbnail: v.cover || v.origin_cover || null,
      author: v.author?.nickname || v.author?.unique_id || null,
      views: typeof v.play_count === "number" ? v.play_count : null,
      likes: typeof v.digg_count === "number" ? v.digg_count : null,
      duration: v.duration ? `${v.duration}s` : null,
      publishedAt: v.create_time
        ? new Date(v.create_time * 1000).toISOString()
        : null,
      description: v.title || null,
      source: "rapidapi",
    })).filter((item) => item.url);
  }

  if (platform === "instagram") {
    const tag = q.replace(/^#/, "").replace(/\s+/g, "");
    const url = `https://${host}/v1/hashtag?hashtag=${encodeURIComponent(tag)}`;
    const data = await rapidGet(url, host, apiKey);
    const items = data?.data?.items || data?.items || [];
    return items.slice(0, 10).map((item) => ({
      platform: "instagram",
      title: (item.caption?.text || "Instagram Gönderisi").slice(0, 120),
      url: item.code ? `https://www.instagram.com/p/${item.code}/` : "",
      thumbnail:
        item.thumbnail_url || item.image_versions?.items?.[0]?.url || null,
      author: item.user?.username || null,
      views: typeof item.play_count === "number" ? item.play_count : null,
      likes: typeof item.like_count === "number" ? item.like_count : null,
      duration: item.video_duration ? `${Math.round(item.video_duration)}s` : null,
      publishedAt: item.taken_at
        ? new Date(item.taken_at * 1000).toISOString()
        : null,
      description: item.caption?.text || null,
      source: "rapidapi",
    })).filter((item) => item.url);
  }

  // X
  const url = `https://${host}/search.php?query=${encodeURIComponent(q)}&search_type=Top`;
  const data = await rapidGet(url, host, apiKey);
  const tweets = data?.timeline || data?.results || [];
  return tweets.slice(0, 10).map((t) => ({
    platform: "x",
    title: (t.text || "X Gönderisi").slice(0, 140),
    url:
      t.screen_name && t.tweet_id
        ? `https://x.com/${t.screen_name}/status/${t.tweet_id}`
        : "",
    thumbnail: t.media?.video?.[0]?.media_url_https || t.media?.photo?.[0]?.media_url_https || null,
    author: t.screen_name ? `@${t.screen_name}` : null,
    views: t.views ? Number(t.views) : null,
    likes: typeof t.favorites === "number" ? t.favorites : null,
    duration: null,
    publishedAt: t.created_at || null,
    description: t.text || null,
    source: "rapidapi",
  })).filter((item) => item.url);
}
