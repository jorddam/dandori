// The media apps on this site (the ereader, the video player, the hub's articles page) share this site's storage.
// To put something on the task list they append it to one localStorage entry, and this app empties that entry:
// when it starts, when it comes back to the front, and the moment another page on the site writes to it.
import { addFromInbox, type InboxItem } from './store.svelte'
import { notify, ui } from './ui.svelte'

const KEY = 'dandori.inbox'
export function drainInbox(): void {
  let items: InboxItem[] = []
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return
    localStorage.removeItem(KEY)
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed)) items = parsed
  } catch { return }
  const { added, skipped } = addFromInbox(items)
  if (added) notify(added === 1 ? `Added “${items[items.length - 1].title.slice(0, 40)}”` : `${added} tasks added`)
  else if (skipped) notify('Already on the list for that day')
  void ui
}
export function startInbox(): void {
  drainInbox()
  addEventListener('storage', e => { if (e.key === KEY && e.newValue) drainInbox() })
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') drainInbox() })
  addEventListener('focus', drainInbox)
}
