<script>
  import Badge from '$lib/components/ui/Badge.svelte';
  import PigFace from '$lib/components/ui/PigFace.svelte';
  import { paymentStatusLabels } from '$lib/utils/sales.js';
  import { getAppearance } from '$lib/stores/appearance.svelte.js';
  let { status = 'pending', pigIcon = false } = $props();
  const appearance = getAppearance();
  let showPig = $derived(pigIcon && appearance.pigIcons);
</script>

<Badge tone={status === 'paid' ? 'success' : status === 'partial' ? 'warning' : 'neutral'} dot={!showPig}>{#if showPig}<PigFace happy={status === 'paid'} neutral={status === 'partial'} />{/if}{paymentStatusLabels[status]}</Badge>
