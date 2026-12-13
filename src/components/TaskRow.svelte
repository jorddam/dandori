<script lang="ts">
  import type { Task } from '../lib/types'
  import { COLORS } from '../lib/types'
  import { completeTask, data, isNote, projectName, toggleCollapsed, uncompleteTask } from '../lib/store.svelte'
  import { ui } from '../lib/ui.svelte'
  import { inline } from '../lib/markdown'
  import { formatDate, formatTime } from '../lib/dates'
  import { describe } from '../lib/recurrence'
  import { openLink } from '../lib/gyokan.svelte'
  import Icon from './Icon.svelte'

  let { task, depth = 0, tree = false, showProject = false, hideDate = false }:
    { task: Task; depth?: number; tree?: boolean; showProject?: boolean; hideDate?: boolean } = $props()

  const d = $derived(data())
  const kids = $derived(d.children.get(task.id) || [])
  const doneKids = $derived(kids.filter(k => k.completedAt).length)
  const note = $derived(isNote(task))
  const dueKind = $derived(!task.due ? '' : task.due.date < ui.today ? 'late' : task.due.date === ui.today ? 'now' : 'later')
  let leaving = $state(false)

  function toggle(e: Event) {
    e.stopPropagation()
    if (task.completedAt) { uncompleteTask(task.id); return }
    leaving = true                                    // let the tick show for a moment before the row goes
    setTimeout(() => { completeTask(task.id); leaving = false }, 230)
  }
  function open(e: Event) {
    if ((e.target as HTMLElement).closest('a, button')) return
    ui.detail = task.id
  }
  function pickDate(e: Event) { e.stopPropagation(); ui.dateFor = { ids: [task.id], initial: task.due } }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="task" class:done={!!task.completedAt} class:leaving style="--depth:{depth}" onclick={open} onkeydown={e => e.key === 'Enter' && open(e)} role="button" tabindex="0">
  {#if tree}
    <button class="twist" class:shut={task.collapsed} style:visibility={kids.length ? 'visible' : 'hidden'} aria-label={task.collapsed ? 'Show sub-tasks' : 'Hide sub-tasks'}
      onclick={e => { e.stopPropagation(); toggleCollapsed(task.id) }}><Icon name="down" size={16} /></button>
  {/if}
  {#if !note}
    <button class="check p{task.priority}" role="checkbox" aria-checked={!!task.completedAt || leaving} aria-label="Complete {task.content}" onclick={toggle}>
      <Icon name="check" size={14} />
    </button>
  {/if}
  <div class="body">
    <div class="titleline">
      <div class="title" class:note>{@html inline(note ? task.content.slice(2) : task.content)}</div>
      {#if showProject}<span class="proj">{projectName(task.projectId, d)}</span>{/if}
    </div>
    {#if task.description}<div class="desc">{task.description.split('\n')[0]}</div>{/if}
    {#if (task.due && (!hideDate || task.due.time || task.due.recur)) || kids.length || task.labels.length || task.link}
      <div class="meta">
        {#if task.due && !hideDate}
          <button class="due {dueKind}" onclick={pickDate}>
            <Icon name="calendar" size={13} />{formatDate(task.due.date, ui.today)}{task.due.time ? ' ' + formatTime(task.due.time) : ''}
            {#if task.due.recur}<Icon name="repeat" size={12} />{/if}
          </button>
        {:else if task.due && hideDate && (task.due.time || task.due.recur)}
          <button class="due {dueKind}" onclick={pickDate}>
            {task.due.time ? formatTime(task.due.time) : ''}{#if task.due.recur}<Icon name="repeat" size={12} />{task.due.text || describe(task.due.recur)}{/if}
          </button>
        {/if}
        {#if task.link}
          <button class="open" onclick={e => { e.stopPropagation(); openLink(task) }}>
            <Icon name={task.link.kind} size={14} />{task.link.kind === 'book' ? 'Open book' : task.link.kind === 'video' ? 'Open video' : task.link.kind === 'game' ? 'Open game' : 'Open article'}
          </button>
        {/if}
        {#if kids.length}<span class="bit"><Icon name="sub" size={13} />{doneKids}/{kids.length}</span>{/if}
        {#each task.labels as id (id)}
          {@const l = d.labelById.get(id)}
          {#if l}<span class="bit" style:color={COLORS[l.color]}><Icon name="tag" size={12} />{l.name}</span>{/if}
        {/each}
      </div>
    {/if}
  </div>
</div>

<style>
  .task { display: flex; align-items: flex-start; gap: .55rem; padding: .6rem .2rem .6rem calc(var(--depth) * 1.6rem + .2rem); border-bottom: 1px solid var(--line);
    cursor: pointer; transition: opacity .2s; outline-offset: -2px; }
  .task.leaving { opacity: .35; }
  .twist { width: 1.2rem; height: 1.5rem; display: grid; place-items: center; color: var(--dim); margin: 0 -.25rem 0 -.2rem; transition: transform .15s; }
  .twist.shut { transform: rotate(-90deg); }
  .check { width: 1.5rem; height: 1.5rem; border-radius: 50%; border: 2px solid var(--pc); flex: none; display: grid; place-items: center; color: transparent;
    background: color-mix(in srgb, var(--pc) 12%, transparent); position: relative; }
  /* a larger touch target than the circle itself */
  .check::after { content: ''; position: absolute; inset: -.55rem; }
  .check.p1 { --pc: var(--p1); } .check.p2 { --pc: var(--p2); } .check.p3 { --pc: var(--p3); } .check.p4 { --pc: var(--p4); background: none; }
  @media (hover: hover) { .check:hover { color: var(--pc); } }
  .check[aria-checked="true"] { background: var(--pc); color: var(--bg); }
  .body { flex: 1; min-width: 0; }
  .titleline { display: flex; align-items: baseline; gap: .6rem; }
  .title { overflow-wrap: anywhere; flex: 1; min-width: 0; }
  .title.note { font-weight: 600; }
  .done .title { color: var(--dim); text-decoration: line-through; }
  .desc { color: var(--dim); font-size: .85rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .meta { display: flex; flex-wrap: wrap; align-items: center; gap: .15rem .7rem; margin-top: .2rem; font-size: .8rem; color: var(--dim); }
  .bit, .due { display: inline-flex; align-items: center; gap: .25rem; }
  .due { padding: .1rem 0; }
  .open { display: inline-flex; align-items: center; gap: .3rem; color: var(--accent); border: 1px solid var(--line); border-radius: 999px; padding: .12rem .6rem; }
  .due.late { color: var(--warn); } .due.now { color: var(--ok); } .due.later { color: var(--p3); }
  .proj { color: var(--dim); font-size: .8rem; flex: none; max-width: 40%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
