<script lang="ts">
  import type { Project, Section } from '../lib/types'
  import { COLORS, INBOX } from '../lib/types'
  import { ui, go, type MenuItem } from '../lib/ui.svelte'
  import { childProjects, data, deleteProject, deleteSection, nudgeProject, nudgeSection, openCountDeep, placeProject, projectPath, projectSummary, roots, setProjectDone, updateProject, updateSection } from '../lib/store.svelte'
  import { sortable } from '../lib/sortable'
  import { notes } from '../lib/markdown'
  import DayView from '../components/DayView.svelte'
  import { notesFold, setNotesFold } from '../lib/ui.svelte'
  import Icon from '../components/Icon.svelte'
  import TaskTree from '../components/TaskTree.svelte'

  let { id }: { id: string } = $props()
  const d = $derived(data())
  const project = $derived(id === INBOX ? undefined : d.projectById.get(id))
  const exists = $derived(id === INBOX || !!project)
  const key = $derived('p:' + id)
  const showDone = $derived(!!ui.showDone[key])
  const sections = $derived(d.sections.filter(s => s.projectId === id))
  // open tasks first, then (when asked for) the completed ones
  const list = (sectionId: string | null) => { const all = roots(id, sectionId, d); return [...all.filter(t => !t.completedAt), ...(showDone ? all.filter(t => t.completedAt) : [])] }
  const openIn = (sectionId: string | null) => roots(id, sectionId, d).filter(t => !t.completedAt).length
  const total = $derived(d.tasks.filter(t => t.projectId === id && !t.completedAt).length)
  // the layer between a project and its tasks: the sub-projects, in priority order, and the project's own notes
  const trail = $derived(project ? projectPath(id, d) : [])
  const subs = $derived(childProjects(id, d).filter(p => p.archived === !!project?.archived))
  const text = $derived(project?.description ?? '')
  let editing = $state(false), draft = $state('')
  let notesEl: HTMLTextAreaElement | undefined = $state()
  $effect(() => { void id; editing = false })     // another project opened
  $effect(() => { if (editing) { notesEl?.focus(); fit() } })
  const long = $derived(text.split('\n').length > 8 || text.length > 600)
  // notes can be folded to a two-line preview so the work below starts higher on the page; only offered when there is more than that to hide
  const foldable = $derived(text.trim().split('\n').length > 2 || text.length > 180)
  const folded = $derived(foldable && (notesFold[id] ?? long))
  const pickFromView = (v: string) => { if (d.byId.has(v)) ui.detail = v; else go('#/project/' + v) }
  function fit() { if (notesEl) { notesEl.style.height = 'auto'; notesEl.style.height = notesEl.scrollHeight + 2 + 'px' } }
  function editNotes() { draft = text; editing = true }
  function saveNotes() { if (project && draft !== text) updateProject(id, { description: draft }); editing = false }
  function subMenu(p: Project) {
    ui.menu = { title: p.name, items: [
      { label: 'Move up', icon: 'up', run: () => nudgeProject(p.id, 'up') },
      { label: 'Move down', icon: 'down', run: () => nudgeProject(p.id, 'down') },
      { label: 'Move to the top', icon: 'up', run: () => nudgeProject(p.id, 'top') },
      { label: p.completedAt ? 'Mark not done' : 'Mark done', icon: 'check', run: () => setProjectDone(p.id, !p.completedAt) },
      { label: 'Edit sub-project', icon: 'edit', run: () => (ui.edit = { kind: 'project', id: p.id }) },
      { label: 'Add sub-project inside it', icon: 'folder', run: () => (ui.edit = { kind: 'project', parentId: p.id }) },
      { label: p.archived ? 'Bring back from archive' : 'Archive sub-project', icon: 'archive', run: () => updateProject(p.id, { archived: !p.archived }, p.archived ? 'Project restored' : 'Project archived') },
      { label: 'Delete sub-project', icon: 'trash', danger: true, run: () => deleteProject(p.id) },
    ] }
  }

  function menu() {
    const items: MenuItem[] = [
      { label: 'Add section', icon: 'section', run: () => (ui.edit = { kind: 'section', projectId: id }) },
      { label: showDone ? 'Hide completed tasks' : 'Show completed tasks', icon: 'eye', run: () => (ui.showDone[key] = !showDone) },
    ]
    if (project) items.push(
      { label: 'Edit project', icon: 'edit', run: () => (ui.edit = { kind: 'project', id }) },
      { label: text ? 'Edit notes' : 'Add notes', icon: 'edit', run: editNotes },
      { label: 'Add sub-project', icon: 'folder', run: () => (ui.edit = { kind: 'project', parentId: id }) },
      { label: 'Move up', icon: 'up', run: () => nudgeProject(id, 'up') },
      { label: 'Move down', icon: 'down', run: () => nudgeProject(id, 'down') },
      { label: project.favorite ? 'Remove from favourites' : 'Add to favourites', icon: 'star', run: () => updateProject(id, { favorite: !project.favorite }) },
      { label: project.archived ? 'Bring back from archive' : 'Archive project', icon: 'archive', run: () => updateProject(id, { archived: !project.archived }, project.archived ? 'Project restored' : 'Project archived') },
      { label: 'Delete project', icon: 'trash', danger: true, run: () => { deleteProject(id); go('#/inbox') } },
    )
    ui.menu = { title: project?.name ?? 'Inbox', items }
  }
  function sectionMenu(s: Section) {
    ui.menu = { title: s.name, items: [
      { label: 'Rename section', icon: 'edit', run: () => (ui.edit = { kind: 'section', id: s.id }) },
      { label: 'Move section up', icon: 'section', run: () => nudgeSection(s.id, 'up') },
      { label: 'Move section down', icon: 'section', run: () => nudgeSection(s.id, 'down') },
      { label: 'Delete section and its tasks', icon: 'trash', danger: true, run: () => deleteSection(s.id) },
    ] }
  }
</script>

<div class="page">
  <header>
    {#if project}<span class="dot" style:background={COLORS[project.color]}></span>{/if}
    <h1>{id === INBOX ? 'Inbox' : project?.name ?? 'Project'}</h1>
    {#if project}<a class="btn road" href="#/roadmap/{id}" title="Show this project as a tree that flows into its goal">Roadmap</a>{/if}
    {#if exists}<button class="icon-btn" onclick={menu} aria-label="Project menu"><Icon name="more" /></button>{/if}
  </header>

  {#if trail.length}
    <nav class="trail" aria-label="Inside">
      {#each trail as p, i (p.id)}{#if i}<span class="sep">›</span>{/if}<a href="#/project/{p.id}">{p.name}</a>{/each}
    </nav>
  {/if}

  {#if !exists}
    <div class="empty"><b>This project is gone</b>It was deleted. <a href="#/inbox">Go to the Inbox</a></div>
  {:else}
    {#if project?.archived}<p class="banner">Archived. Its tasks are hidden from Today, Upcoming and search.</p>{/if}

    <DayView {id} onpick={pickFromView} />

    {#if editing}
      <div class="notes edit">
        <textarea bind:this={notesEl} bind:value={draft} oninput={fit} onblur={saveNotes} rows="4" aria-label="Project notes"
          placeholder="Notes: the first line is the summary shown in lists. Use # for headings and - for lists."></textarea>
        <div class="row"><span class="hint">Saved when you leave the box.</span><button class="btn" onmousedown={e => e.preventDefault()} onclick={saveNotes}>Done</button></div>
      </div>
    {:else if text.trim()}
      <div class="notes" class:clip={folded}>
        <!-- notes() escapes everything first, so a note can never run as HTML -->
        <div class="body">{@html notes(text)}</div>
        <div class="row">
          {#if foldable}<button class="link" aria-expanded={!folded} onclick={() => setNotesFold(id, !folded)}>{folded ? 'Show notes' : 'Hide notes'}</button>{/if}
          <span class="grow"></span><button class="link" onclick={editNotes}>Edit notes</button>
        </div>
      </div>
    {/if}

    {#if subs.length}
      <section class="group">
        <div class="head"><span class="grow">Sub-projects <span class="count">{subs.length}</span></span>
          <button class="icon-btn" onclick={() => (ui.edit = { kind: 'project', parentId: id })} aria-label="Add sub-project"><Icon name="plus" size={18} /></button></div>
        <ol class="subs" use:sortable={{ onsort: placeProject }}>
          {#each subs as p (p.id)}
            {@const n = openCountDeep(p.id, d)}
            {@const kids = childProjects(p.id, d).filter(x => !x.archived).length}
            <li data-sort-id={p.id} class:done={!!p.completedAt}>
              <!-- the tick takes the place of the colour dot and keeps the project's colour; a done row stays in the list -->
              <button class="check" style:--pc={COLORS[p.color]} role="checkbox" aria-checked={!!p.completedAt} aria-label="Mark {p.name} done"
                onclick={() => setProjectDone(p.id, !p.completedAt)}><Icon name="check" size={14} /></button>
              <a href="#/project/{p.id}" draggable="false">
                <span class="txt"><span class="nm">{p.name}</span>{#if projectSummary(p)}<small>{projectSummary(p)}</small>{/if}</span>
                {#if kids}<span class="kids">{kids} sub</span>{/if}
                {#if n}<i>{n}</i>{/if}
              </a>
              <button class="icon-btn bin" onclick={() => deleteProject(p.id)} aria-label="Delete {p.name}" title="Delete (can be undone for a few seconds)"><Icon name="trash" size={18} /></button>
              <button class="icon-btn" onclick={() => subMenu(p)} aria-label="Sub-project menu"><Icon name="more" size={18} /></button>
            </li>
          {/each}
        </ol>
      </section>
    {/if}
    <TaskTree tasks={list(null)} {showDone} />
    <button class="add-line" onclick={() => (ui.quickAdd = { projectId: id })}><Icon name="plus" size={18} />Add task</button>

    {#each sections as s (s.id)}
      <section class="group">
        <div class="head">
          <button class="twist" class:shut={s.collapsed} onclick={() => updateSection(s.id, { collapsed: !s.collapsed })} aria-label={s.collapsed ? 'Open section' : 'Close section'}><Icon name="down" size={16} /></button>
          <span class="grow">{s.name} <span class="count">{openIn(s.id) || ''}</span></span>
          <button class="icon-btn" onclick={() => sectionMenu(s)} aria-label="Section menu"><Icon name="more" size={18} /></button>
        </div>
        {#if !s.collapsed}
          <TaskTree tasks={list(s.id)} {showDone} />
          <button class="add-line" onclick={() => (ui.quickAdd = { projectId: id, sectionId: s.id })}><Icon name="plus" size={18} />Add task</button>
        {/if}
      </section>
    {/each}

    {#if !total && !sections.length && !subs.length && !text.trim()}
      <div class="empty"><b>{id === INBOX ? 'Your Inbox is empty' : 'Nothing here yet'}</b>{id === INBOX ? 'Tasks you add without a project land here.' : 'Add the first task with the + button.'}</div>
    {/if}
  {/if}
</div>

<style>
  .twist { width: 1.6rem; height: 2rem; display: grid; place-items: center; color: var(--dim); transition: transform .15s; }
  .twist.shut { transform: rotate(-90deg); }
  .banner { background: var(--raise); border-radius: 10px; padding: .6rem .8rem; color: var(--dim); font-size: .9rem; margin-bottom: .5rem; }
  header .dot { width: .85rem; height: .85rem; margin-right: .2rem; }
  header .road { min-height: 2.1rem; padding: 0 .8rem; text-decoration: none; color: var(--text); font-size: .9rem; }
  .trail { display: flex; flex-wrap: wrap; align-items: center; gap: .3rem; font-size: .85rem; margin: -.2rem 0 .4rem; }
  .trail a { color: var(--dim); text-decoration: none; }
  .trail a:hover { color: var(--accent); }
  .trail .sep { color: var(--dim); opacity: .6; }
  .notes { background: var(--raise); border-radius: 12px; padding: .7rem .9rem .4rem; margin: .3rem 0 .6rem; }
  .notes .body { font-size: .93rem; line-height: 1.5; overflow-wrap: anywhere; }
  .notes.clip { padding-bottom: .1rem; }
  .notes.clip .body { max-height: 3em; overflow: hidden; -webkit-mask-image: linear-gradient(#000 55%, transparent); mask-image: linear-gradient(#000 55%, transparent); }
  .notes.clip .row { min-height: 1.9rem; }
  .notes .body :global(h4) { font-size: .82rem; text-transform: uppercase; letter-spacing: .04em; color: var(--dim); margin: .8rem 0 .2rem; font-weight: 600; }
  .notes .body :global(h4:first-child) { margin-top: 0; }
  .notes .body :global(p) { margin: .15rem 0; }
  .notes .body :global(ul) { margin: .2rem 0; padding-left: 1.2rem; }
  .notes .body :global(a) { color: var(--accent); }
  .notes .row { display: flex; align-items: center; gap: .5rem; min-height: 2.4rem; }
  .notes .grow { flex: 1; }
  .notes .link { color: var(--accent); font-size: .88rem; padding: .3rem 0; }
  .notes .hint { flex: 1; color: var(--dim); font-size: .82rem; }
  .notes.edit textarea { width: 100%; min-height: 8rem; resize: none; background: var(--bg); color: var(--text); border: 1px solid var(--line); border-radius: 9px;
    padding: .6rem .7rem; font: inherit; font-size: 16px; line-height: 1.45; }
  .subs { list-style: none; margin: 0; padding: 0; }
  .subs li { display: flex; align-items: center; border-bottom: 1px solid var(--line); }
  .subs a { flex: 1; min-width: 0; display: flex; align-items: center; gap: .65rem; padding: .55rem .2rem .55rem 0; min-height: 3.2rem; color: var(--text); text-decoration: none; }
  .subs .check { width: 1.5rem; height: 1.5rem; border-radius: 50%; border: 2px solid var(--pc); flex: none; display: grid; place-items: center; color: transparent;
    background: color-mix(in srgb, var(--pc) 12%, transparent); position: relative; margin: 0 .5rem 0 .2rem; }
  .subs .check::after { content: ''; position: absolute; inset: -.5rem; }
  @media (hover: hover) { .subs .check:hover { color: var(--pc); } }
  .subs .done .check { background: var(--pc); color: var(--bg); }
  .subs .done .nm { text-decoration: line-through; color: var(--dim); }
  .subs .done small { opacity: .7; }
  .subs .bin { color: var(--dim); }
  .subs .bin:hover { color: var(--p1); }
  .subs a:hover .nm { color: var(--accent); }
  .subs .txt { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .subs .nm { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .subs small { color: var(--dim); font-size: .8rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .subs .kids { color: var(--dim); font-size: .78rem; border: 1px solid var(--line); border-radius: 99px; padding: 0 .45rem; flex: none; }
  .subs i { font-style: normal; color: var(--dim); font-size: .85rem; flex: none; min-width: 1.2rem; text-align: right; }
</style>
