import "server-only";
import ExcelJS from "exceljs";
import { pool } from "../db";
import { InputError } from "../errors";
import { AccessDenied, requireFullSignIn, type Actor } from "../access";
import { canUseGyfte } from "./data";
import { giftKey, kidNamesKey, namesIn, readGiftSheet, type SheetImport } from "./sheet-import";
import { applyPlan, type ImportPlan } from "./import-plan";

/**
 * Spreadsheet import, in two steps:
 *   1. upload: the file is read into a private draft (only its owner sees it)
 *   2. apply: the owner's reviewed choices become lists they own
 * The file itself isn't stored. Imported lists are private until shared.
 */

export const IMPORT_MAX_BYTES = 900_000; // under the 1 MB form limit
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Importing a spreadsheet makes lists and shares them with a family, so it
 * needs a full sign-in: never from a family link (CLAUDE.md, family-link
 * sign-ins). Every step below checks, not just the page.
 */
export async function createImportDraft(actor: Actor, fileName: string, bytes: ArrayBuffer): Promise<string> {
  requireFullSignIn(actor);
  if (!(await canUseGyfte(actor))) throw new AccessDenied();
  if (bytes.byteLength === 0) throw new InputError("Choose a file first.");
  if (bytes.byteLength > IMPORT_MAX_BYTES) throw new InputError("That file is too big. Gift sheets are usually well under 1 MB.");

  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(bytes);
  } catch {
    throw new InputError("That file couldn't be read. In Google Sheets, use File, Download, Microsoft Excel (.xlsx).");
  }
  const sheet = readGiftSheet(wb);
  if (sheet.lists.length === 0) {
    throw new InputError("No gift lists found. Each person's tab needs a header row like Gift / Idea, Description, Size, Color, Location.");
  }

  // One open draft at a time per person.
  await pool.query("delete from gyfte_imports where owner_id = $1 and applied_at is null", [actor.id]);
  const { rows } = await pool.query<{ id: string }>(
    "insert into gyfte_imports (owner_id, file_name, data) values ($1, $2, $3) returning id",
    [actor.id, fileName.slice(0, 200), JSON.stringify(sheet)],
  );
  return rows[0].id;
}

export type ImportDraft = {
  id: string;
  fileName: string;
  createdAt: Date;
  appliedAt: Date | null;
  sheet: SheetImport;
  /** Lists that already exist, as keys (see existingTargets); the review skips matching rows. */
  existing: string[];
  /** Gifts already in your families, as giftKey()s: the review skips matching rows whatever the mapping. */
  existingGifts: string[];
};

async function loadDraft(actor: Actor, id: string) {
  requireFullSignIn(actor);
  if (!UUID.test(id)) throw new AccessDenied();
  const { rows } = await pool.query(
    `select id, owner_id, file_name as "fileName", created_at as "createdAt", applied_at as "appliedAt", data
     from gyfte_imports where id = $1`,
    [id],
  );
  if (!rows[0] || rows[0].owner_id !== actor.id) throw new AccessDenied();
  return rows[0] as { id: string; fileName: string; createdAt: Date; appliedAt: Date | null; data: SheetImport };
}

/**
 * Christmas lists that already exist for anyone this import could map a
 * tab to, as keys the review can match whatever is picked for each tab:
 *   user:<userId>|<year>                   someone's own list (you or a member)
 *   kid:<parentId>|<kid names>|<year>      a kid's or joint list, per parent
 *   name:<ownerId>|<name>|<year>           a name-only list you manage
 * Only people in your groups (and you) are covered, the same people the
 * review lets you pick. Applying skips the same lists, so these only make
 * the review honest; they don't guard anything.
 */
async function existingTargets(actor: Actor): Promise<string[]> {
  const people = `(select m2.user_id from group_members m1
                   join gyfte_groups g on g.access_group_id = m1.group_id
                   join group_members m2 on m2.group_id = m1.group_id
                   where m1.user_id = $1 union select $1)`;
  const keys = new Set<string>();
  const own = await pool.query<{ user_id: string; year: number }>(
    `select distinct recipient_user_id as user_id, extract(year from occasion_date)::int as year
     from gyfte_lists where occasion = 'christmas' and recipient_user_id in ${people}`,
    [actor.id],
  );
  for (const r of own.rows) keys.add(`user:${r.user_id}|${r.year}`);
  const named = await pool.query<{ name: string; year: number }>(
    `select distinct lower(recipient_name) as name, extract(year from occasion_date)::int as year
     from gyfte_lists l where owner_id = $1 and occasion = 'christmas' and recipient_user_id is null
       and not exists (select 1 from gyfte_list_kids where list_id = l.id)`,
    [actor.id],
  );
  for (const r of named.rows) keys.add(`name:${actor.id}|${r.name}|${r.year}`);
  const kids = await pool.query<{ year: number; names: string[]; parents: string[][] }>(
    `select extract(year from l.occasion_date)::int as year,
       array_agg(k.name order by k.id) as names,
       array_agg((select array_agg(p.user_id) from gyfte_kid_parents p where p.kid_id = k.id) order by k.id) as parents
     from gyfte_lists l
     join gyfte_list_kids lk on lk.list_id = l.id
     join gyfte_kids k on k.id = lk.kid_id
     where l.occasion = 'christmas'
       and exists (select 1 from gyfte_list_kids x join gyfte_kid_parents p on p.kid_id = x.kid_id
                   where x.list_id = l.id and p.user_id in ${people})
     group by l.id`,
    [actor.id],
  );
  for (const r of kids.rows) {
    // A parent of every kid on the list (how the import finds kids: by parent and name).
    const shared = (r.parents[0] ?? []).filter((p) => r.parents.every((ps) => (ps ?? []).includes(p)));
    for (const p of shared) keys.add(`kid:${p}|${kidNamesKey(r.names)}|${r.year}`);
  }
  return [...keys];
}

/**
 * Gifts already on Christmas lists filed in the importer's (real) families,
 * keyed by family, year, each person the list is for (its name, each name in
 * it, and each kid on it) and the gift's name. Same rule as the apply step.
 */
async function existingGifts(actor: Actor): Promise<string[]> {
  const { rows } = await pool.query<{ group_id: string; year: number; recipient: string; kids: string[] | null; gift: string }>(
    `select l.group_id, extract(year from l.occasion_date)::int as year, l.recipient_name as recipient,
       (select array_agg(k.name) from gyfte_list_kids lk join gyfte_kids k on k.id = lk.kid_id where lk.list_id = l.id) as kids,
       i.name as gift
     from gyfte_lists l join gyfte_items i on i.list_id = l.id
     where l.occasion = 'christmas' and l.group_id in (
       select g.id from gyfte_groups g join group_members m on m.group_id = g.access_group_id
       where m.user_id = $1 and not g.is_sample)`,
    [actor.id],
  );
  const keys = new Set<string>();
  for (const r of rows) {
    for (const person of new Set([...namesIn(r.recipient), ...(r.kids ?? []).flatMap(namesIn)])) {
      keys.add(giftKey(r.group_id, r.year, person, r.gift));
    }
  }
  return [...keys];
}

export async function getImportDraft(actor: Actor, id: string): Promise<ImportDraft> {
  const d = await loadDraft(actor, id);
  return {
    id: d.id,
    fileName: d.fileName,
    createdAt: d.createdAt,
    appliedAt: d.appliedAt,
    sheet: d.data,
    existing: await existingTargets(actor),
    existingGifts: await existingGifts(actor),
  };
}

/** The person's open (not yet imported) draft, if any. */
export async function openDraftId(actor: Actor): Promise<string | null> {
  requireFullSignIn(actor);
  const { rows } = await pool.query<{ id: string }>(
    "select id from gyfte_imports where owner_id = $1 and applied_at is null order by created_at desc limit 1",
    [actor.id],
  );
  return rows[0]?.id ?? null;
}

export async function discardImportDraft(actor: Actor, id: string): Promise<void> {
  await loadDraft(actor, id);
  await pool.query("delete from gyfte_imports where id = $1 and applied_at is null", [id]);
}

/**
 * Creates the reviewed lists: Christmas of each year, owned by the importer.
 * `keep` is the set of ticked rows; `me` is the tab that is the importer
 * (their lists are marked as for them). Lists that already exist are
 * skipped, so applying twice can't duplicate anything.
 */
export async function applyImportDraft(
  actor: Actor,
  id: string,
  choices: { keep: string[]; me?: string | null; plan?: Omit<ImportPlan, "keep"> },
): Promise<{ lists: number; gifts: number }> {
  const d = await loadDraft(actor, id);
  if (d.appliedAt) throw new InputError("This import is already done.");
  // Without a plan: the "me" tab is yours, every other tab is a name you manage.
  const plan: ImportPlan = choices.plan
    ? { ...choices.plan, keep: choices.keep }
    : {
        groupId: null,
        keep: choices.keep,
        tabs: Object.fromEntries(
          [...new Set(d.data.lists.map((l) => l.person))].map((p) => [p, p === choices.me ? { who: "me" } : { who: "name" }]),
        ),
      };
  return applyPlan(actor, id, d.data, plan);
}
