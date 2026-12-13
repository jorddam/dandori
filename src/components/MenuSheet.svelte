<script lang="ts">
  import { ui } from '../lib/ui.svelte'
  import Sheet from './Sheet.svelte'
  import Icon from './Icon.svelte'
  const m = $derived(ui.menu!)
</script>

<Sheet title={m.title} onclose={() => (ui.menu = null)}>
  {#each m.items as item (item.label)}
    <button class="item" class:danger={item.danger} onclick={() => { ui.menu = null; item.run() }}>
      {#if item.icon}<Icon name={item.icon} />{/if}{item.label}
    </button>
  {/each}
</Sheet>

<style>
  .item { display: flex; align-items: center; gap: .8rem; width: 100%; padding: .8rem .25rem; text-align: left; border-bottom: 1px solid var(--line); }
  .item:last-child { border-bottom: 0; }
  .item.danger { color: var(--warn); }
</style>
