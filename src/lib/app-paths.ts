/**
 * Where an app's pages live, by path prefix. `publicLinks`: the app already
 * names itself on public pages (its share links and their previews), so the
 * public sign-in page may name it too. The others stay unnamed there.
 */
export const APP_PATHS: { re: RegExp; name: string; letter: string; publicLinks: boolean }[] = [
  { re: /^\/(mosey|m)(\/|$|\?)/, name: "Mosey", letter: "M", publicLinks: true },
  { re: /^\/(gyfte|g|j)(\/|$|\?)/, name: "Gyfte", letter: "G", publicLinks: true },
  { re: /^\/(roomtune|rt)(\/|$|\?)/, name: "Room Tuner", letter: "R", publicLinks: true },
  { re: /^\/jot(\/|$|\?)/, name: "Jot", letter: "J", publicLinks: false },
  { re: /^\/twang(\/|$|\?)/, name: "Twang", letter: "T", publicLinks: false },
];

export function appForPath(path: string) {
  return APP_PATHS.find((a) => a.re.test(path)) ?? null;
}

/** The app to name on the public sign-in page: only one that already has public link pages. */
export function publicAppForPath(path: string) {
  const app = appForPath(path);
  return app?.publicLinks ? app : null;
}
