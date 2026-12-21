<script lang="ts">
  // A project as an upgrade tree: work flows left to right along the lines into the project itself (the goal).
  // The same records as the list page, only drawn differently. Tiles are moved, linked, copied and deleted in place.
  import type { Id } from '../lib/types'
  import { COLORS } from '../lib/types'
  import { ui, go, notify, roadClip, roadOpen, setRoadOpen } from '../lib/ui.svelte'
  import { addNeed, addProject, addTask, canPlaceIn, completeTask, data, dropTile, placeIn, projectPath, removeNeed, setProjectDone, setView, uncompleteTask } from '../lib/store.svelte'
  import { build, containerOf, entity, stepsOf, viewOf, wouldLoop, type Tile } from '../lib/roadmap'
  import { formatDate, today } from '../lib/dates'
  import { tick } from 'svelte'
  import Icon from '../components/Icon.svelte'

  let { id }: { id: string } = $props()
  const d = $derived(data())
  const project = $derived(d.projectById.get(id))
  const key = $derived('r:' + id)
  const showDone = $derived(ui.showDone[key] !== false)       // finished work stays on the map unless it is switched off
  const trail = $derived(project ? projectPath(id, d) : [])
  const map = $derived(build(d, id, showDone, (x, depth) => roadOpen[x] ?? depth <= 1))
  const byKey = $derived(new Map(map.tiles.map(t => [t.key, t])))

  // sizes follow the room there is: tiles narrow (and grow a line taller) before the tree has to scroll sideways
  let roomW = $state(900)
  const g = $derived.by(() => {
    const far = Math.max(0, map.cols - 1), goalW = roomW < 760 ? 168 : 196
    const px = Math.max(150, Math.min(214, far ? Math.floor((roomW - 72 - goalW) / far) : 214)), w = px - 30
    return { px, w, h: 64, py: 96, goalW, goalH: 80, ox: 30, oy: 44 }
  })
  const box = (t: Tile) => {
    const w = t.goal ? g.goalW : g.w, h = t.goal ? g.goalH : g.h
    return { x: g.ox + t.col * g.px, y: g.oy + t.row * g.py + (g.goalH - h) / 2, w, h }
  }
  const bandBox = (b: { row: number; from: number; to: number }) => ({ x: g.ox + b.from * g.px - 9, y: g.oy + b.row * g.py + (g.goalH - g.h) / 2 - 9, w: (b.to - b.from) * g.px + g.w + 18, h: g.h + 18 })
  // a title that starts with a short code ("JS-1 · Study 01") shows the code as a tag, which leaves the tile's lines for the words
  const split = (title: string) => { const m = /^([A-Z][A-Z0-9]{0,4}(?:-\d+)?)\s*[·:]\s*(.+)$/.exec(title); return m ? { code: m[1], text: m[2] } : { code: '', text: title } }
  const stageW = $derived(g.ox + Math.max(0, map.cols - 1) * g.px + g.goalW + 34)
  const stageH = $derived(g.oy + Math.max(0, map.rows - 1) * g.py + g.goalH + 30)
  const wire = (from: Tile, to: Tile) => {
    const a = box(from), b = box(to), x1 = a.x + a.w, y1 = a.y + a.h / 2, x2 = b.x, y2 = b.y + b.h / 2, mx = (x1 + x2) / 2
    return `M${x1} ${y1} C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}`
  }

  // ---- today's view: a short list of what is in front of Jordan today, picked from anywhere inside this project -------------
  // It is a mark on the record (`viewOn`, the day it was picked), so it follows him between devices. A new day starts empty;
  // what was picked before is offered back in one press, because this work runs for days and is not a daily to-do.
  let day = $state(today())
  $effect(() => { const t = setInterval(() => { const n = today(); if (n !== day) day = n }, 60_000); return () => clearInterval(t) })
  const marked = $derived(viewOf(d, id))
  const viewNow = $derived(marked.filter(m => m[1] === day).map(m => m[0]))
  const viewOld = $derived(marked.filter(m => m[1] !== day))
  const oldDay = $derived(viewOld.length ? viewOld.map(m => m[1]).sort().at(-1)! : '')
  const inView = $derived(new Set(viewNow))
  // a folded tile shows a dot when something picked for today is inside it
  const holdsView = $derived.by(() => {
    const out = new Set<Id>()
    for (const v of viewNow) for (let c = containerOf(d, v), n = 0; c && c !== id && n < 20; c = containerOf(d, c), n++) out.add(c)
    return out
  })
  const chip = (v: Id) => {
    const e = entity(d, v)!, home = containerOf(d, v), he = home && home !== id ? entity(d, home) : undefined
    const full = e.type === 'project' ? e.name : e.content
    return { id: v, done: !!e.completedAt, kind: e.type === 'project' ? 'project' as const : 'task' as const, ...split(full), full, where: he ? split(he.type === 'project' ? he.name : he.content) : null }
  }
  const chips = $derived(viewNow.map(chip))
  function tickChip(c: { id: Id; done: boolean; kind: 'project' | 'task' }) {
    if (c.kind === 'project') setProjectDone(c.id, !c.done)
    else if (c.done) uncompleteTask(c.id)
    else completeTask(c.id)
  }
  /** Shows where a picked item sits: opens whatever it is folded inside, picks its tile and brings it on screen. */
  async function reveal(v: Id) {
    for (let c = containerOf(d, v), n = 0; c && c !== id && n < 20; c = containerOf(d, c), n++) if (!byKey.get(c)?.open) setRoadOpen(c, true)
    sel = v; namer = null
    await tick()
    setTimeout(() => stageEl?.querySelector(`[data-key="${CSS.escape(v)}"]`)?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }), 240)
  }

  let sel = $state<string | null>(null)
  const picked = $derived(sel ? byKey.get(sel) : undefined)
  const hasSteps = (t: Tile) => stepsOf(d, t.id).length > 0
  const clip = $derived(roadClip.id && (d.byId.has(roadClip.id) || d.projectById.has(roadClip.id)) ? roadClip.id : null)
  const clipName = $derived(clip ? d.byId.get(clip)?.content ?? d.projectById.get(clip)?.name ?? '' : '')

  function toggle(t: Tile) {
    if (t.kind === 'project') setProjectDone(t.id, !t.done)
    else if (t.done) uncompleteTask(t.id)
    else completeTask(t.id)
  }
  function open(t: Tile) {
    if (t.kind === 'task') ui.detail = t.id
    else go(t.goal ? '#/project/' + t.id : '#/roadmap/' + t.id)
  }
  function copy(t: Tile) { roadClip.id = t.id; notify('Copied. Pick a tile, then Paste.') }
  /** Paste links the copied record in front of the picked tile: one record, shown in both places. */
  function paste(t: Tile) {
    const owner = t.owner ?? t.id
    if (!clip) return
    if (clip === owner || !addNeed(owner, clip)) notify('It cannot go there: it would be waiting on itself.')
  }
  function remove(t: Tile) {
    if (t.goal) return
    const what = dropTile(t.id, t.owner)
    if (what === 'blocked') { notify('Still linked from a task, so it stays. Remove those links first.'); return }
    if (what === 'moved') notify('Removed here. It moved to where it is still needed.')
    sel = null
  }

  // ---- adding: a small box by the tile; Enter adds and stays open, so several steps can be typed in a row --------------------
  type Spot = 'goal' | 'in' | 'before' | 'after'
  let namer = $state<null | { x: number; y: number; spot: Spot; target: Id; kind: 'task' | 'project' }>(null)
  let nameText = $state('')
  let nameEl: HTMLInputElement | undefined = $state()
  $effect(() => { if (namer) nameEl?.focus() })
  function ask(e: MouseEvent, t: Tile, side: 'left' | 'right') {
    e.stopPropagation()
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
    const spot: Spot = side === 'right' ? 'after' : t.goal ? 'goal' : t.kind === 'project' || hasSteps(t) || t.parent === id ? 'in' : 'before'
    namer = { x: Math.max(8, Math.min(window.innerWidth - 250, side === 'right' ? r.right + 6 : r.left - 246)), y: Math.max(8, r.top - 10), spot, target: t.id, kind: t.goal ? 'project' : 'task' }
    nameText = ''
  }
  function addNamed() {
    const n = namer, text = nameText.trim()
    if (!n || !text) return
    nameText = ''
    if (n.spot === 'goal') { if (n.kind === 'project') addProject({ name: text, parentId: id, color: project?.color }); else addTask({ content: text, projectId: id }); return }
    const isProject = d.projectById.has(n.target)
    if (n.spot === 'in') { addTask(isProject ? { content: text, projectId: n.target } : { content: text, parentId: n.target }); return }
    // beside a task: made in the same place, then slid in front of it or just behind it
    const home = containerOf(d, n.target)
    if (!home) return
    const nid = addTask(d.byId.has(home) ? { content: text, parentId: home } : { content: text, projectId: home })
    if (n.spot === 'before') placeIn(nid, home, n.target, '')
    else { const sibs = stepsOf(data(), home).filter(x => data().byId.has(x) && x !== nid), at = sibs.indexOf(n.target); placeIn(nid, home, sibs[at + 1] ?? null, ''); namer = { ...n, target: nid } }
  }
  function nameKeys(e: KeyboardEvent) {
    if (e.key === 'Enter') { e.preventDefault(); addNamed() }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); namer = null }
  }

  // ---- dragging: a plain drag moves the tile (with everything inside it); with Alt held it is linked instead ------------------
  type Zone = { key: string; side: 'into' | 'before' | 'after' }
  let drag: null | { key: string; x: number; y: number; moved: boolean; pid: number; touch: boolean } = null
  let ghost = $state<null | { x: number; y: number; text: string }>(null)
  let zone = $state<Zone | null>(null)
  let lifted = $state<string | null>(null)
  let stageEl: HTMLDivElement | undefined = $state()
  let roomEl: HTMLDivElement | undefined = $state()
  // a tree too wide for the page opens at its right end, where the goal is
  $effect(() => { void id; if (roomEl) roomEl.scrollLeft = roomEl.scrollWidth })
  let pendingDrop = $state<null | { x: number; y: number; d: Tile; t: Tile; z: Zone }>(null)
  let lastDrag = 0

  function zoneAt(x: number, y: number, dt: Tile, link: boolean): Zone | null {
    const el = (document.elementFromPoint(x, y) as HTMLElement | null)?.closest<HTMLElement>('[data-key]')
    const t = el ? byKey.get(el.dataset.key!) : undefined
    if (!el || !t || t.key === dt.key || t.id === dt.id || t.owner) return null
    if (link || dt.owner) return wouldLoop(d, t.id, dt.id) ? null : { key: t.key, side: 'into' }
    if (t.goal || t.kind === 'project') return canPlaceIn(dt.id, t.id) ? { key: t.key, side: 'into' } : null
    const r = el.getBoundingClientRect(), f = (x - r.left) / r.width, home = t.parent
    const side = dt.kind === 'project' ? 'into' : f < 0.3 ? 'before' : f > 0.7 ? 'after' : 'into'
    if (side === 'into') return canPlaceIn(dt.id, t.id) ? { key: t.key, side } : null
    return home && canPlaceIn(dt.id, home) ? { key: t.key, side } : null
  }
  function down(e: PointerEvent) {
    const target = e.target as HTMLElement
    if (e.button !== 0 || target.closest('.ring, .bar, .plus, .fold')) return
    const el = target.closest<HTMLElement>('[data-key]'), t = el ? byKey.get(el.dataset.key!) : undefined
    pendingDrop = null
    if (!t || t.goal) return
    drag = { key: t.key, x: e.clientX, y: e.clientY, moved: false, pid: e.pointerId, touch: e.pointerType === 'touch' }
  }
  function move(e: PointerEvent) {
    if (!drag) return
    const dt = byKey.get(drag.key)
    if (!dt) { drag = null; return }
    if (!drag.moved) {
      if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) < 7) return
      drag.moved = true; lifted = drag.key; namer = null
      try { stageEl?.setPointerCapture(drag.pid) } catch { /* the pointer is already gone: the drag just ends early */ }
    }
    ghost = { x: e.clientX + 12, y: e.clientY + 10, text: (e.altKey && !dt.owner ? 'Link: ' : '') + dt.title }
    zone = zoneAt(e.clientX, e.clientY, dt, e.altKey)
  }
  function settle(dt: Tile, t: Tile, z: Zone, link: boolean) {
    if (link || dt.owner) {
      if (dt.owner && !link) removeNeed(dt.owner, dt.id)
      addNeed(t.id, dt.id)
    } else if (z.side === 'into') placeIn(dt.id, t.id)
    else if (t.parent) {
      const sibs = stepsOf(d, t.parent).filter(x => x !== dt.id), at = sibs.indexOf(t.id)
      placeIn(dt.id, t.parent, z.side === 'before' ? t.id : sibs[at + 1] ?? null)
    }
  }
  function up(e: PointerEvent) {
    const was = drag, z = zone
    drag = null; ghost = null; zone = null; lifted = null
    if (!was?.moved) return
    lastDrag = Date.now()
    const dt = byKey.get(was.key), t = z ? byKey.get(z.key) : undefined
    if (!dt || !t || !z) return
    // a finger has no Alt key, so it is asked; a mouse moves unless Alt is held
    if (was.touch && !dt.owner) pendingDrop = { x: Math.min(e.clientX, window.innerWidth - 250), y: Math.min(e.clientY, window.innerHeight - 150), d: dt, t, z }
    else settle(dt, t, z, e.altKey)
  }
  function cancel() { drag = null; ghost = null; zone = null; lifted = null }
  function tap(e: MouseEvent) {
    if (Date.now() - lastDrag < 350) return
    const target = e.target as HTMLElement
    if (target.closest('.ring, .bar, .plus, .fold')) return
    const el = target.closest<HTMLElement>('[data-key]')
    sel = el ? (sel === el.dataset.key ? sel : el.dataset.key!) : null
    namer = null; pendingDrop = null
  }
  function twice(e: MouseEvent) {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-key]'), t = el ? byKey.get(el.dataset.key!) : undefined
    if (t && !(e.target as HTMLElement).closest('.ring, .bar, .plus, .fold')) open(t)
  }
  function keys(e: KeyboardEvent) {
    const el = e.target as HTMLElement
    if (el.closest('input, textarea, select, [contenteditable]') || ui.quickAdd || ui.detail || ui.dateFor || ui.edit || ui.menu || ui.command) return
    if (e.key === 'Escape') { sel = null; pendingDrop = null; return }
    const t = picked
    if (!t) return
    const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase()
    if (mod && k === 'c' && !String(getSelection() ?? '')) { e.preventDefault(); copy(t) }
    else if (mod && k === 'v') { e.preventDefault(); paste(t) }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && !mod) { e.preventDefault(); remove(t) }
    else if (e.key === 'Enter' && el.closest('[data-key]')) { e.preventDefault(); open(t) }
  }
  function menu() {
    ui.menu = { title: project?.name ?? 'Roadmap', items: [
      { label: 'Show as a list', icon: 'section', run: () => go('#/project/' + id) },
      { label: showDone ? 'Hide finished tiles' : 'Show finished tiles', icon: 'eye', run: () => (ui.showDone[key] = !showDone) },
      { label: 'Add sub-project', icon: 'folder', run: () => (ui.edit = { kind: 'project', parentId: id }) },
      { label: 'Edit project', icon: 'edit', run: () => (ui.edit = { kind: 'project', id }) },
    ] }
  }
  const say = (t: Tile) => `${t.title}. ${t.goal ? 'Goal. ' : ''}${t.state === 'done' ? 'Done' : t.state === 'ready' ? 'Available now' : 'Locked: earlier steps come first'}${t.owner ? '. Linked from elsewhere' : ''}`
</script>

<svelte:window onkeydown={keys} />

<div class="page road">
  <header>
    {#if project}<span class="dot" style:background={COLORS[project.color]}></span>{/if}
    <h1>{project?.name ?? 'Roadmap'}</h1>
    {#if project}
      <a class="btn" href="#/project/{id}">List</a>
      <button class="icon-btn" onclick={menu} aria-label="Roadmap menu"><Icon name="more" /></button>
    {/if}
  </header>
  {#if trail.length}
    <nav class="trail" aria-label="Inside">
      {#each trail as p, i (p.id)}{#if i}<span class="sep">›</span>{/if}<a href="#/roadmap/{p.id}">{p.name}</a>{/each}
    </nav>
  {/if}

  {#if !project}
    <div class="empty"><b>This project is gone</b>It was deleted. <a href="#/inbox">Go to the Inbox</a></div>
  {:else}
    <section class="view" aria-label="Today's view">
      <div class="vhead">
        <h2>Today's view</h2>
        {#if chips.length}<span class="n">{chips.filter(c => c.done).length}/{chips.length}</span>{/if}
        <span class="grow"></span>
        {#if viewOld.length}
          <button class="mini" onclick={() => setView(viewOld.map(m => m[0]), day)} title="Put them back in today's view">Carry over {viewOld.length} from {formatDate(oldDay, day).replace('Yesterday', 'yesterday')}</button>
          <button class="mini dim" onclick={() => setView(viewOld.map(m => m[0]), null)} title="Leave them out. Nothing is deleted">Dismiss</button>
        {/if}
        {#if chips.length}<button class="mini dim" onclick={() => setView(viewNow, null)} title="Empty today's view. Nothing is deleted">Clear</button>{/if}
      </div>
      {#if chips.length}
        <ul class="chips">
          {#each chips as c (c.id)}
            <li class:done={c.done} class:on={sel === c.id}>
              <button class="ring" role="checkbox" aria-checked={c.done} aria-label="Mark {c.full} {c.done ? 'not done' : 'done'}" onclick={() => tickChip(c)}>{#if c.done}<Icon name="check" size={12} />{/if}</button>
              <button class="name" onclick={() => reveal(c.id)} title="{c.full}. Show it on the map">
                <span class="t">{c.text}</span>
                {#if c.code || c.where}<span class="w">{c.code}{c.code && c.where ? ' · ' : ''}{c.where ? c.where.code || c.where.text : ''}</span>{/if}
              </button>
              <button class="x" aria-label="Take {c.full} out of today's view" title="Take out of today's view" onclick={() => setView([c.id], null)}>×</button>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="vempty">Nothing picked for today. Pick a tile on the map and press <b>+ Today</b>.</p>
      {/if}
    </section>
    <div class="room" bind:this={roomEl} bind:clientWidth={roomW}>
      <!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
      <div class="stage" bind:this={stageEl} style:width="{stageW}px" style:height="{stageH}px"
        onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={cancel} onclick={tap} ondblclick={twice}>
        <svg width={stageW} height={stageH} aria-hidden="true">
          {#each map.edges as e (e.from)}
            {@const a = byKey.get(e.from)}{@const b = byKey.get(e.to)}
            {#if a && b}<path d={wire(a, b)} class:on={e.done} class:lock={e.locked} class:tog={b.goal && !e.done} />{/if}
          {/each}
        </svg>
        {#each map.bands as band (band.key)}
          {@const r = bandBox(band)}
          <div class="band" style:left="{r.x}px" style:top="{r.y}px" style:width="{r.w}px" style:height="{r.h}px"></div>
        {/each}
        {#each map.tiles as t (t.key)}
          {@const b = box(t)}{@const name = split(t.title)}
          <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
          <div class="tile {t.state}" class:goal={t.goal} class:proj={t.kind === 'project'} class:link={!!t.owner} class:inview={inView.has(t.id)} class:sel={sel === t.key} class:lift={lifted === t.key}
            class:into={zone?.key === t.key && zone.side === 'into'} class:before={zone?.key === t.key && zone.side === 'before'} class:after={zone?.key === t.key && zone.side === 'after'}
            data-key={t.key} role="group" tabindex="0" aria-label={say(t)}
            style:left="{b.x}px" style:top="{b.y}px" style:width="{b.w}px" style:height="{b.h}px" style:--pc={t.color ? COLORS[t.color] : 'var(--dim)'}>
            <span class="tags">
              {#if t.goal}<span class="tag goal-tag">GOAL</span>{/if}
              {#if name.code}<span class="tag code">{name.code}</span>{/if}
              {#if inView.has(t.id)}<span class="tag day">TODAY</span>{:else if !t.open && holdsView.has(t.id)}<span class="tag day" title="Something inside is in today's view">●</span>{/if}
              {#if t.places > 1}<span class="tag" title="One record shown on {t.places} tiles. Change any of them and all change.">LINKED ×{t.places}</span>{/if}
            </span>
            <button class="ring" role="checkbox" aria-checked={t.done} aria-label="Mark {t.title} {t.done ? 'not done' : 'done'}" onclick={e => { e.stopPropagation(); toggle(t) }}>{#if t.done}<Icon name="check" size={13} />{/if}</button>
            <span class="tt" title={t.title}>{name.text}</span>
            {#if t.goal && t.total}<span class="count">{t.doneN}/{t.total}</span>
            {:else if t.foldable}<button class="count fold" aria-expanded={t.open} title={t.open ? 'Fold its steps away' : 'Show its steps in the row'} onclick={e => { e.stopPropagation(); setRoadOpen(t.id, !t.open) }}><span class="chev" class:open={t.open}>›</span>{t.doneN}/{t.total}</button>{/if}
            {#if sel === t.key && !lifted}
              <div class="bar" class:right={t.goal}>
                <button onclick={() => open(t)} title={t.kind === 'task' ? 'Open the task' : t.goal ? 'Show as a list' : 'Open its own roadmap'}>Open</button>
                <button onclick={() => copy(t)} title="Copy this tile (Ctrl+C)">Copy</button>
                <button onclick={() => paste(t)} disabled={!clip || clip === (t.owner ?? t.id)} title={clip ? `Link “${clipName}” in front of this: one record, shown in both places (Ctrl+V)` : 'Copy a tile first'}>Paste</button>
                {#if !t.goal}<button class="dayb" onclick={() => setView([t.id], inView.has(t.id) ? null : day)} title={inView.has(t.id) ? "Take out of today's view" : "Keep in today's view. Not a due date"}>{inView.has(t.id) ? '− Today' : '+ Today'}</button>{/if}
                {#if !t.goal}<button class="del" onclick={() => remove(t)} title={t.owner ? 'Remove this link. The task itself stays where it lives' : t.places > 1 ? 'Remove this tile. The task moves to where it is still linked' : 'Delete it for good: this is its last tile'}>Delete</button>{/if}
              </div>
              {#if !t.owner}
                <button class="plus l" aria-label={t.goal ? 'Add a branch into the goal' : 'Add a step before this'} title={t.goal ? 'Add a branch into the goal' : 'Add a step before this'} onclick={e => ask(e, t, 'left')}>+</button>
                {#if !t.goal && t.kind === 'task' && t.parent !== id}<button class="plus r" aria-label="Add a step after this" title="Add a step after this" onclick={e => ask(e, t, 'right')}>+</button>{/if}
              {/if}
            {/if}
          </div>
        {/each}
      </div>
    </div>
    {#if map.tiles.length === 1}<p class="lead">Nothing leads here yet. Pick the goal and press + to add the first branch.</p>{/if}
  {/if}
</div>

{#if ghost}<div class="ghost" style:left="{ghost.x}px" style:top="{ghost.y}px">{ghost.text}</div>{/if}
{#if namer}
  <div class="namer" style:left="{namer.x}px" style:top="{namer.y}px">
    <div class="rowline">
      <input bind:this={nameEl} bind:value={nameText} onkeydown={nameKeys} onblur={() => setTimeout(() => { if (document.activeElement?.closest('.namer') == null) namer = null }, 120)}
        maxlength="80" placeholder="2 to 4 words" aria-label="Name of the new {namer.kind === 'project' ? 'sub-project' : 'task'}" />
      {#if namer.spot === 'goal'}
        <select bind:value={namer.kind} aria-label="What to add"><option value="project">Sub-project</option><option value="task">Task</option></select>
      {/if}
    </div>
    <small>Enter adds, then type the next. Esc closes.</small>
  </div>
{/if}
{#if pendingDrop}
  {@const p = pendingDrop}
  <div class="ask" style:left="{p.x}px" style:top="{p.y}px" role="menu">
    <button role="menuitem" onclick={() => { pendingDrop = null; settle(p.d, p.t, p.z, false) }}>Move here</button>
    <button role="menuitem" onclick={() => { pendingDrop = null; settle(p.d, p.t, p.z, true) }}>Link here<small>One record in both places</small></button>
    <button role="menuitem" onclick={() => (pendingDrop = null)}>Cancel</button>
  </div>
{/if}

<style>
  .road { max-width: none; --day: #b79cf2; }  /* today's view has its own colour: yellow already means available, blue means picked */
  header .dot { width: .85rem; height: .85rem; margin-right: .2rem; }
  header .btn { min-height: 2.1rem; padding: 0 .8rem; text-decoration: none; color: var(--text); font-size: .9rem; }
  .trail { display: flex; flex-wrap: wrap; align-items: center; gap: .3rem; font-size: .85rem; margin: -.2rem 0 .4rem; }
  .trail a { color: var(--dim); text-decoration: none; }
  .trail a:hover { color: var(--accent); }
  .trail .sep { color: var(--dim); opacity: .6; }
  .lead { color: var(--dim); font-size: .85rem; margin: .1rem 0 .6rem; }
  .view { border: 1px solid var(--line); border-radius: 14px; background: var(--panel); padding: .55rem .7rem .65rem; margin-bottom: .6rem; }
  .vhead { display: flex; align-items: center; gap: .5rem; min-height: 1.7rem; }
  .vhead h2 { font-size: .78rem; letter-spacing: .06em; text-transform: uppercase; color: var(--day); margin: 0; font-weight: 700; }
  .vhead .n { font-size: .75rem; color: var(--dim); }
  .vhead .grow { flex: 1; }
  .mini { font-size: .78rem; padding: .2rem .6rem; border-radius: 99px; border: 1px solid var(--day); color: var(--day); white-space: nowrap; }
  .mini.dim { border-color: var(--line); color: var(--dim); }
  .mini:hover { background: var(--raise); color: var(--text); }
  .vempty { color: var(--dim); font-size: .85rem; margin: .25rem 0 0; }
  .chips { list-style: none; margin: .45rem 0 0; padding: 0; display: flex; flex-wrap: wrap; gap: .45rem; }
  .chips li { display: flex; align-items: center; gap: .45rem; max-width: 19rem; background: var(--bg); border: 1.5px solid var(--day); border-radius: 11px; padding: .3rem .35rem .3rem .5rem; }
  .chips li.on { outline: 2px solid var(--p3); outline-offset: 1px; }
  .chips li.done { border-color: var(--ok); }
  .chips li.done .t { color: var(--dim); text-decoration: line-through; }
  .chips .ring { border-color: var(--day); }
  .chips .name { display: flex; flex-direction: column; align-items: flex-start; min-width: 0; text-align: left; }
  .chips .t { font-size: .84rem; font-weight: 550; line-height: 1.25; max-width: 14rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .chips .w { font-size: .68rem; color: var(--dim); max-width: 14rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .chips .x { width: 1.5rem; height: 1.5rem; border-radius: 50%; color: var(--dim); font-size: 1.05rem; line-height: 1; flex: none; }
  .chips .x:hover { background: var(--raise); color: var(--text); }
  .tile.inview { box-shadow: 0 0 0 3px color-mix(in srgb, var(--day) 45%, transparent); border-color: var(--day); border-style: solid; }
  .stage .tile.inview .tt, .stage .tile.inview .ring { opacity: 1; }
  .tag.day { border-color: var(--day); color: var(--bg); background: var(--day); }
  .bar .dayb { color: var(--day); }
  .room { overflow: auto; border: 1px solid var(--line); border-radius: 14px; background-color: var(--panel);
    background-image: radial-gradient(var(--line) 1.1px, transparent 1.1px); background-size: 22px 22px; min-height: 14rem; }
  .stage { position: relative; -webkit-user-select: none; user-select: none; }
  svg { position: absolute; left: 0; top: 0; pointer-events: none; }
  path { fill: none; stroke: color-mix(in srgb, var(--dim) 75%, var(--line)); stroke-width: 2.5; }
  path.lock { stroke: color-mix(in srgb, var(--dim) 45%, var(--line)); stroke-dasharray: 3 6; }
  path.tog { stroke-dasharray: none; }
  .band { position: absolute; border-radius: 16px; background: color-mix(in srgb, var(--text) 5%, transparent); border: 1px dashed var(--line); pointer-events: none; transition: left .22s ease, top .22s ease, width .22s ease; }
  path.on { stroke: var(--ok); }

  .tile { position: absolute; display: flex; align-items: center; gap: .45rem; padding: 0 .5rem; background: var(--bg); border: 1.5px solid var(--line); border-radius: 11px;
    cursor: grab; touch-action: none; transition: left .22s ease, top .22s ease, opacity .15s; }
  @media (prefers-reduced-motion: reduce) { .tile { transition: none; } }
  .tile.proj { border-width: 2px; border-color: color-mix(in srgb, var(--pc) 55%, var(--line)); }
  .tile.goal { border: 2px solid var(--text); border-left: 7px solid var(--pc); background: var(--raise); cursor: default; }
  .tile.link { border-style: double; border-width: 3px; }
  .tile.locked { border-style: dashed; }
  .tile.locked .tt, .tile.locked .ring { opacity: .55; }
  .tile.link.locked { border-style: double; }
  .tile.goal.locked { opacity: 1; border-style: solid; }
  .tile.ready { border-color: var(--accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 22%, transparent); }
  .tile.done { border-color: var(--ok); background: color-mix(in srgb, var(--ok) 13%, var(--bg)); }
  .tile.done .tt { color: var(--dim); }
  .tile.sel { opacity: 1; z-index: 4; outline: 2px solid var(--p3); outline-offset: 2px; }
  .tile.lift { opacity: .3; }
  .tile.into { outline: 3px solid var(--accent); outline-offset: 3px; opacity: 1; }
  .tile.before::before, .tile.after::after { content: ''; position: absolute; top: 1px; bottom: 1px; width: 5px; border-radius: 3px; background: var(--accent); }
  .tile.before::before { left: -12px; }
  .tile.after::after { right: -12px; }
  .tt { flex: 1; min-width: 0; overflow-wrap: break-word; hyphens: auto; font-size: .8rem; line-height: 1.25; font-weight: 500; display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
  .proj .tt { font-weight: 650; }
  .goal .tt { font-size: .95rem; font-weight: 700; -webkit-line-clamp: 3; line-clamp: 3; }
  .ring { width: 1.35rem; height: 1.35rem; border-radius: 50%; border: 2px solid var(--dim); flex: none; display: grid; place-items: center; color: var(--bg); position: relative; }
  .ring::after { content: ''; position: absolute; inset: -.45rem; }
  .ready .ring { border-color: var(--accent); }
  .done .ring { border-color: var(--ok); background: var(--ok); }
  .tags { position: absolute; left: .5rem; top: -.6rem; display: flex; gap: .25rem; }
  .tag.code { border-color: var(--line); color: var(--dim); }
  .tag { background: var(--panel); border: 1px solid var(--p3); color: var(--p3); border-radius: 4px; padding: 0 .3rem; font-size: .6rem; line-height: 1rem; letter-spacing: .05em; font-weight: 600; }
  .goal-tag { background: var(--text); border-color: var(--text); color: var(--bg); }
  .count { position: absolute; right: .45rem; bottom: -.6rem; background: var(--panel); border: 1px solid var(--line); border-radius: 99px; padding: 0 .4rem; font-size: .65rem; line-height: 1rem; color: var(--dim); }
  button.count { display: flex; align-items: center; gap: .2rem; cursor: pointer; bottom: -.8rem; line-height: 1.15rem; }
  button.count::after { content: ''; position: absolute; inset: -.4rem; }
  button.count:hover { color: var(--text); border-color: var(--dim); }
  .chev { display: inline-block; font-weight: 700; transition: transform .15s; }
  .chev.open { transform: rotate(90deg); }

  .bar { position: absolute; top: -2.5rem; left: -2px; display: flex; gap: 2px; z-index: 5; background: var(--raise); border: 1px solid var(--line); border-radius: 9px; padding: 3px;
    box-shadow: 0 6px 18px rgba(0, 0, 0, .35); cursor: default; }
  .bar.right { left: auto; right: -2px; }
  .bar button { border-radius: 6px; padding: .2rem .55rem; font-size: .8rem; font-weight: 500; white-space: nowrap; min-height: 1.7rem; }
  .bar button:hover:not(:disabled) { background: var(--bg); }
  .bar button:disabled { opacity: .4; cursor: default; }
  .bar .del { color: var(--warn); }
  .plus { position: absolute; top: 50%; margin-top: -.7rem; width: 1.4rem; height: 1.4rem; border-radius: 50%; border: 1.5px solid var(--p3); background: var(--panel); color: var(--p3);
    font-weight: 700; line-height: 1; display: grid; place-items: center; z-index: 5; }
  .plus.l { left: -1.6rem; }
  .plus.r { right: -1.6rem; }
  .plus:hover { background: var(--p3); color: var(--bg); }

  .ghost { position: fixed; z-index: 60; pointer-events: none; background: var(--raise); border: 1.5px solid var(--accent); border-radius: 8px; padding: .2rem .6rem; font-size: .82rem; font-weight: 500;
    max-width: 16rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; box-shadow: 0 6px 18px rgba(0, 0, 0, .35); }
  .namer { position: fixed; z-index: 60; width: 15rem; background: var(--raise); border: 1.5px solid var(--p3); border-radius: 11px; padding: .45rem; box-shadow: 0 8px 26px rgba(0, 0, 0, .4); }
  .namer input { padding: .35rem .55rem; border-radius: 8px; font-size: 16px; }
  .namer select { width: auto; padding: .35rem .4rem; border-radius: 8px; font-size: .8rem; }
  .namer small { display: block; color: var(--dim); font-size: .72rem; margin-top: .3rem; }
  .ask { position: fixed; z-index: 60; width: 15rem; display: flex; flex-direction: column; gap: 2px; background: var(--raise); border: 1px solid var(--line); border-radius: 11px; padding: .35rem;
    box-shadow: 0 8px 26px rgba(0, 0, 0, .4); }
  .ask button { text-align: left; padding: .5rem .6rem; border-radius: 8px; }
  .ask button:hover { background: var(--bg); }
  .ask small { display: block; color: var(--dim); font-size: .75rem; }
</style>
