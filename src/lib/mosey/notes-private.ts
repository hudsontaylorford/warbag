/**
 * Whether a stop's notes look like a booking reference ("Conf #HMX4QZ7P",
 * "confirmation 88213", "No. AB1234"). Organizers then see a quiet line that
 * notes are on the trip link unless the stop is Members only. A hint only:
 * nothing is blocked or stored.
 */
export function notesLookPrivate(notes: string): boolean {
  if (/\bconf(?:irmation)?\b/i.test(notes)) return true;
  if (/(?:#|\bno\.)\s*[a-z0-9]{5,}/i.test(notes)) return true;
  // A run of capitals and digits mixed together, like most booking codes.
  return /\b(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{6,}\b/.test(notes);
}
