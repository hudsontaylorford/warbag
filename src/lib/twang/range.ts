/**
 * One byte range from a Range header ("bytes=0-1023", "bytes=500-",
 * "bytes=-200") as [start, end] inclusive. Null means send the whole file
 * (no header, or one we don't read, like several ranges); "unsatisfiable"
 * means the range starts past the end.
 */
export function byteRange(header: string | null, size: number): [number, number] | null | "unsatisfiable" {
  const m = header?.match(/^bytes=(\d*)-(\d*)$/);
  if (!m || (!m[1] && !m[2]) || size === 0) return null;
  if (!m[1]) {
    const n = Number(m[2]);
    if (n === 0) return "unsatisfiable";
    return [Math.max(0, size - n), size - 1];
  }
  const start = Number(m[1]);
  if (start >= size) return "unsatisfiable";
  const end = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (end < start) return null;
  return [start, end];
}
