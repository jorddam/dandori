// What is on screen: the current page, which sheets are open, and the few settings kept per device.
import type { Due, Id } from './types'
import { today as todayISO, nowTime } from './dates'

export type RouteName = 'inbox' | 'today' | 'upcoming' | 'project' | 'roadmap' | 'label' | 'search' | 'browse' | 'settings'
export interface Route { name: RouteName; id?: Id }
export interface MenuItem { label: string; icon?: string; danger?: boolean; run: () => void }

function parseHash(): Route {
  const m = /^#\/([a-z]+)(?:\/(.+))?$/.exec(location.hash)
  const names: RouteName[] = ['inbox', 'today', 'upcoming', 'project', 'roadmap', 'label', 'search', 'browse', 'settings']
  if (m && names.includes(m[1] as RouteName)) return { name: m[1] as RouteName, id: m[2] ? decodeURIComponent(m[2]) : undefined }
  return { name: 'today' }
}

export const ui = $state({
  route: parseHash(),
  embed: new URLSearchParams(location.search).get('embed') || '',   // 'gyokan' when shown as the ereader's 今日 tab
  wide: false,                                    // a sidebar fits beside the list
  today: todayISO(),
  now: nowTime(),
  quickAdd: null as null | { projectId?: Id; sectionId?: Id | null; parentId?: Id | null; date?: string },
  detail: null as Id | null,
  dateFor: null as null | { ids: Id[]; initial: Due | null; onpick?: (d: Due | null) => void },
  edit: null as null | { kind: 'project' | 'label' | 'section'; id?: Id; projectId?: Id; parentId?: Id | null },
  menu: null as null | { title: string; items: MenuItem[] },
  command: false,
  showDone: {} as Record<string, boolean>,        // per page: are completed tasks listed
  notice: '',
})

// Project notes folded down to a two-line preview, kept per device. A project with no entry follows the default: long notes start folded.
function loadNotesFold(): Record<string, boolean> { try { return JSON.parse(localStorage.getItem('dandori.notesFold') || '{}') } catch { return {} } }
export const notesFold = $state<Record<string, boolean>>(loadNotesFold())
export function setNotesFold(id: Id, folded: boolean) {
  notesFold[id] = folded
  try { localStorage.setItem('dandori.notesFold', JSON.stringify(notesFold)) } catch { /* private mode: lasts for this visit */ }
}

// Which roadmap tiles are opened, kept per device. A tile with no entry follows the default: branches open, the rest folded.
function loadRoadOpen(): Record<string, boolean> { try { return JSON.parse(localStorage.getItem('dandori.roadOpen') || '{}') } catch { return {} } }
export const roadOpen = $state<Record<string, boolean>>(loadRoadOpen())
export function setRoadOpen(id: Id, open: boolean) {
  roadOpen[id] = open
  try { localStorage.setItem('dandori.roadOpen', JSON.stringify(roadOpen)) } catch { /* private mode: lasts for this visit */ }
}

/** The tile last copied on a roadmap. Kept here, not in the page, so it can be pasted into another project's roadmap. */
export const roadClip = $state({ id: null as Id | null })

export function go(hash: string): void { if (location.hash === hash) ui.route = parseHash(); else location.hash = hash }
let noticeTimer: ReturnType<typeof setTimeout> | undefined
export function notify(text: string): void { ui.notice = text; clearTimeout(noticeTimer); noticeTimer = setTimeout(() => { ui.notice = '' }, 2500) }
/** Closes whichever sheet is on top. Returns false when nothing was open. */
export function closeTop(): boolean {
  if (ui.menu) ui.menu = null
  else if (ui.dateFor) ui.dateFor = null
  else if (ui.edit) ui.edit = null
  else if (ui.command) ui.command = false
  else if (ui.quickAdd) ui.quickAdd = null
  else if (ui.detail) ui.detail = null
  else return false
  return true
}

export function startUi(): void {
  addEventListener('hashchange', () => { ui.route = parseHash(); ui.detail = null; ui.menu = null })
  const mq = matchMedia('(min-width: 900px)')
  // inside the ereader the panel keeps the phone layout: the ereader has its own navigation around it
  ui.wide = mq.matches && !ui.embed
  mq.addEventListener('change', e => { ui.wide = e.matches && !ui.embed })
  // the date rolls over at midnight and when the app comes back to the front after a night away
  const tick = () => { ui.today = todayISO(); ui.now = nowTime() }
  setInterval(tick, 30000)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') tick() })
  // iPhone and iPad draw the keyboard over the page: sheets read --kb to sit above it
  const vv = window.visualViewport
  if (vv) {
    const fit = () => document.documentElement.style.setProperty('--kb', Math.max(0, window.innerHeight - vv.height - vv.offsetTop) + 'px')
    vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); fit()
  }
}

// ---- settings kept on this device ------------------------------------------------------------------------------------
export interface Prefs { theme: 'dark' | 'light'; accent: string }
function loadPrefs(): Prefs {
  try { return { theme: 'dark', accent: 'amber', ...JSON.parse(localStorage.getItem('dandori.prefs') || '{}') } } catch { return { theme: 'dark', accent: 'amber' } }
}
export const prefs = $state<Prefs>(loadPrefs())
export function savePrefs(): void { try { localStorage.setItem('dandori.prefs', JSON.stringify(prefs)) } catch { /* private mode: the choice lasts for this visit */ } }

// ---- which project branches are folded in the side list, kept per device -----------------------------------------------
// A project with sub-projects starts folded below the top level, so a deep tree stays short until it is opened.
function loadFolds(): Record<string, boolean> { try { return JSON.parse(localStorage.getItem('dandori.folds') || '{}') } catch { return {} } }
export const folds = $state<Record<string, boolean>>(loadFolds())
export const foldRev = $state({ n: 0 })         // bumped on every fold, so lists built from folds redraw
export const isFolded = (id: Id, depth: number) => folds[id] ?? depth > 0
export function toggleFold(id: Id, depth: number): void {
  folds[id] = !isFolded(id, depth)
  foldRev.n++
  try { localStorage.setItem('dandori.folds', JSON.stringify(folds)) } catch { /* private mode: lasts for this visit */ }
}

// ---- how wide the side list is on a wide screen, kept per device ------------------------------------------------------
// Long project names get cut off at the default width, so the edge of the list can be dragged. The width is in
// pixels and is held between a floor that still fits the icons and counts and a ceiling that leaves room for tasks.
export const SIDE_DEFAULT = 280, SIDE_MIN = 200, SIDE_MAX = 640
export function clampSide(w: number, windowWidth: number): number {
  const most = Math.max(SIDE_MIN, Math.min(SIDE_MAX, Math.round(windowWidth * 0.6)))
  return Math.round(Math.min(most, Math.max(SIDE_MIN, w)))
}
function loadSide(): number {
  try { const n = Number(localStorage.getItem('dandori.side')); return n > 0 ? n : SIDE_DEFAULT } catch { return SIDE_DEFAULT }
}
export const side = $state({ width: loadSide() })
export function setSide(w: number, save = true): void {
  side.width = clampSide(w, window.innerWidth)
  if (save) try { localStorage.setItem('dandori.side', String(side.width)) } catch { /* private mode: lasts for this visit */ }
}
