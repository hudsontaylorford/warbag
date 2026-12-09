/** Made-up Master Writer exports for tests: the same shape as a real one, no real songs. */

const para = (text: string, centred = false) => `{\\pard${centred ? "\\qc" : ""}\\sa0\\sb0\\sl240\\slmult1 ${text}\\par}`;

/** An RTF the way Master Writer writes it: title, "Version 1", then a paragraph per line. */
export function mwRtf(title: string, lines: string[]): string {
  return (
    "{\\rtf1\\ansi\\deff0{\\fonttbl{\\f0\\fswiss\\fcharset0 Helvetica;}{\\f1\\fnil\\fcharset2 Symbol;}}{\\colortbl;\\red0\\green0\\blue0;}" +
    para(`\\fs36\\f0 ${title}`, true) +
    para("\\fs23\\f0 Version 1", true) +
    para("") +
    lines.map((l) => para(l)).join("") +
    para("") +
    "}"
  );
}

/** A few bytes that start like an MP3 (an ID3 tag): made up, not real audio. */
export const fakeMp3 = (n = 512) => Buffer.concat([Buffer.from("ID3", "ascii"), Buffer.from([4, 0, 0, 0, 0, 0, 0]), Buffer.alloc(n)]);
