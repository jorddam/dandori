// Which build of the app is running. The value is stamped in by Vite when the site is built.
declare const __BUILD__: string

export const BUILD: string = typeof __BUILD__ === 'string' ? __BUILD__ : 'dev'

/** "2026-12-13T16:45:10.123Z" -> "2026-12-13 16:45 UTC"; anything else is returned as it is. */
export function buildLabel(stamp: string = BUILD): string {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(stamp)
  return m ? `${m[1]} ${m[2]} UTC` : stamp
}
