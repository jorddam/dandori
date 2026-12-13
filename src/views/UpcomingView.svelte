<script lang="ts">
  import { ui } from '../lib/ui.svelte'
  import { data, reschedule } from '../lib/store.svelte'
  import { days, onDay, overdue } from '../lib/queries'
  import { addDays, formatLong } from '../lib/dates'
  import Icon from '../components/Icon.svelte'
  import TaskRow from '../components/TaskRow.svelte'

  let span = $state(14)
  const d = $derived(data())
  const late = $derived(overdue(d, ui.today))
  const list = $derived(days(ui.today, span).map(date => ({ date, tasks: onDay(d, date) })))
  const tag = (date: string) => (date === ui.today ? ' · Today' : date === addDays(ui.today, 1) ? ' · Tomorrow' : '')
</script>

<div class="page">
  <header><h1>Upcoming</h1></header>

  {#if late.length}
    <section class="group">
      <div class="head"><span class="grow">Overdue <span class="count">{late.length}</span></span>
        <button class="link" onclick={() => reschedule(late.map(t => t.id), ui.today)}>Move to today</button></div>
      {#each late as t (t.id)}<TaskRow task={t} showProject />{/each}
    </section>
  {/if}

  {#each list as day (day.date)}
    <section class="group">
      <div class="head" class:quiet={!day.tasks.length}>
        <span class="grow">{formatLong(day.date)}{tag(day.date)} <span class="count">{day.tasks.length || ''}</span></span>
        <button class="icon-btn" onclick={() => (ui.quickAdd = { date: day.date })} aria-label="Add a task on {formatLong(day.date)}"><Icon name="plus" size={18} /></button>
      </div>
      {#each day.tasks as t (t.id)}<TaskRow task={t} showProject hideDate />{/each}
    </section>
  {/each}
  <button class="btn more" onclick={() => (span += 14)}>Show two more weeks</button>
</div>

<style>
  .head.quiet { color: var(--dim); font-weight: 500; }
  .more { margin: 1.5rem auto 0; display: flex; }
</style>
