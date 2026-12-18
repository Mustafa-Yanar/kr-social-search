const BASE_URL = "https://ensembledata.com/apis";

async function edGet(path, params) {
  const url = new URL(`${BASE_URL}${path}`);
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, String(v));
  }
  const res = await fetch(url);
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`EnsembleData hatası (${res.status}): ${text.slice(0, 200)}`);
  }
  return res.json();
}

export async function searchWithEnsembleData(platform, queries) {
  const token = process.env.ENSEMBLEDATA_TOKEN;
  if (!token) {
    throw new Error(
      "Windows worker .env dosyasında ENSEMBLEDATA_TOKEN tanımlı değil."
    );
  }

  const q = queries[0];
  if (!q) return [];

  if (platform === "tiktok") {
    const data = await edGet("/tt/keyword/search", {
      name: q,
      cursor: 0,
      period: 180,
      sorting: 0,
      token,
    });
    const list = data?.data?.data || [];
    return list.slice(0, 10).map((entry) => {
      const v = entry.aweme_info || entry;
      const author = v.author?.unique_id || null;
      const id = v.aweme_id;
      return {
        platform: "tiktok",
        title: v.desc || "TikTok Videosu",
        url:
          author && id
            ? `https://www.tiktok.com/@${author}/video/${id}`
            : v.share_url || "",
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
        source: "ensembledata",
      };
    }).filter((item) => item.url);
  }

  if (platform === "instagram") {
    const tag = q.replace(/^#/, "").replace(/\s+/g, "");
    const data = await edGet("/instagram/hashtag/posts", {
      name: tag,
      token,
    });
    const list = data?.data?.posts || [];
    return list.slice(0, 10).map((p) => {
      const node = p.node || p;
      return {
        platform: "instagram",
        title: (node.edge_media_to_caption?.edges?.[0]?.node?.text || "Instagram Gönderisi").slice(0, 120),
        url: node.shortcode
          ? `https://www.instagram.com/p/${node.shortcode}/`
          : "",
        thumbnail: node.display_url || node.thumbnail_src || null,
        author: node.owner?.username || null,
        views: typeof node.video_view_count === "number" ? node.video_view_count : null,
        likes: typeof node.edge_liked_by?.count === "number" ? node.edge_liked_by.count : null,
        duration: null,
        publishedAt: node.taken_at_timestamp
          ? new Date(node.taken_at_timestamp * 1000).toISOString()
          : null,
        description: node.edge_media_to_caption?.edges?.[0]?.node?.text || null,
        source: "ensembledata",
      };
    }).filter((item) => item.url);
  }

  // X
  const data = await edGet("/twitter/search", {
    query: q,
    token,
  });
  const list = data?.data?.tweets || data?.data || [];
  return (Array.isArray(list) ? list : []).slice(0, 10).map((t) => ({
    platform: "x",
    title: (t.text || "X Gönderisi").slice(0, 140),
    url: t.url || "",
    thumbnail: null,
    author: t.author || null,
    views: typeof t.views === "number" ? t.views : null,
    likes: typeof t.likes === "number" ? t.likes : null,
    duration: null,
    publishedAt: t.created_at || null,
    description: t.text || null,
    source: "ensembledata",
  })).filter((item) => item.url);
}
