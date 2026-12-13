<script lang="ts">
  import { ui } from '../lib/ui.svelte'
  import { data, reschedule } from '../lib/store.svelte'
  import { doneOn, onDay, overdue, repeatedOn } from '../lib/queries'
  import { inline } from '../lib/markdown'
  import { formatLong } from '../lib/dates'
  import Icon from '../components/Icon.svelte'
  import TaskRow from '../components/TaskRow.svelte'
  import Reading from '../components/Reading.svelte'
  import { reading } from '../lib/gyokan.svelte'

  const d = $derived(data())
  const late = $derived(overdue(d, ui.today))
  const now = $derived(onDay(d, ui.today))
  // finished today only: tomorrow this list starts empty again, and nothing is deleted
  const done = $derived(doneOn(d, ui.today))
  const repeated = $derived(repeatedOn(d, ui.today))
</script>

<div class="page">
  <header><h1>Today<small>{formatLong(ui.today)}</small></h1></header>
  {#if reading.data}<Reading /><div class="group"><div class="head">Tasks</div></div>{/if}

  {#if late.length}
    <section class="group">
      <div class="head"><span class="grow">Overdue <span class="count">{late.length}</span></span>
        <button class="link" onclick={() => reschedule(late.map(t => t.id), ui.today)}>Move to today</button></div>
      {#each late as t (t.id)}<TaskRow task={t} showProject />{/each}
    </section>
  {/if}

  {#if now.length || late.length}
    <section class="group">
      {#if late.length}<div class="head"><span class="grow">Today <span class="count">{now.length || ''}</span></span></div>{/if}
      {#each now as t (t.id)}<TaskRow task={t} showProject hideDate />{/each}
    </section>
  {:else}
    <div class="empty" class:slim={!!reading.data}><b>Nothing due today</b>{reading.data ? 'Add a task below.' : 'Enjoy the clear day, or add something below.'}</div>
  {/if}
  <button class="add-line" onclick={() => (ui.quickAdd = { date: ui.today })}><Icon name="plus" size={18} />Add task</button>

  {#if done.length || repeated.length}
    <section class="group done">
      <div class="head"><span class="grow">Completed today <span class="count">{done.length + repeated.length}</span></span></div>
      {#each done as t (t.id)}<TaskRow task={t} showProject hideDate />{/each}
      {#each repeated as t (t.id)}
        <button class="again" onclick={() => (ui.detail = t.id)}>
          <span class="tick"><Icon name="check" size={14} /></span>
          <span class="title">{@html inline(t.content)}</span>
          <span class="next"><Icon name="repeat" size={12} />next {t.due ? formatLong(t.due.date) : ''}</span>
        </button>
      {/each}
    </section>
  {/if}
</div>

<style>
  .empty.slim { padding: 1.2rem 1rem .4rem; }
  .done { margin-top: 1.6rem; }
  .done .head { color: var(--dim); }
  .again { display: flex; align-items: center; gap: .55rem; width: 100%; text-align: left; padding: .6rem .2rem; border-bottom: 1px solid var(--line); color: var(--dim); }
  .tick { width: 1.5rem; height: 1.5rem; border-radius: 50%; background: var(--p4); color: var(--bg); display: grid; place-items: center; flex: none; }
  .again .title { flex: 1; min-width: 0; text-decoration: line-through; overflow-wrap: anywhere; }
  .next { display: inline-flex; align-items: center; gap: .25rem; font-size: .8rem; white-space: nowrap; }
</style>
