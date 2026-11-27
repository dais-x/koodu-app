<script>
  import Badge from './Badge.svelte';
  import PigFace from './PigFace.svelte';
  import { getAppearance } from '$lib/stores/appearance.svelte.js';
  let { active = false, activeLabel = 'Active', inactiveLabel = 'Inactive' } = $props();
  const appearance = getAppearance();
</script>

<Badge tone={active ? 'success' : 'neutral'} dot={!appearance.pigIcons}>{#if appearance.pigIcons}<PigFace happy={active} />{/if}{active ? activeLabel : inactiveLabel}</Badge>
