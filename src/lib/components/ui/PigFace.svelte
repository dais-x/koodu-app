<script>
  let { happy = true, neutral = false, size = 20 } = $props();
</script>

<svg class="pig-status-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
  <path d="M5.8 6.5C4 5 3.6 3.4 4.1 2.7c.7-.5 3.3.2 5 1.7a9.8 9.8 0 0 1 5.8 0c1.7-1.5 4.3-2.2 5-1.7.5.7.1 2.3-1.7 3.8C20.7 8.4 21.8 10.9 21.3 14c-.6 4.5-4.1 7.5-9.3 7.5S3.3 18.5 2.7 14C2.2 10.9 3.3 8.4 5.8 6.5Z" fill="var(--blush)" />
  <circle cx="5.7" cy="14" r="1.25" fill="var(--pink)" stroke="none" opacity=".65" />
  <circle cx="18.3" cy="14" r="1.25" fill="var(--pink)" stroke="none" opacity=".65" />
  <rect x="8" y="11.5" width="8" height="5" rx="2.5" fill="var(--pink)" />
  <path d="M10.5 14h.1m2.8 0h.1" />
  {#if neutral}<path d="M7.5 9.5v.5m9-.5v.5m-8 9h7" />
  {:else if happy}<path d="M6.5 9.8q1-1.8 2 0m7 0q1-1.8 2 0m-9 8.7q3.5 3 7 0" />
  {:else}<path d="M7.5 9.5v.5m9-0.5v.5m-8 9.5q3.5-3 7 0" />{/if}
</svg>
