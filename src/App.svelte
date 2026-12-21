<script lang="ts">
  import { COLORS, INBOX } from './lib/types'
  import { boot, data, status, undo, undoState } from './lib/store.svelte'
  import { clampSide, closeTop, go, prefs, setSide, side, startUi, ui, SIDE_DEFAULT, SIDE_MAX, SIDE_MIN } from './lib/ui.svelte'
  import { todayCount } from './lib/queries'
  import { startSync } from './lib/syncer.svelte'
  import { startGyokan } from './lib/gyokan.svelte'
  import { startInbox } from './lib/inbox'
  import Icon from './components/Icon.svelte'
  import Sidebar from './components/Sidebar.svelte'
  import Toast from './components/Toast.svelte'
  import QuickAdd from './components/QuickAdd.svelte'
  import TaskDetail from './components/TaskDetail.svelte'
  import DateSheet from './components/DateSheet.svelte'
  import EditSheet from './components/EditSheet.svelte'
  import MenuSheet from './components/MenuSheet.svelte'
  import CommandMenu from './components/CommandMenu.svelte'
  import ProjectView from './views/ProjectView.svelte'
  import RoadmapView from './views/RoadmapView.svelte'
  import TodayView from './views/TodayView.svelte'
  import UpcomingView from './views/UpcomingView.svelte'
  import LabelView from './views/LabelView.svelte'
  import SearchView from './views/SearchView.svelte'
  import SettingsView from './views/SettingsView.svelte'

  startUi()
  startGyokan()
  void boot().then(() => { startSync(); startInbox() })

  const r = $derived(ui.route)
  const d = $derived(data())
  $effect(() => {
    document.documentElement.dataset.theme = prefs.theme
    document.documentElement.style.setProperty('--accent', COLORS[prefs.accent] ?? COLORS.amber)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', prefs.theme === 'light' ? '#f6f4ef' : '#14161a')
  })
  // on a wide screen the sidebar is always there, so the "browse" page has nothing to add
  $effect(() => { if (ui.wide && r.name === 'browse') go('#/today') })

  /** A new task starts where the user is looking: in the open project, or on today's date from Today. */
  function addHere() {
    ui.quickAdd = (r.name === 'project' || r.name === 'roadmap') && r.id ? { projectId: r.id } : r.name === 'today' ? { date: ui.today } : {}
  }
  let lastG = 0
  function keys(e: KeyboardEvent) {
    if (e.key === 'Escape') { if (closeTop()) e.preventDefault(); return }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); ui.command = !ui.command; return }
    const el = e.target as HTMLElement
    if (el.closest('input, textarea, select, [contenteditable]') || e.metaKey || e.ctrlKey || e.altKey) return
    if (ui.quickAdd || ui.detail || ui.dateFor || ui.edit || ui.menu || ui.command) return
    const k = e.key.toLowerCase()
    if (Date.now() - lastG < 1200 && 'itu'.includes(k)) { lastG = 0; go(k === 'i' ? '#/inbox' : k === 't' ? '#/today' : '#/upcoming'); return }
    if (k === 'q' || k === 'a') { e.preventDefault(); addHere() }
    else if (k === '/' || k === 'f') { e.preventDefault(); go('#/search') }
    else if (k === 'g') lastG = Date.now()
    else if (k === 'z' && undoState.current) undo()
  }
  const tabs = [
    { href: '#/inbox', name: 'inbox', icon: 'inbox', label: 'Inbox' },
    { href: '#/today', name: 'today', icon: 'today', label: 'Today' },
    { href: '#/upcoming', name: 'upcoming', icon: 'upcoming', label: 'Upcoming' },
    { href: '#/browse', name: 'browse', icon: 'browse', label: 'Browse' },
  ]
  // The edge of the side list drags to set its width. The pointer is captured so the drag keeps going when it
  // leaves the thin handle; the width is saved once, on release. Double-click puts the default back.
  let winW = $state(window.innerWidth)
  // a saved width from a bigger window must not crowd out the tasks in a smaller one
  const sideW = $derived(clampSide(side.width, winW))
  let dragging = $state(false)
  function grab(e: PointerEvent) {
    if (e.button !== 0) return
    e.preventDefault()
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    dragging = true
  }
  function drag(e: PointerEvent) { if (dragging) setSide(e.clientX, false) }
  function drop() { if (dragging) { dragging = false; setSide(side.width) } }
  function nudge(e: KeyboardEvent) {
    const step = e.shiftKey ? 48 : 16
    if (e.key === 'ArrowLeft') setSide(sideW - step)
    else if (e.key === 'ArrowRight') setSide(sideW + step)
    else if (e.key === 'Home') setSide(SIDE_MIN)
    else if (e.key === 'End') setSide(SIDE_MAX)
    else if (e.key === 'Enter') setSide(SIDE_DEFAULT)
    else return
    e.preventDefault(); e.stopPropagation()
  }
  const inBrowse = $derived(['browse', 'project', 'roadmap', 'label', 'search', 'settings'].includes(r.name))
</script>

<svelte:window onkeydown={keys} bind:innerWidth={winW} />

{#if status.ready}
  <div class="app" class:wide={ui.wide} class:dragging>
    {#if ui.wide}
      <aside style:width="{sideW}px"><div class="brand">段取り</div><Sidebar /></aside>
      <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
      <div class="grip" class:on={dragging} role="separator" aria-orientation="vertical" aria-label="Resize the side list" title="Drag to resize. Double-click to reset."
        aria-valuemin={SIDE_MIN} aria-valuemax={SIDE_MAX} aria-valuenow={sideW} tabindex="0"
        onpointerdown={grab} onpointermove={drag} onpointerup={drop} onpointercancel={drop} ondblclick={() => setSide(SIDE_DEFAULT)} onkeydown={nudge}></div>
    {/if}
    <main>
      {#if r.name === 'inbox'}<ProjectView id={INBOX} />
      {:else if r.name === 'today'}<TodayView />
      {:else if r.name === 'upcoming'}<UpcomingView />
      {:else if r.name === 'project' && r.id}{#key r.id}<ProjectView id={r.id} />{/key}
      {:else if r.name === 'roadmap' && r.id}{#key r.id}<RoadmapView id={r.id} />{/key}
      {:else if r.name === 'label' && r.id}{#key r.id}<LabelView id={r.id} />{/key}
      {:else if r.name === 'search'}<SearchView />
      {:else if r.name === 'settings'}<SettingsView />
      {:else if r.name === 'browse'}<div class="page"><header><h1>Browse</h1></header><Sidebar /></div>
      {:else}<TodayView />{/if}
    </main>

    {#if !ui.wide}
      <nav class="tabs" aria-label="Main">
        {#each tabs as t (t.name)}
          <a href={t.href} class:at={t.name === 'browse' ? inBrowse : r.name === t.name} aria-current={r.name === t.name ? 'page' : undefined}>
            <span class="ico"><Icon name={t.icon} size={23} />{#if t.name === 'today' && todayCount(d, ui.today)}<i>{todayCount(d, ui.today)}</i>{/if}</span>{t.label}
          </a>
        {/each}
      </nav>
    {/if}
    <button class="fab" onclick={addHere} aria-label="Add task"><Icon name="plus" size={26} /></button>
  </div>

  {#if ui.detail}<TaskDetail />{/if}
  {#if ui.quickAdd}<QuickAdd />{/if}
  {#if ui.edit}<EditSheet />{/if}
  {#if ui.dateFor}<DateSheet />{/if}
  {#if ui.menu}<MenuSheet />{/if}
  {#if ui.command}<CommandMenu />{/if}
  <Toast />
{/if}

<style>
  .app { height: 100%; display: flex; }
  main { flex: 1; min-width: 0; overflow-y: auto; -webkit-overflow-scrolling: touch; }
  aside { width: 17.5rem; flex: none; border-right: 1px solid var(--line); overflow-y: auto; background: var(--panel); }
  /* the handle straddles the list's right edge: wider than it looks so it is easy to catch, and wider still for a finger */
  .grip { flex: none; width: 10px; margin: 0 -5px; z-index: 5; cursor: col-resize; touch-action: none; position: relative; }
  .grip::after { content: ''; position: absolute; top: 0; bottom: 0; left: 4px; width: 2px; background: var(--accent); opacity: 0; transition: opacity .12s; }
  .grip:hover::after, .grip.on::after, .grip:focus-visible::after { opacity: 1; }
  .grip:focus-visible { outline: none; }
  @media (pointer: coarse) { .grip { width: 22px; margin: 0 -11px; } .grip::after { left: 10px; } }
  /* mid-drag: no text selection, and the resize cursor stays while the pointer runs ahead of the handle */
  .dragging { cursor: col-resize; -webkit-user-select: none; user-select: none; }
  .brand { font-weight: 700; font-size: 1.15rem; padding: 1.1rem 1.1rem .4rem; }
  .tabs { position: fixed; left: 0; right: 0; bottom: 0; z-index: 20; display: flex; background: color-mix(in srgb, var(--panel) 94%, transparent); border-top: 1px solid var(--line);
    padding-bottom: env(safe-area-inset-bottom); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); }
  .tabs a { flex: 1; display: flex; flex-direction: column; align-items: center; gap: .1rem; padding: .45rem 0 .35rem; color: var(--dim); text-decoration: none; font-size: .7rem; }
  .tabs a.at { color: var(--accent); }
  .ico { position: relative; }
  .ico i { position: absolute; top: -.3rem; left: 1rem; background: var(--accent); color: var(--on-accent); border-radius: 999px; font-style: normal; font-size: .65rem; font-weight: 700;
    min-width: 1.05rem; height: 1.05rem; display: grid; place-items: center; padding: 0 .25rem; }
  .fab { position: fixed; z-index: 21; right: 1.1rem; bottom: calc(env(safe-area-inset-bottom) + 4.6rem); width: 3.5rem; height: 3.5rem; border-radius: 50%;
    background: var(--accent); color: var(--on-accent); display: grid; place-items: center; box-shadow: 0 6px 18px rgba(0, 0, 0, .45); }
  .wide .fab { bottom: 1.6rem; right: 1.6rem; }
</style>
