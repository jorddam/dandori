// The link to the ereader when this app is shown as its 今日 tab. The ereader stays in charge of reading: it sends
// the day's page goals and reading plan, already worded, and this side only draws them and reports taps back.
export interface Reading {
  has: boolean                                                    // are there any books at all
  goals: { label: string; val: number; goal: number }[]
  known: number
  hero: null | { id: string; title: string; author: string; excerpt: string; note: string; btn: string }
  plan: { id: string; title: string; cover: string; pages: number; frac: number; done: boolean; status: string }[]
  t: Record<string, string>                                       // the ereader's own wording for labels and buttons
}
export const reading = $state<{ data: Reading | null }>({ data: null })

export function say(type: string, extra: Record<string, unknown> = {}): void {
  try { window.parent.postMessage({ type, ...extra }, location.origin) } catch { /* no parent to tell */ }
}
export function startGyokan(): void {
  if (window.parent === window) return
  addEventListener('message', e => {
    // only the page that framed this one, and only when it is on this same site
    if (e.origin !== location.origin || e.source !== window.parent) return
    if (e.data && e.data.type === 'gyokan:today') reading.data = e.data as Reading
  })
  say('dandori:ready')
}
