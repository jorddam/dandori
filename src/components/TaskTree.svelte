<script lang="ts">
  import type { Task } from '../lib/types'
  import { data } from '../lib/store.svelte'
  import TaskRow from './TaskRow.svelte'
  import Self from './TaskTree.svelte'

  let { tasks, depth = 0, showDone = false }: { tasks: Task[]; depth?: number; showDone?: boolean } = $props()
  const d = $derived(data())
  const kids = (t: Task) => (t.collapsed ? [] : (d.children.get(t.id) || []).filter(k => showDone || !k.completedAt))
</script>

{#each tasks as t (t.id)}
  <TaskRow task={t} {depth} tree />
  {#if kids(t).length}<Self tasks={kids(t)} depth={depth + 1} {showDone} />{/if}
{/each}
