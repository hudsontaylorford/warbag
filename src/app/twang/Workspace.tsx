"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { createContext, Fragment, useActionState, useCallback, useContext, useMemo, useRef, useState } from "react";
import { firstLine, MAX_FOLDER_NAME, songName, type Folder, type SongFields, type SongRow } from "@/lib/twang/song";
import { choicePill, choicePillOn, focus, inkPill, sectionLabel, washPill } from "@/components/ui/look";
import { Alert } from "@/components/ui/Alert";
import { createFolderAction, lookupWordAction } from "./actions";
import { Words, type WordsState } from "./Words";

type Desk = {
  /** Looks a word up in the Words pane (and shows the pane on a phone). */
  lookUp: (word: string) => void;
  /** A save the server confirmed, so the song's row shows it straight away. */
  saved: (id: string, fields: SongFields) => void;
};

const DeskContext = createContext<Desk | null>(null);

/** The workspace's word look-up and song list, for the editor inside it. */
export function useDesk(): Desk {
  const desk = useContext(DeskContext);
  if (!desk) throw new Error("useDesk outside the Twang workspace");
  return desk;
}

const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/** A pane on a wide screen: its own scroll, a hairline on the right. */
// Each pane is also a positioning box (relative), so hidden absolutely placed
// pieces inside it (like the file input behind Add a recording) scroll with it
// instead of stretching the page.
const pane = "lg:relative lg:flex lg:min-h-0 lg:flex-col lg:overflow-y-auto lg:border-r lg:border-line";

/**
 * Folders | Songs | the song | Words. A phone shows the songs, or one song
 * with Words under it; from 64rem the songs, the song and Words sit side by
 * side; from 80rem Folders gets its own column too. Each pane scrolls on its
 * own there, like Hudson's Song Writer.
 */
export function Workspace({ folders, songs, inTrash, children }: { folders: Folder[]; songs: SongRow[]; inTrash: number; children: React.ReactNode }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const folderId = params.get("folder");
  const open = pathname.replace(/^\/twang\/?/, "").split("/")[0] || null; // a song id, "new", or nothing
  const view = open ? "song" : "list";

  // Saves the server confirmed since the list was last loaded: newest first, until the next load.
  const [loaded, setLoaded] = useState(songs);
  const [edits, setEdits] = useState<Record<string, SongRow>>({});
  if (loaded !== songs) {
    setLoaded(songs);
    setEdits({});
  }
  const rows = useMemo(() => {
    const byId = new Map(songs.map((s) => [s.id, s]));
    for (const e of Object.values(edits)) byId.set(e.id, e);
    return [...byId.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [songs, edits]);
  const saved = useCallback((id: string, f: SongFields) => {
    setEdits((all) => ({
      ...all,
      [id]: { id, title: f.title, folderId: f.folderId, firstLine: firstLine(f.lyrics), updatedAt: new Date().toISOString(), trashedAt: null },
    }));
  }, []);

  // New song always starts a blank one, even from a new song that has just been saved.
  const [fresh, setFresh] = useState(0);

  // Words: the last look-up stays until another replaces it.
  const [words, setWords] = useState<WordsState>({ kind: "idle" });
  const [query, setQuery] = useState("");
  const asked = useRef(0);
  const wordsPane = useRef<HTMLElement>(null);
  const lookUp = useCallback(async (raw: string) => {
    const w = raw.trim();
    if (!w) return;
    setQuery(w);
    const n = ++asked.current;
    setWords({ kind: "loading", word: w });
    // On a phone, Words is under the song: bring it into view.
    if (!window.matchMedia("(min-width: 64rem)").matches) wordsPane.current?.scrollIntoView({ block: "start" });
    let r: Awaited<ReturnType<typeof lookupWordAction>>;
    try {
      r = await lookupWordAction(w);
    } catch {
      r = { error: "Couldn't reach warbag. Check your connection and try again." };
    }
    if (n !== asked.current) return; // A newer look-up took over.
    setWords(r.help ? { kind: "done", help: r.help } : { kind: "error", word: w, error: r.error ?? "Couldn't look that word up. Try again." });
  }, []);
  const desk = useMemo(() => ({ lookUp: (w: string) => void lookUp(w), saved }), [lookUp, saved]);

  const current = folderId ? folders.find((f) => f.id === folderId) : null;
  const shown = current ? rows.filter((s) => s.folderId === current.id) : rows;
  const inFolder = (id: string) => rows.filter((s) => s.folderId === id).length;
  const q = current ? `?folder=${current.id}` : "";

  return (
    <DeskContext.Provider value={desk}>
      <div className="lg:grid lg:min-h-0 lg:flex-1 lg:grid-rows-[minmax(0,1fr)] lg:grid-cols-[17rem_minmax(0,1fr)_20rem] xl:grid-cols-[13rem_17rem_minmax(0,1fr)_22rem]">
        <FoldersPane folders={folders} current={current?.id ?? null} all={rows.length} inFolder={inFolder} inTrash={inTrash} />
        <SongsPane
          view={view}
          songs={shown}
          open={open}
          q={q}
          folders={folders}
          current={current ?? null}
          inTrash={inTrash}
          trashed={params.get("trashed") === "1"}
          onNew={() => setFresh((n) => n + 1)}
        />
        <main className={`${view === "list" ? "hidden" : ""} min-w-0 px-4 py-5 lg:relative lg:block lg:overflow-y-auto lg:border-r lg:border-line lg:px-8 lg:py-6`}>
          <Fragment key={fresh}>{children}</Fragment>
        </main>
        <aside
          ref={wordsPane}
          aria-label="Words"
          className={`${view === "list" ? "hidden" : ""} scroll-mt-2 border-t border-line px-4 py-5 lg:relative lg:flex lg:min-h-0 lg:flex-col lg:overflow-y-auto lg:border-t-0 lg:px-5`}
        >
          <Words state={words} query={query} onQuery={setQuery} lookUp={(w) => void lookUp(w)} />
        </aside>
      </div>
    </DeskContext.Provider>
  );
}

const folderRow = `flex min-h-11 items-center justify-between gap-2 rounded-pill px-3 text-[15px] ${focus}`;
const folderRowOff = `${folderRow} hover:bg-wash`;
const folderRowOn = `${folderRow} bg-ink font-bold text-page`;

/** The Folders column (80rem and up): every folder with its count, a quick add, then Trash and Import. */
function FoldersPane({
  folders,
  current,
  all,
  inFolder,
  inTrash,
}: {
  folders: Folder[];
  current: string | null;
  all: number;
  inFolder: (id: string) => number;
  inTrash: number;
}) {
  const row = (on: boolean, href: string, name: string, n: number, key?: string) =>
    on ? (
      <li key={key}>
        <span aria-current="page" className={folderRowOn}>
          <span className="min-w-0 truncate">{name}</span>
          <span className="tabular-nums">{n}</span>
        </span>
      </li>
    ) : (
      <li key={key}>
        <Link href={href} className={folderRowOff}>
          <span className="min-w-0 truncate">{name}</span>
          <span className="text-sm text-soft tabular-nums">{n}</span>
        </Link>
      </li>
    );
  return (
    <nav aria-label="Folders" className="hidden xl:relative xl:flex xl:min-h-0 xl:flex-col xl:gap-4 xl:overflow-y-auto xl:border-r xl:border-line xl:px-3 xl:py-4">
      <h2 className={`${sectionLabel} mx-3`}>Folders</h2>
      <ul className="flex flex-col gap-0.5">
        {row(current === null, "/twang", "All songs", all)}
        {folders.map((f) => row(current === f.id, `/twang?folder=${f.id}`, f.name, inFolder(f.id), f.id))}
      </ul>
      <AddFolder />
      <ul className="mt-auto flex flex-col gap-0.5 border-t border-line pt-3">
        <li>
          <Link href="/twang/trash" className={folderRowOff}>
            <span>Trash</span>
            <span className="text-sm text-soft tabular-nums">{inTrash}</span>
          </Link>
        </li>
        <li>
          <Link href="/twang/import" className={folderRowOff}>
            Import
          </Link>
        </li>
        <li>
          <Link href="/twang/folders" className={folderRowOff}>
            Rename or delete folders
          </Link>
        </li>
      </ul>
    </nav>
  );
}

/** "+ Folder": a name field that opens in place; the list updates once the server has added it. */
function AddFolder() {
  const [opened, setOpened] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState(async (prev: Parameters<typeof createFolderAction>[0], data: FormData) => {
    const next = await createFolderAction(prev, data);
    if (next.ok) {
      form.current?.reset();
      setOpened(false);
    }
    return next;
  }, {});
  if (!opened) {
    return (
      <div className="flex flex-col gap-1">
        <button type="button" onClick={() => setOpened(true)} className={`${washPill} self-start`}>
          + Folder
        </button>
        {state.ok && (
          <p role="status" className="mx-3 text-sm text-soft">
            Folder added ✓
          </p>
        )}
      </div>
    );
  }
  return (
    <form ref={form} action={action} className="flex flex-col gap-2">
      <label className="flex flex-col gap-1">
        <span className="mx-3 text-sm font-semibold">New folder</span>
        <input
          name="name"
          required
          autoFocus
          maxLength={MAX_FOLDER_NAME}
          enterKeyHint="done"
          onKeyDown={(e) => e.key === "Escape" && setOpened(false)}
          className={`min-h-11 rounded-pill border border-line bg-field px-4 text-[15px] ${focus}`}
        />
      </label>
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={inkPill}>
          {pending ? "Adding…" : "Add"}
        </button>
        <button type="button" onClick={() => setOpened(false)} className={washPill}>
          Cancel
        </button>
      </div>
      {!pending && state.error && <Alert>{state.error}</Alert>}
    </form>
  );
}

const songRow = `flex flex-col gap-0.5 rounded-card px-3 py-2.5 ${focus}`;

/** The Songs column: newest change first, the open song marked. On a phone it's the whole list screen. */
function SongsPane({
  view,
  songs,
  open,
  q,
  folders,
  current,
  inTrash,
  trashed,
  onNew,
}: {
  view: "list" | "song";
  songs: SongRow[];
  open: string | null;
  q: string;
  folders: Folder[];
  current: Folder | null;
  inTrash: number;
  trashed: boolean;
  onNew: () => void;
}) {
  const Title = view === "list" ? "h1" : "h2";
  return (
    <section
      aria-label="Songs"
      className={`${view === "song" ? "hidden" : "flex"} flex-col gap-5 px-4 py-6 ${pane} lg:gap-4 lg:px-3 lg:py-4`}
    >
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-4 lg:items-center lg:px-1">
        <Title className="min-w-0 font-display text-big-title font-normal tracking-[-0.01em] break-words lg:font-sans lg:text-[13px] lg:leading-normal lg:font-bold lg:tracking-[0.06em] lg:text-soft lg:uppercase">
          {current ? current.name : "Songs"}
        </Title>
        <Link
          href={`/twang/new${q}`}
          onClick={onNew}
          className={`inline-flex min-h-13 w-full items-center justify-center rounded-pill bg-ink px-6 text-[17px] font-extrabold text-page hover:bg-ink/90 sm:w-auto lg:min-h-11 lg:px-4 lg:text-[15px] lg:font-bold ${focus}`}
        >
          New song
        </Link>
      </div>

      {trashed && (
        <div className="flex flex-wrap items-center gap-x-3 rounded-card border border-line bg-wash px-4 py-2">
          <p role="status" className="text-[15px]">
            Moved to the Trash ✓
          </p>
          <Link href="/twang/trash" className="min-h-11 content-center text-[15px] text-accent underline underline-offset-4">
            Open Trash
          </Link>
        </div>
      )}

      {folders.length > 0 && (
        <nav aria-label="Folders" className="flex flex-wrap gap-2 xl:hidden">
          {!current ? (
            <span aria-current="page" className={choicePillOn}>
              All songs
            </span>
          ) : (
            <Link href="/twang" className={choicePill}>
              All songs
            </Link>
          )}
          {folders.map((f) =>
            current?.id === f.id ? (
              <span key={f.id} aria-current="page" className={`${choicePillOn} break-words`}>
                {f.name}
              </span>
            ) : (
              <Link key={f.id} href={`/twang?folder=${f.id}`} className={`${choicePill} break-words`}>
                {f.name}
              </Link>
            ),
          )}
        </nav>
      )}

      {songs.length > 0 ? (
        <ul className="flex flex-col gap-1 rounded-card bg-field p-1.5 shadow-card lg:bg-transparent lg:p-0 lg:shadow-none">
          {songs.map((s) => {
            const on = s.id === open;
            return (
              <li key={s.id}>
                <Link
                  href={`/twang/${s.id}${q}`}
                  aria-current={on ? "page" : undefined}
                  className={`${songRow} ${on ? "bg-wash ring-1 ring-line lg:bg-field lg:shadow-card lg:ring-0" : "hover:bg-wash"}`}
                >
                  <span className={`text-[19px] leading-snug font-bold break-words lg:text-base ${s.title.trim() ? "" : "text-soft"}`}>{songName(s.title)}</span>
                  {s.firstLine && <span className="truncate text-[15px] text-soft lg:text-sm">{s.firstLine}</span>}
                  <span className="text-sm text-soft lg:text-xs">Changed {day(s.updatedAt)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-card bg-field p-card text-soft shadow-card lg:bg-transparent lg:p-1 lg:shadow-none">
          {current ? "No songs in this folder yet." : "No songs yet. Tap New song to write one."}
        </p>
      )}

      <nav aria-label="More" className="flex flex-wrap gap-2 xl:hidden">
        <Link href="/twang/folders" className={washPill}>
          Folders
        </Link>
        <Link href="/twang/import" className={washPill}>
          Import
        </Link>
        <Link href="/twang/trash" className={washPill}>
          Trash{inTrash > 0 ? ` (${inTrash})` : ""}
        </Link>
      </nav>
    </section>
  );
}
