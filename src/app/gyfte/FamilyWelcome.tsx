import Link from "next/link";

/**
 * After a tap on your name, or your personal link: this phone opens Gyfte
 * for this family only. Says so once, with the way to a full sign-in.
 */
export function FamilyWelcome({ family, next }: { family: string | null; next: string }) {
  return (
    <p role="status" className="rounded-[var(--radius-control)] bg-wash px-4 py-3 text-sm">
      You&apos;re in. This phone opens {family ? `${family}'s gift lists` : "your family's gift lists"}. To use the rest of warbag
      here,{" "}
      <Link href={`/sign-in?next=${encodeURIComponent(next)}`} className="font-semibold text-accent underline-offset-4 hover:underline">
        sign in with your email
      </Link>
      .
    </p>
  );
}
