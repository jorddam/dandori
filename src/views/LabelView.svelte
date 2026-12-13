<script lang="ts">
  import { COLORS } from '../lib/types'
  import { ui, go } from '../lib/ui.svelte'
  import { data, deleteLabel, updateLabel } from '../lib/store.svelte'
  import { withLabel } from '../lib/queries'
  import Icon from '../components/Icon.svelte'
  import TaskRow from '../components/TaskRow.svelte'

  let { id }: { id: string } = $props()
  const d = $derived(data())
  const label = $derived(d.labelById.get(id))
  const key = $derived('l:' + id)
  const tasks = $derived(withLabel(d, id, !!ui.showDone[key]))
  function menu() {
    if (!label) return
    ui.menu = { title: '@' + label.name, items: [
      { label: 'Edit label', icon: 'edit', run: () => (ui.edit = { kind: 'label', id }) },
      { label: label.favorite ? 'Remove from favourites' : 'Add to favourites', icon: 'star', run: () => updateLabel(id, { favorite: !label.favorite }) },
      { label: ui.showDone[key] ? 'Hide completed tasks' : 'Show completed tasks', icon: 'eye', run: () => (ui.showDone[key] = !ui.showDone[key]) },
      { label: 'Delete label', icon: 'trash', danger: true, run: () => { deleteLabel(id); go('#/browse') } },
    ] }
  }
</script>

<div class="page">
  <header>
    {#if label}<span style:color={COLORS[label.color]}><Icon name="tag" /></span>{/if}
    <h1>{label?.name ?? 'Label'}</h1>
    {#if label}<button class="icon-btn" onclick={menu} aria-label="Label menu"><Icon name="more" /></button>{/if}
  </header>
  {#each tasks as t (t.id)}<TaskRow task={t} showProject />{:else}
    <div class="empty"><b>{label ? 'No tasks with this label' : 'This label is gone'}</b>{label ? 'Type @' + label.name + ' in a task to add it.' : ''}</div>
  {/each}
</div>
