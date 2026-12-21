<script lang="ts">
  // Today's view: the short list of what Jordan is keeping in front of him today, picked from anywhere inside one project.
  // It is a mark on the record (`viewOn`, the day it was picked), so it follows him between devices. A new day starts empty;
  // what was picked before is offered back in one press, because this work runs for days and is not a daily to-do.
  // Shown on a project's roadmap and on its list page, so the same picks are in both.
  import type { Id } from '../lib/types'
  import { completeTask, data, setProjectDone, setView, uncompleteTask } from '../lib/store.svelte'
  import { containerOf, entity, splitCode as split, viewOf } from '../lib/roadmap'
  import { formatDate, today } from '../lib/dates'
  import Icon from './Icon.svelte'

  let { id, selected = null, onpick, hint = '' }: { id: Id; selected?: Id | null; onpick: (id: Id) => void; hint?: string } = $props()
  const d = $derived(data())
  let day = $state(today())
  $effect(() => { const t = setInterval(() => { const n = today(); if (n !== day) day = n }, 60_000); return () => clearInterval(t) })
  const marked = $derived(viewOf(d, id))
  const viewNow = $derived(marked.filter(m => m[1] === day).map(m => m[0]))
  const viewOld = $derived(marked.filter(m => m[1] !== day))
  const oldDay = $derived(viewOld.length ? viewOld.map(m => m[1]).sort().at(-1)! : '')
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
</script>

{#if chips.length || viewOld.length || hint}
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
          <li class:done={c.done} class:on={selected === c.id}>
            <button class="ring" role="checkbox" aria-checked={c.done} aria-label="Mark {c.full} {c.done ? 'not done' : 'done'}" onclick={() => tickChip(c)}>{#if c.done}<Icon name="check" size={12} />{/if}</button>
            <button class="name" onclick={() => onpick(c.id)} title={c.full}>
              <span class="t">{c.text}</span>
              {#if c.code || c.where}<span class="w">{c.code}{c.code && c.where ? ' · ' : ''}{c.where ? c.where.code || c.where.text : ''}</span>{/if}
            </button>
            <button class="x" aria-label="Take {c.full} out of today's view" title="Take out of today's view" onclick={() => setView([c.id], null)}>×</button>
          </li>
        {/each}
      </ul>
    {:else if hint}
      <p class="vempty">{hint}</p>
    {/if}
  </section>
{/if}

<style>
  section { --day: #b79cf2; }   /* its own colour: yellow already means available, blue means picked */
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
  .chips .name { display: flex; flex-direction: column; align-items: flex-start; min-width: 0; text-align: left; }
  .chips .t { font-size: .84rem; font-weight: 550; line-height: 1.25; max-width: 14rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .chips .w { font-size: .68rem; color: var(--dim); max-width: 14rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .chips .x { width: 1.5rem; height: 1.5rem; border-radius: 50%; color: var(--dim); font-size: 1.05rem; line-height: 1; flex: none; }
  .chips .x:hover { background: var(--raise); color: var(--text); }
  .ring { width: 1.35rem; height: 1.35rem; border-radius: 50%; border: 2px solid var(--day); flex: none; display: grid; place-items: center; color: var(--bg); position: relative; }
  .ring::after { content: ''; position: absolute; inset: -.4rem; }
  .done .ring { border-color: var(--ok); background: var(--ok); }
</style>
