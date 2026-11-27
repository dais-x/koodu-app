<script>
  import { iconPaths } from '$lib/utils/icon-paths.js';
  let { name, size = 18, strokeWidth = 1.7, ...rest } = $props();
</script>

<svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width={strokeWidth} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false" {...rest}>
  {#each iconPaths[name] ?? iconPaths.Info as path (path)}<path d={path} />{/each}
</svg>
