// Drag to reorder, for any list whose direct children carry `data-sort-id`. A mouse drags once it has moved a few
// pixels; a finger drags after a short press-and-hold, so an ordinary swipe still scrolls the page. Nothing in the DOM
// is moved while dragging: rows only slide out of the way with transforms, and the list is redrawn in its new order
// once the store has the change. Children marked `data-sort-lock` (completed tasks) neither move nor take a drop.

import { flushSync } from 'svelte'

export interface SortOptions { onsort: (id: string, ids: string[]) => void; disabled?: boolean }

const HOLD = 350            // ms a finger rests before the row lifts
const TOUCH_SLOP = 8        // px a finger may wander during the hold before it counts as a scroll
const MOUSE_SLOP = 5        // px a mouse must move before a press becomes a drag
const EDGE = 64             // px from the top or bottom of the scrolling area where the list scrolls by itself

/** Where the dragged row lands among the others: how many of their centres lie above its centre, never past `max`. */
export function dropIndex(centres: number[], centre: number, max: number): number {
  let n = 0
  for (const c of centres) if (c < centre) n++
  return Math.min(n, max)
}
/** How far a row that is not being dragged slides, given its place `j`, the dragged row's start `from` and its target `to`
 *  (counted among the rows without the dragged one). */
export function slide(j: number, from: number, to: number, h: number): number {
  const i = j < from ? j : j - 1
  if (j < from && i >= to) return h
  if (j > from && i < to) return -h
  return 0
}
/** The list in its new order: the others with the dragged id put in at `to`. */
export function reordered(ids: string[], from: number, to: number): string[] {
  const out = ids.filter((_, j) => j !== from)
  out.splice(to, 0, ids[from])
  return out
}

const claimed = new WeakSet<Event>()           // an inner list takes the press first; the lists around it leave it alone

function scroller(el: HTMLElement): HTMLElement {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const s = getComputedStyle(p).overflowY
    if ((s === 'auto' || s === 'scroll') && p.scrollHeight > p.clientHeight) return p
  }
  return document.scrollingElement as HTMLElement
}

export function sortable(node: HTMLElement, options: SortOptions) {
  let o = options
  type Row = { el: HTMLElement; id: string; mid: number; lock: boolean }
  let press: { el: HTMLElement; pointerId: number; x: number; y: number; touch: boolean; timer: number } | null = null
  let drag: { el: HTMLElement; rows: Row[]; from: number; to: number; start: number; h: number; y: number; box: HTMLElement; raf: number } | null = null

  const items = () => [...node.children].filter((c): c is HTMLElement => c instanceof HTMLElement && !!c.dataset.sortId)
  const top = () => node.getBoundingClientRect().top

  function down(e: PointerEvent) {
    if (o.disabled || claimed.has(e) || e.button > 0 || !e.isPrimary) return
    const t = e.target as HTMLElement
    if (t.closest('button, input, textarea, select, label, [contenteditable="true"]')) return
    const el = items().find(c => c.contains(t))
    if (!el || el.dataset.sortLock !== undefined) return
    claimed.add(e)
    const touch = e.pointerType === 'touch'
    press = { el, pointerId: e.pointerId, x: e.clientX, y: e.clientY, touch, timer: touch ? window.setTimeout(lift, HOLD) : 0 }
    addEventListener('pointermove', move, true)
    addEventListener('pointerup', up, true)
    addEventListener('pointercancel', cancel, true)
  }

  function lift() {
    if (!press || drag) return
    const el = press.el, t0 = top(), list = items()
    const rows = list.map(c => { const r = c.getBoundingClientRect(); return { el: c, id: c.dataset.sortId!, mid: r.top - t0 + r.height / 2, lock: c.dataset.sortLock !== undefined } })
    const from = list.indexOf(el)
    drag = { el, rows, from, to: from, start: press.y - t0, h: el.getBoundingClientRect().height, y: press.y, box: scroller(node), raf: 0 }
    clearTimeout(press.timer)
    getSelection()?.removeAllRanges()
    node.classList.add('sort-active'); el.classList.add('sort-lift')
    document.addEventListener('contextmenu', stop, true)
    node.addEventListener('dragstart', stop, true)
    edgeScroll()
  }

  function move(e: PointerEvent) {
    if (!press || e.pointerId !== press.pointerId) return
    if (!drag) {
      const dist = Math.hypot(e.clientX - press.x, e.clientY - press.y)
      if (press.touch) { if (dist > TOUCH_SLOP) end() }          // it was a scroll after all
      else if (dist > MOUSE_SLOP) lift()
      if (!drag) return
    }
    drag.y = e.clientY
    layout()
  }

  function layout() {
    if (!drag) return
    const { rows, from, h, el } = drag
    const dy = drag.y - top() - drag.start
    const others = rows.filter((_, j) => j !== from)
    const free = others.filter(r => !r.lock).length                    // locked rows stay below every open one
    drag.to = dropIndex(others.map(r => r.mid), rows[from].mid + dy, free)
    el.style.transform = `translateY(${dy}px)`
    rows.forEach((r, j) => { if (j !== from) r.el.style.transform = `translateY(${slide(j, from, drag!.to, h)}px)` })
  }

  function edgeScroll() {
    if (!drag) return
    const box = drag.box, r = box === document.scrollingElement ? { top: 0, bottom: innerHeight } : box.getBoundingClientRect()
    const step = drag.y < r.top + EDGE ? -Math.ceil((r.top + EDGE - drag.y) / 6) : drag.y > r.bottom - EDGE ? Math.ceil((drag.y - r.bottom + EDGE) / 6) : 0
    if (step) { box.scrollTop += step; layout() }
    drag.raf = requestAnimationFrame(edgeScroll)
  }

  function up(e: PointerEvent) {
    if (!press || e.pointerId !== press.pointerId) return
    const d = drag
    if (d) {
      const ids = d.rows.map(r => r.id), id = ids[d.from], to = d.to
      // redraw the list in its new order and drop the slides in the same moment, so nothing jumps back for a frame
      if (to !== d.from) flushSync(() => o.onsort(id, reordered(ids, d.from, to)))
      end()
      swallowClick()                                                 // the release must not also open the row
    } else end()
  }
  function cancel(e: PointerEvent) { if (press && e.pointerId === press.pointerId) end() }

  function end() {
    if (press) clearTimeout(press.timer)
    if (drag) {
      cancelAnimationFrame(drag.raf)
      for (const r of drag.rows) r.el.style.transform = ''
      drag.el.classList.remove('sort-lift'); node.classList.remove('sort-active')
      document.removeEventListener('contextmenu', stop, true)
      node.removeEventListener('dragstart', stop, true)
    }
    press = null; drag = null
    removeEventListener('pointermove', move, true)
    removeEventListener('pointerup', up, true)
    removeEventListener('pointercancel', cancel, true)
  }

  function hold(e: TouchEvent) { if (drag) e.preventDefault() }
  function stop(e: Event) { e.preventDefault() }
  function swallowClick() {
    const eat = (e: Event) => { e.preventDefault(); e.stopPropagation() }
    addEventListener('click', eat, true)
    setTimeout(() => removeEventListener('click', eat, true), 400)
  }

  node.addEventListener('pointerdown', down)
  // Registered from the start (not when a drag begins) because Safari only lets a touch stop the page scrolling
  // when a listener that may cancel it was already there; it does nothing unless a row is lifted.
  node.addEventListener('touchmove', hold, { passive: false })
  return {
    update(next: SortOptions) { o = next },
    destroy() { end(); node.removeEventListener('pointerdown', down); node.removeEventListener('touchmove', hold) },
  }
}
