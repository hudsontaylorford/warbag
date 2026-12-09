"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createContext, Fragment, useActionState, useCallback, useContext, useMemo, useRef, useState } from "react";
import { firstLine, isSort, MAX_FOLDER_NAME, rowDate, songName, sortSongs, SORTS, type Folder, type Sort, type SongFields, type SongRow, type Written } from "@/lib/twang/song";
import { choicePill, choicePillOn, focus, inkPill, sectionLabel, washPill } from "@/components/ui/look";
import { Alert } from "@/components/ui/Alert";
import { createFolderAction, lookupWordAction } from "./actions";
import { Words, type WordsState } from "./Words";

type Desk = {
  /** Looks a word up in the Words pane (and shows the pane on a phone). */
  lookUp: (word: string, line?: number | null) => void;
  /** A save the server confirmed, so the song's row shows it straight away. */
  saved: (id: string, fields: SongFields) => void;
  /** Written dates the server confirmed, for one song or many. */
  written: (ids: string[], written: Written) => void;
  /** A song's recordings changed (added or deleted). */
  recordings: (id: string, n: number) => void;
};

const DeskContext = createContext<Desk | null>(null);

/** The workspace's word look-up and song list, for the editor inside it. */
export function useDesk(): Desk {
  const desk = useContext(DeskContext);
  if (!desk) throw new Error("useDesk outside the Twang workspace");
  return desk;
}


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
export function Workspace({
  folders,
  songs,
  inTrash,
  starred,
  children,
}: {
  folders: Folder[];
  songs: SongRow[];
  inTrash: number;
  /** This person's starred words, as last loaded. */
  starred: string[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  const folderId = params.get("folder");
  const open = pathname.replace(/^\/twang\/?/, "").split("/")[0] || null; // a song id, "new", or nothing
  const view = open ? "song" : "list";

  const sort: Sort = isSort(params.get("sort")) ? (params.get("sort") as Sort) : "edited";
  const audioOnly = params.get("audio") === "1";

  // Changes the server confirmed since the list was last loaded, laid over it until the next load.
  const [loaded, setLoaded] = useState(songs);
  const [edits, setEdits] = useState<Record<string, Partial<SongRow>>>({});
  if (loaded !== songs) {
    setLoaded(songs);
    setEdits({});
  }
  const rows = useMemo(() => {
    const byId = new Map(songs.map((s) => [s.id, s]));
    for (const [id, e] of Object.entries(edits)) {
      const was = byId.get(id);
      if (was) byId.set(id, { ...was, ...e });
      else if (e.title !== undefined) {
        // A song made since the list was loaded.
        const now = new Date().toISOString();
        byId.set(id, { id, title: "", folderId: null, firstLine: "", written: { year: null, month: null }, recordings: 0, createdAt: now, updatedAt: now, trashedAt: null, ...e });
      }
    }
    return [...byId.values()];
  }, [songs, edits]);
  const patch = useCallback((id: string, p: Partial<SongRow>) => setEdits((all) => ({ ...all, [id]: { ...all[id], ...p } })), []);
  const saved = useCallback(
    (id: string, f: SongFields) => patch(id, { title: f.title, folderId: f.folderId, firstLine: firstLine(f.lyrics), updatedAt: new Date().toISOString() }),
    [patch],
  );
  const written = useCallback((ids: string[], w: Written) => ids.forEach((id) => patch(id, { written: w })), [patch]);
  const recordings = useCallback((id: string, n: number) => patch(id, { recordings: n }), [patch]);

  // New song always starts a blank one, even from a new song that has just been saved.
  const [fresh, setFresh] = useState(0);

  // Words: the last look-up stays until another replaces it.
  const [words, setWords] = useState<WordsState>({ kind: "idle" });
  const [query, setQuery] = useState("");
  const asked = useRef(0);
  const wordsPane = useRef<HTMLElement>(null);
  const lookUp = useCallback(async (raw: string, line: number | null = null) => {
    const w = raw.trim();
    if (!w) return;
    setQuery(w);
    const n = ++asked.current;
    setWords({ kind: "loading", word: w, line });
    // On a phone, Words is under the song: bring it into view.
    if (!window.matchMedia("(min-width: 64rem)").matches) wordsPane.current?.scrollIntoView({ block: "start" });
    let r: Awaited<ReturnType<typeof lookupWordAction>>;
    try {
      r = await lookupWordAction(w);
    } catch {
      r = { error: "Couldn't reach warbag. Check your connection and try again." };
    }
    if (n !== asked.current) return; // A newer look-up took over.
    setWords(r.help ? { kind: "done", help: r.help, line } : { kind: "error", word: w, line, error: r.error ?? "Couldn't look that word up. Try again." });
  }, [setQuery]);
  const desk = useMemo(() => ({ lookUp: (w: string, line?: number | null) => void lookUp(w, line), saved, written, recordings }), [lookUp, saved, written, recordings]);

  const current = folderId ? folders.find((f) => f.id === folderId) : null;
  const shown = sortSongs(
    rows.filter((s) => (!current || s.folderId === current.id) && (!audioOnly || s.recordings > 0)),
    sort,
  );
  const inFolder = (id: string) => rows.filter((s) => s.folderId === id).length;
  // Links keep the folder, order and audio filter you're on.
  const linkQuery = (folder: string | null) => {
    const p = new URLSearchParams();
    if (folder) p.set("folder", folder);
    if (sort !== "edited") p.set("sort", sort);
    if (audioOnly) p.set("audio", "1");
    const out = p.toString();
    return out ? `?${out}` : "";
  };
  const q = linkQuery(current?.id ?? null);

  return (
    <DeskContext.Provider value={desk}>
      <div className="lg:grid lg:min-h-0 lg:flex-1 lg:grid-rows-[minmax(0,1fr)] lg:grid-cols-[17rem_minmax(0,1fr)_20rem] xl:grid-cols-[13rem_17rem_minmax(0,1fr)_22rem]">
        <FoldersPane folders={folders} current={current?.id ?? null} all={rows.length} inFolder={inFolder} inTrash={inTrash} query={linkQuery} />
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
          sort={sort}
          audioOnly={audioOnly}
          query={linkQuery}
        />
        <main className={`${view === "list" ? "hidden" : ""} min-w-0 px-4 py-5 lg:relative lg:block lg:overflow-y-auto lg:border-r lg:border-line lg:px-8 lg:py-6`}>
          <Fragment key={fresh}>{children}</Fragment>
        </main>
        <aside
          ref={wordsPane}
          aria-label="Words"
          className={`${view === "list" ? "hidden" : ""} scroll-mt-2 border-t border-line px-4 py-5 lg:relative lg:flex lg:min-h-0 lg:flex-col lg:overflow-y-auto lg:border-t-0 lg:px-5`}
        >
          <Words state={words} query={query} onQuery={setQuery} lookUp={(w, line) => void lookUp(w, line)} starred={starred} />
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
  query,
}: {
  folders: Folder[];
  current: string | null;
  all: number;
  inFolder: (id: string) => number;
  inTrash: number;
  query: (folder: string | null) => string;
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
        {row(current === null, `/twang${query(null)}`, "All songs", all)}
        {folders.map((f) => row(current === f.id, `/twang${query(f.id)}`, f.name, inFolder(f.id), f.id))}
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
          <Link href="/twang/dates" className={folderRowOff}>
            Written dates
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
  sort,
  audioOnly,
  query,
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
  sort: Sort;
  audioOnly: boolean;
  query: (folder: string | null) => string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  // Order and the audio filter live in the address, so a reload or a shared tab keeps them.
  const setParam = (key: string, value: string | null) => {
    const p = new URLSearchParams(params);
    if (value === null) p.delete(key);
    else p.set(key, value);
    p.delete("trashed");
    const out = p.toString();
    router.replace(`${pathname}${out ? `?${out}` : ""}`, { scroll: false });
  };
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
            <Link href={`/twang${query(null)}`} className={choicePill}>
              All songs
            </Link>
          )}
          {folders.map((f) =>
            current?.id === f.id ? (
              <span key={f.id} aria-current="page" className={`${choicePillOn} break-words`}>
                {f.name}
              </span>
            ) : (
              <Link key={f.id} href={`/twang${query(f.id)}`} className={`${choicePill} break-words`}>
                {f.name}
              </Link>
            ),
          )}
        </nav>
      )}

      <div className="flex flex-wrap items-center gap-2 lg:px-1">
        <label className="flex items-center gap-2">
          <span className="text-[15px] font-semibold lg:text-sm">Sort</span>
          <select
            value={sort}
            onChange={(e) => setParam("sort", e.target.value === "edited" ? null : e.target.value)}
            className={`min-h-11 rounded-pill border border-line bg-field px-3 text-[15px] font-bold lg:text-sm ${focus}`}
          >
            {SORTS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          aria-pressed={audioOnly}
          onClick={() => setParam("audio", audioOnly ? null : "1")}
          className={`${audioOnly ? choicePillOn : choicePill} gap-1.5 lg:text-sm ${focus}`}
        >
          <AudioMark />
          Has audio
        </button>
      </div>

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
                  <span className="flex flex-wrap items-center gap-x-3 text-sm text-soft lg:text-xs">
                    <span>{rowDate(s)}</span>
                    {s.recordings > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <AudioMark />
                        <span aria-hidden>{s.recordings}</span>
                        <span className="sr-only">{s.recordings === 1 ? "1 recording" : `${s.recordings} recordings`}</span>
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-card bg-field p-card text-soft shadow-card lg:bg-transparent lg:p-1 lg:shadow-none">
          {audioOnly ? "No songs with recordings here." : current ? "No songs in this folder yet." : "No songs yet. Tap New song to write one."}
        </p>
      )}

      <nav aria-label="More" className="flex flex-wrap gap-2 xl:hidden">
        <Link href="/twang/folders" className={washPill}>
          Folders
        </Link>
        <Link href="/twang/import" className={washPill}>
          Import
        </Link>
        <Link href="/twang/dates" className={washPill}>
          Written dates
        </Link>
        <Link href="/twang/trash" className={washPill}>
          Trash{inTrash > 0 ? ` (${inTrash})` : ""}
        </Link>
      </nav>
    </section>
  );
}

/** A small sound-wave mark for songs with recordings. Decorative: the count beside it is spoken. */
function AudioMark() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" width="14" height="14" className="shrink-0" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
      <path d="M2 6.5v3M5 4v8M8 2v12M11 4.5v7M14 6.5v3" />
    </svg>
  );
}
