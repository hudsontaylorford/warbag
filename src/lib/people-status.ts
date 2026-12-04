/**
 * What People says about whether someone has started using warbag: "Signed in"
 * once they've signed in normally (a family link or personal link doesn't
 * count), else when the last sign-in invite was emailed, else "Not signed in yet".
 */
export function personStatus(p: { signedInAt: Date | null; invitedAt: Date | null }): string {
  if (p.signedInAt) return "Signed in";
  if (p.invitedAt) return `Invited ${inviteTime(p.invitedAt)}`;
  return "Not signed in yet";
}

/** "Dec 4, 2:46 PM", in Hudson's time zone (as elsewhere on warbag). */
export function inviteTime(d: Date): string {
  const opts = { timeZone: "America/New_York" } as const;
  const day = d.toLocaleDateString("en-US", { ...opts, month: "short", day: "numeric" });
  const time = d.toLocaleTimeString("en-US", { ...opts, hour: "numeric", minute: "2-digit" });
  return `${day}, ${time}`;
}
