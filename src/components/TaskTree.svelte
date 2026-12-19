<script lang="ts">
  import type { Task } from '../lib/types'
  import { data, placeTask } from '../lib/store.svelte'
  import { sortable } from '../lib/sortable'
  import TaskRow from './TaskRow.svelte'
  import Self from './TaskTree.svelte'

  let { tasks, depth = 0, showDone = false }: { tasks: Task[]; depth?: number; showDone?: boolean } = $props()
  const d = $derived(data())
  const kids = (t: Task) => (t.collapsed ? [] : (d.children.get(t.id) || []).filter(k => showDone || !k.completedAt))
</script>

<!-- each task is wrapped with its sub-tasks, so dragging it carries them along; completed tasks stay put -->
<div use:sortable={{ onsort: placeTask }}>
  {#each tasks as t (t.id)}
    <div data-sort-id={t.id} data-sort-lock={t.completedAt ? '' : undefined}>
      <TaskRow task={t} {depth} tree />
      {#if kids(t).length}<Self tasks={kids(t)} depth={depth + 1} {showDone} />{/if}
    </div>
  {/each}
</div>
