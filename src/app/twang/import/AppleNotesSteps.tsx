/**
 * How to make the Apple Notes Shortcut on an iPhone (or Mac): it saves the
 * chosen notes as text files in a zip named "Apple Notes", which Import reads.
 * The same steps are in docs/TWANG.md.
 */
export function AppleNotesSteps() {
  const step = "pl-1";
  const code = "font-semibold";
  return (
    <details className="rounded-card border border-line bg-field px-card shadow-card">
      <summary className="min-h-12 cursor-pointer content-center text-[17px] font-semibold">Bring in songs from Apple Notes</summary>
      <div className="flex flex-col gap-4 pb-5 text-[15px]">
        <p>
          Make a Shortcut once on your iPhone. It saves your song notes as a zip named “Apple Notes”, which you choose here. The songs go in a folder called “Apple Notes”, and each
          song&apos;s Written date is the month the note was made.
        </p>

        <div className="flex flex-col gap-2">
          <h2 className="font-bold">First, decide which notes are songs</h2>
          <ul className="list-disc pl-5 text-soft">
            <li>
              <span className="text-ink">Easiest:</span> keep your songs in their own Notes folder, such as “Songs”.
            </li>
            <li>
              <span className="text-ink">Or a word in the title:</span> put a word like “lyrics” in each song note&apos;s title. The word comes into Twang as part of the title, so you
              may want to rename songs after.
            </li>
          </ul>
        </div>

        <div className="flex flex-col gap-2">
          <h2 className="font-bold">Make the Shortcut</h2>
          <ol className="flex list-decimal flex-col gap-2 pl-5">
            <li className={step}>
              Open the <span className={code}>Shortcuts</span> app, tap <span className={code}>+</span>, and name it “Songs for Twang”.
            </li>
            <li className={step}>
              Add <span className={code}>Find Notes</span>. Tap <span className={code}>Add Filter</span> and set it to <span className={code}>Folder is Songs</span>, or{" "}
              <span className={code}>Name contains lyrics</span>. Leave <span className={code}>Limit</span> off.
            </li>
            <li className={step}>
              Add <span className={code}>Repeat with Each</span>, for the Notes. Put the next four steps inside it.
            </li>
            <li className={step}>
              Add <span className={code}>Format Date</span>. Set the date to <span className={code}>Repeat Item</span>, then tap it and choose{" "}
              <span className={code}>Creation Date</span>. Set Date Format to <span className={code}>Custom</span> and type <span className={code}>yyyy-MM-dd</span>.
            </li>
            <li className={step}>
              Add <span className={code}>Text</span> and put <span className={code}>Repeat Item</span> in it (this is the note&apos;s words).
            </li>
            <li className={step}>
              Add <span className={code}>Set Name</span> for that Text. Name it <span className={code}>Formatted Date</span>, a space, <span className={code}>Repeat Item</span> (tap
              it and choose <span className={code}>Name</span>), then <span className={code}>.txt</span>.
            </li>
            <li className={step}>
              Add <span className={code}>Add to Variable</span> and call the variable “Songs”.
            </li>
            <li className={step}>
              After <span className={code}>End Repeat</span>, add <span className={code}>Make Archive</span> for the Songs variable. Choose <span className={code}>.zip</span> and
              name it <span className={code}>Apple Notes</span>.
            </li>
            <li className={step}>
              Add <span className={code}>Save File</span>, with <span className={code}>Ask Where to Save</span> on.
            </li>
          </ol>
        </div>

        <div className="flex flex-col gap-2">
          <h2 className="font-bold">Each time you import</h2>
          <ol className="flex list-decimal flex-col gap-2 pl-5">
            <li className={step}>Run the Shortcut and save the zip in Files.</li>
            <li className={step}>
              Here, tap <span className={code}>Choose files</span> and choose “Apple Notes.zip”.
            </li>
          </ol>
          <p className="text-soft">
            Running it again later is fine: songs already here are skipped. A note you&apos;ve changed since comes in as a new song. Pictures, drawings and recordings in notes
            aren&apos;t brought in.
          </p>
        </div>
      </div>
    </details>
  );
}
