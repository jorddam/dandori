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

import type { Task } from './types'
import { notify, ui } from './ui.svelte'
/** Opens what a task points at. Inside the ereader the book, video or game opens in place; elsewhere a web address opens in the browser. */
export function openLink(t: Task): void {
  const l = t.link
  if (!l) return
  const inside = ui.embed === 'gyokan' && window.parent !== window
  if (l.kind === 'book') { if (inside) say('dandori:open-book', { id: l.ref?.id, sig: l.ref }); else notify('Open this book in Gyokan'); return }
  if (l.kind === 'video' && inside && typeof l.ref?.hash === 'string') { say('dandori:open-video', { hash: l.ref.hash }); return }
  // A game's address is its page in the hub's library. Inside the ereader that page is shown in the ゲーム tab, where the hub is already signed in.
  if (l.kind === 'game' && inside && l.url) { say('dandori:open-game', { url: l.url }); return }
  if (l.url && /^https?:\/\//.test(l.url)) window.open(l.url, '_blank', 'noopener')
}
