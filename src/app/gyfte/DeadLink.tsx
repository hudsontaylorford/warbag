import { Monogram } from "@/components/ui/Monogram";

/**
 * A Gyfte link that no longer works (a family link that was replaced or
 * turned off, a share link that was turned off): a plain page instead of a
 * bare 404, saying what to do. Says nothing about whose link it was.
 */
export function DeadLink() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col px-4 pt-8 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <p className="flex items-center gap-2 text-[15px] text-soft">
        <Monogram letter="G" size="sm" tone="ember" />
        Gyfte
      </p>
      <div className="flex flex-1 flex-col justify-center gap-4">
        <h1 className="font-display text-big-title font-normal">This link isn&apos;t working</h1>
        <p className="text-[19px] leading-[1.45]">It may have been replaced or turned off. Ask whoever sent it for the new one.</p>
      </div>
    </main>
  );
}
