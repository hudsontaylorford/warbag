/**
 * The one layout every warbag email uses (docs/DESIGN.md, "Email").
 *
 * Table-based with inline styles, 600px at most, so it holds up in Gmail,
 * Apple Mail and Outlook. Warm paper, navy ink, the serif for the heading
 * (Georgia when the display serif can't load, which is most mail apps), and
 * the place's letter as text: W for warbag in ink, every app's letter in
 * ember with its name, as on the link-preview cards. No images, so nothing
 * breaks when a mail app blocks them. Apple Mail and others that honour
 * dark mode get navy with paper text, like the launcher's field.
 *
 * Every email also has a plain-text part, written by each template.
 */

/** The place an email is from: its letter on top, and the sender name inboxes show (Hudson, 2026-12-08: "the app, from Hudson"). */
export type Mark = { letter: string; name: string; tone: "ink" | "ember"; sender: string };

export const WARBAG: Mark = { letter: "W", name: "warbag", tone: "ink", sender: "warbag" };
export const GYFTE: Mark = { letter: "G", name: "Gyfte", tone: "ember", sender: "Gyfte from Hudson" };
export const MOSEY: Mark = { letter: "M", name: "Mosey", tone: "ember", sender: "Mosey from Hudson" };
export const JOT: Mark = { letter: "J", name: "Jot", tone: "ember", sender: "Jot" };

/**
 * Padding after the preview line: invisible characters that fill the inbox
 * preview, so mail apps don't pull the body (the letter, the heading, a code)
 * in after it.
 */
const PREVIEW_SPACER = "&#8199;&#65279;&#847; ".repeat(90);

/** A paragraph, the big code, or the bulletproof button. Paragraph text is escaped; newlines are kept. */
export type Block =
  | { kind: "text"; text: string; strong?: boolean }
  | { kind: "code"; code: string }
  | { kind: "button"; label: string; url: string }
  | { kind: "quote"; text: string };

export type EmailContent = {
  mark: Mark;
  /** The line most inboxes show after the subject. Never repeats the subject (or a code in it). */
  preview: string;
  heading: string;
  blocks: Block[];
  /** Small soft lines at the bottom (why they got it, what to do if not them). */
  footnotes?: string[];
};

// Tokens from src/app/globals.css, written out because email can't read CSS variables.
const C = {
  page: "#f6f0e4",
  field: "#fffcf5",
  line: "#d9cfbc",
  ink: "#14293a",
  soft: "#5b6270",
  accent: "#00508f",
  ember: "#b4461a",
  cream: "#ffcd82",
  mist: "#c9d3dc",
};
const SERIF = "'Instrument Serif', Georgia, 'Times New Roman', serif";
const SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Courier New', monospace";

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

const lines = (s: string) => escapeHtml(s).replace(/\r?\n/g, "<br>");

function block(b: Block): string {
  switch (b.kind) {
    case "text":
      return `<tr><td class="wb-ink" style="padding:0 0 16px 0;font-family:${SANS};font-size:17px;line-height:1.5;color:${C.ink};${b.strong ? "font-weight:600;" : ""}">${lines(b.text)}</td></tr>`;
    case "quote":
      return `<tr><td style="padding:0 0 20px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="wb-card wb-ink" style="padding:16px 18px;background-color:${C.field};border:1px solid ${C.line};border-radius:6px;font-family:${SANS};font-size:17px;line-height:1.5;color:${C.ink};">${lines(b.text)}</td></tr></table></td></tr>`;
    case "code":
      // One text run, so a long press or double-click selects the whole code.
      return `<tr><td style="padding:4px 0 20px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="wb-card wb-ink" align="center" style="padding:18px 12px;background-color:${C.field};border:1px solid ${C.line};border-radius:6px;font-family:${MONO};font-size:40px;line-height:1.2;font-weight:700;letter-spacing:0.18em;color:${C.ink};font-variant-numeric:tabular-nums;-webkit-user-select:all;user-select:all;">${escapeHtml(b.code)}</td></tr></table></td></tr>`;
    case "button":
      // Bulletproof: the cell carries the fill, so Outlook shows it without images or VML.
      return `<tr><td style="padding:4px 0 20px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="wb-button" align="center" bgcolor="${C.ink}" height="48" style="height:48px;background-color:${C.ink};border-radius:6px;mso-padding-alt:0 24px;"><a class="wb-button-text" href="${escapeHtml(b.url)}" target="_blank" style="display:block;padding:0 24px;line-height:48px;font-family:${SANS};font-size:17px;font-weight:600;color:${C.page};text-decoration:none;border-radius:6px;">${escapeHtml(b.label)}</a></td></tr></table></td></tr>`;
  }
}

/** The whole email as HTML. Everything that came from people (names, notes) is escaped here. */
export function renderEmail(c: EmailContent): string {
  const markColor = c.mark.tone === "ember" ? C.ember : C.ink;
  const footnotes = (c.footnotes ?? [])
    .map((f) => `<tr><td class="wb-soft" style="padding:0 0 8px 0;font-family:${SANS};font-size:14px;line-height:1.5;color:${C.soft};">${linkify(f)}</td></tr>`)
    .join("");
  return `<!doctype html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
<title>${escapeHtml(c.heading)}</title>
<style>
  body { margin: 0; padding: 0; }
  a { color: ${C.accent}; }
  @media (prefers-color-scheme: dark) {
    .wb-page { background-color: ${C.ink} !important; }
    .wb-ink { color: ${C.page} !important; }
    .wb-soft { color: ${C.mist} !important; }
    .wb-w { color: ${C.cream} !important; }
    .wb-card { background-color: #1d3549 !important; border-color: #3a5163 !important; }
    .wb-rule { border-color: #3a5163 !important; }
    .wb-button { background-color: ${C.page} !important; }
    .wb-button-text { color: ${C.ink} !important; }
    .wb-link { color: ${C.cream} !important; }
  }
</style>
</head>
<body class="wb-page" style="margin:0;padding:0;background-color:${C.page};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;mso-hide:all;">${escapeHtml(c.preview)}${PREVIEW_SPACER}</div>
<table role="presentation" class="wb-page" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.page}" style="background-color:${C.page};">
<tr><td align="center" style="padding:32px 20px 40px 20px;">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;">
<tr><td style="padding:0 0 28px 0;font-family:${SERIF};font-size:20px;line-height:1;color:${C.ink};">
<span class="${c.mark.tone === "ink" ? "wb-w" : ""}" aria-hidden="true" data-mark="${escapeHtml(c.mark.name)}" style="font-family:${SERIF};font-size:44px;line-height:1;color:${markColor};">${escapeHtml(c.mark.letter)}</span>${
    c.mark.tone === "ember"
      ? `<span class="wb-ink" style="font-family:${SANS};font-size:16px;font-weight:600;color:${C.ink};padding-left:10px;">${escapeHtml(c.mark.name)}</span>`
      : ""
  }
</td></tr>
<tr><td class="wb-ink" style="padding:0 0 20px 0;font-family:${SERIF};font-size:34px;line-height:1.1;font-weight:400;color:${C.ink};">${escapeHtml(c.heading)}</td></tr>
${c.blocks.map(block).join("\n")}
${footnotes ? `<tr><td class="wb-rule" style="padding:8px 0 0 0;border-top:1px solid ${C.line};font-size:0;line-height:0;">&nbsp;</td></tr>\n${footnotes}` : ""}
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>`;
}

/** Footnotes may hold a bare web address; it becomes a real link that looks like one. */
function linkify(text: string): string {
  return escapeHtml(text).replace(
    /https?:\/\/[^\s<]+[^\s<.,)]/g,
    (u) => `<a class="wb-link" href="${u}" target="_blank" style="color:${C.accent};text-decoration:underline;word-break:break-all;">${u}</a>`,
  );
}
