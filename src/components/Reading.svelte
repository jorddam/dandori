<script lang="ts">
  import { reading, say } from '../lib/gyokan.svelte'
  const r = $derived(reading.data!)
</script>

<section class="reading" lang="ja">
  <div class="goals">
    {#each r.goals as g (g.label)}
      <div><div class="lab"><span>{g.label}</span><b>{Math.floor(g.val)}<span> / {g.goal}{r.t.pages}</span></b></div>
        <div class="prog"><i style:width="{Math.min(100, Math.round(g.val / Math.max(1, g.goal) * 100))}%"></i></div></div>
    {/each}
  </div>
  <p class="known">{r.t.known}　<b>{r.known.toLocaleString()}</b>{r.t.words}</p>

  {#if r.hero}
    <button class="hero" onclick={() => say('dandori:open-book', { id: r.hero!.id })}>
      <span class="h-title">{r.hero.title}</span>
      {#if r.hero.author}<span class="h-author">{r.hero.author}</span>{/if}
      {#if r.hero.excerpt}<span class="h-text">{r.hero.excerpt}</span>{/if}
      <span class="h-go"><span>{r.hero.note}</span><span class="h-btn">{r.hero.btn}</span></span>
    </button>
    <ul>
      {#each r.plan as p (p.id)}
        <li><button onclick={() => say('dandori:open-book', { id: p.id })}>
          <span class="mini">{#if p.cover}<img src={p.cover} alt="" />{/if}</span>
          <span class="mid"><span class="t">{p.title}</span><span class="s">{p.pages}{r.t.pages}</span><span class="prog"><i style:width="{Math.round(p.frac * 100)}%"></i></span></span>
          <span class="st" class:done={p.done}>{p.status}</span>
        </button></li>
      {/each}
    </ul>
    <button class="quiet" onclick={() => say('dandori:replan')}>{r.t.replan}</button>
  {:else}
    <div class="none"><b>{r.has ? r.t.none : r.t.noBooks}</b>{r.has ? r.t.noneHint : r.t.noBooksHint}
      <button class="btn" onclick={() => say('dandori:shelf')}>{r.t.shelf}</button></div>
  {/if}
</section>

<style>
  .reading { margin-bottom: .5rem; }
  .goals { display: grid; grid-template-columns: repeat(3, 1fr); gap: .8rem; }
  .lab { display: flex; justify-content: space-between; align-items: baseline; font-size: .8rem; color: var(--dim); }
  .lab b { color: var(--text); font-size: 1rem; }
  .lab b span { color: var(--dim); font-weight: 400; font-size: .75rem; }
  .prog { display: block; height: 4px; border-radius: 2px; background: var(--raise); margin-top: .3rem; overflow: hidden; }
  .prog i { display: block; height: 100%; background: var(--accent); border-radius: 2px; }
  .known { color: var(--dim); font-size: .85rem; margin: .7rem 0; }
  .known b { color: var(--text); }
  .hero { display: flex; flex-direction: column; gap: .25rem; width: 100%; text-align: left; background: var(--panel); border: 1px solid var(--line); border-radius: 14px; padding: 1rem; }
  .h-title { font-size: 1.15rem; font-weight: 700; }
  .h-author { color: var(--dim); font-size: .85rem; }
  .h-text { color: var(--dim); font-size: .9rem; line-height: 1.7; display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; margin-top: .3rem; }
  .h-go { display: flex; align-items: center; justify-content: space-between; gap: .6rem; margin-top: .7rem; font-size: .9rem; }
  .h-btn { background: var(--accent); color: var(--on-accent); font-weight: 600; border-radius: 999px; padding: .4rem 1rem; white-space: nowrap; }
  ul { list-style: none; margin: .5rem 0 0; padding: 0; }
  li button { display: flex; align-items: center; gap: .75rem; width: 100%; text-align: left; padding: .55rem .2rem; border-bottom: 1px solid var(--line); }
  .mini { width: 2.2rem; height: 3.1rem; border-radius: 4px; background: var(--raise); overflow: hidden; flex: none; }
  .mini img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .mid { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .t { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .s { color: var(--dim); font-size: .8rem; }
  .st { color: var(--dim); font-size: .8rem; white-space: nowrap; }
  .st.done { color: var(--ok); }
  .quiet { color: var(--dim); font-size: .85rem; padding: .7rem .2rem; }
  .none { color: var(--dim); text-align: center; padding: 1.5rem 1rem; display: flex; flex-direction: column; gap: .6rem; align-items: center; }
  .none b { color: var(--text); }
</style>
