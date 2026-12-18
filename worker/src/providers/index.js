import { searchYouTube } from "./youtube.js";
import { searchWithSerper } from "./serper.js";
import { searchWithApify } from "./apify.js";
import { searchWithRapidApi } from "./rapidapi.js";
import { searchWithScrapeCreators } from "./scrapecreators.js";
import { searchWithEnsembleData } from "./ensembledata.js";

const SOCIAL_PROVIDERS = {
  serper: searchWithSerper,
  apify: searchWithApify,
  rapidapi: searchWithRapidApi,
  scrapecreators: searchWithScrapeCreators,
  ensembledata: searchWithEnsembleData,
};

function deduplicateByUrl(items) {
  const seen = new Set();
  const out = [];
  for (const item of items) {
    if (!item?.url) continue;
    const normalizedUrl = item.url.split("?")[0].replace(/\/+$/, "").toLowerCase();
    const key =
      item.platform === "youtube" ? item.url.toLowerCase() : normalizedUrl;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

/**
 * Seçili platformlarda paralel arama yapar:
 * - YouTube -> Resmi YouTube Data API v3
 * - TikTok / Instagram / X -> Kullanıcının dropdown'dan seçtiği sağlayıcı
 */
export async function searchAllPlatforms({ provider, platforms, generatedQueries }) {
  const socialSearchFn = SOCIAL_PROVIDERS[provider];
  if (!socialSearchFn) {
    throw new Error(`Desteklenmeyen sağlayıcı: ${provider}`);
  }

  const tasks = platforms.map(async (platform) => {
    const queries = generatedQueries[platform] || [];
    if (queries.length === 0) return { platform, items: [], error: null };

    try {
      const items =
        platform === "youtube"
          ? await searchYouTube(queries)
          : await socialSearchFn(platform, queries);
      return { platform, items, error: null };
    } catch (err) {
      return {
        platform,
        items: [],
        error: err instanceof Error ? err.message : String(err),
      };
    }
  });

  const settled = await Promise.all(tasks);
  const allItems = [];
  const errors = [];

  for (const res of settled) {
    allItems.push(...res.items);
    if (res.error) {
      errors.push(`${res.platform}: ${res.error}`);
    }
  }

  return {
    items: deduplicateByUrl(allItems),
    errors,
  };
}
