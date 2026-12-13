<script lang="ts">
  import type { Section } from '../lib/types'
  import { COLORS, INBOX } from '../lib/types'
  import { ui, go, type MenuItem } from '../lib/ui.svelte'
  import { data, deleteProject, deleteSection, nudgeSection, roots, updateProject, updateSection } from '../lib/store.svelte'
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

  function menu() {
    const items: MenuItem[] = [
      { label: 'Add section', icon: 'section', run: () => (ui.edit = { kind: 'section', projectId: id }) },
      { label: showDone ? 'Hide completed tasks' : 'Show completed tasks', icon: 'eye', run: () => (ui.showDone[key] = !showDone) },
    ]
    if (project) items.push(
      { label: 'Edit project', icon: 'edit', run: () => (ui.edit = { kind: 'project', id }) },
      { label: 'Add sub-project', icon: 'folder', run: () => (ui.edit = { kind: 'project', parentId: id }) },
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
    {#if exists}<button class="icon-btn" onclick={menu} aria-label="Project menu"><Icon name="more" /></button>{/if}
  </header>

  {#if !exists}
    <div class="empty"><b>This project is gone</b>It was deleted. <a href="#/inbox">Go to the Inbox</a></div>
  {:else}
    {#if project?.archived}<p class="banner">Archived. Its tasks are hidden from Today, Upcoming and search.</p>{/if}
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

    {#if !total && !sections.length}
      <div class="empty"><b>{id === INBOX ? 'Your Inbox is empty' : 'Nothing here yet'}</b>{id === INBOX ? 'Tasks you add without a project land here.' : 'Add the first task with the + button.'}</div>
    {/if}
  {/if}
</div>

<style>
  .twist { width: 1.6rem; height: 2rem; display: grid; place-items: center; color: var(--dim); transition: transform .15s; }
  .twist.shut { transform: rotate(-90deg); }
  .banner { background: var(--raise); border-radius: 10px; padding: .6rem .8rem; color: var(--dim); font-size: .9rem; margin-bottom: .5rem; }
  header .dot { width: .85rem; height: .85rem; margin-right: .2rem; }
</style>
