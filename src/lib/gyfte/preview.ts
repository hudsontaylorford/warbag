/** "1 gift", "12 gifts", "No gifts yet". */
export function giftCount(n: number): string {
  return n === 0 ? "No gifts yet" : `${n} ${n === 1 ? "gift" : "gifts"}`;
}

/**
 * A list's size where lists are listed: every gift, and how many are already
 * received, so the numbers add up ("15 gifts · 11 received" means 4 left).
 */
export function giftTotals(open: number, got: number): { gifts: string; got: string | null } {
  const all = open + got;
  return { gifts: `${all} ${all === 1 ? "gift" : "gifts"}`, got: got > 0 ? `${got} received` : null };
}
