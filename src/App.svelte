<script lang="ts">
  import { buildLabel } from './lib/build'
</script>

<main>
  <h1>段取り <span>Dandori</span></h1>
  <p class="lead">The repositories, the build and the site are set up.</p>
  <p>The task app itself is not built yet. Phase 1 (tasks, projects, quick add, Today and Upcoming on one device) comes next.</p>
  <p class="build">Build {buildLabel()}</p>
</main>

<style>
  main { max-width: 34rem; margin: 0 auto; padding: 3rem 1.25rem; }
  h1 { font-size: 2rem; margin: 0 0 1.5rem; font-weight: 700; }
  h1 span { color: var(--dim); font-weight: 400; font-size: 1.1rem; margin-left: .4rem; }
  .lead { font-size: 1.1rem; }
  p { margin: 0 0 .9rem; }
  .build { color: var(--dim); font-size: .85rem; margin-top: 2rem; }
</style>
