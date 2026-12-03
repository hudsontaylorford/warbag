/**
 * Which years show on a family page or family link. This year always shows
 * (with a past year you're looking at beside it). The other earlier years
 * show as links when there are two or fewer; more than that fold under one
 * "Past years". Newest first.
 */
export function yearsView(years: string[], year: string): { latest: string; viewingPast: boolean; links: string[]; folded: string[] } {
  const latest = years[years.length - 1] ?? year;
  const viewingPast = year !== latest;
  const past = years.slice(0, -1).reverse().filter((y) => y !== year);
  const fold = past.length + (viewingPast ? 1 : 0) > 2;
  return { latest, viewingPast, links: fold ? [] : past, folded: fold ? past : [] };
}
