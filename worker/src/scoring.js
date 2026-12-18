/**
 * Gelecekte eklenecek özel puanlama metriği için hazır kanca (hook).
 * Her video objesi şu standart alanlarla gelir:
 *   { platform, title, url, thumbnail, author, views, likes, duration, publishedAt, reason }
 *
 * Şimdilik passthrough olarak çalışır (sıralamaya dokunmaz).
 */
export function applyCustomScoring(videos) {
  return videos;
}
