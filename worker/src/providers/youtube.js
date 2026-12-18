function parseIsoDuration(iso) {
  if (!iso || typeof iso !== "string") return null;
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return null;
  const h = Number(match[1] || 0);
  const m = Number(match[2] || 0);
  const s = Number(match[3] || 0);
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${m}:${String(s).padStart(2, "0")}`;
}

export async function searchYouTube(queries, maxPerQuery = 6) {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) {
    throw new Error(
      "Windows worker .env dosyasında YOUTUBE_API_KEY tanımlı değil."
    );
  }

  const videoIds = new Set();

  for (const q of queries) {
    const url = new URL("https://www.googleapis.com/youtube/v3/search");
    url.searchParams.set("part", "id");
    url.searchParams.set("type", "video");
    url.searchParams.set("maxResults", String(maxPerQuery));
    url.searchParams.set("q", q);
    url.searchParams.set("key", apiKey);

    const res = await fetch(url);
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`YouTube Data API hatası (${res.status}): ${text.slice(0, 200)}`);
    }
    const data = await res.json();
    for (const item of data.items || []) {
      const id = item?.id?.videoId;
      if (id) videoIds.add(id);
    }
  }

  const ids = Array.from(videoIds).slice(0, 15);
  if (ids.length === 0) return [];

  const detailsUrl = new URL("https://www.googleapis.com/youtube/v3/videos");
  detailsUrl.searchParams.set("part", "snippet,statistics,contentDetails");
  detailsUrl.searchParams.set("id", ids.join(","));
  detailsUrl.searchParams.set("key", apiKey);

  const detailsRes = await fetch(detailsUrl);
  if (!detailsRes.ok) {
    const text = await detailsRes.text();
    throw new Error(`YouTube videos.list hatası (${detailsRes.status}): ${text.slice(0, 200)}`);
  }

  const detailsData = await detailsRes.json();

  return (detailsData.items || []).map((item) => {
    const snippet = item.snippet || {};
    const stats = item.statistics || {};
    const thumbs = snippet.thumbnails || {};
    const thumb =
      thumbs.high?.url || thumbs.medium?.url || thumbs.default?.url || null;

    return {
      platform: "youtube",
      title: snippet.title || "",
      url: `https://www.youtube.com/watch?v=${item.id}`,
      thumbnail: thumb,
      author: snippet.channelTitle || null,
      views: stats.viewCount ? Number(stats.viewCount) : null,
      likes: stats.likeCount ? Number(stats.likeCount) : null,
      duration: parseIsoDuration(item.contentDetails?.duration),
      publishedAt: snippet.publishedAt || null,
      description: snippet.description || null,
      source: "youtube-api",
    };
  });
}
