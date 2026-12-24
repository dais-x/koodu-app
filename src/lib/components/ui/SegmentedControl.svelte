<script>
  import Icon from './Icon.svelte';
  import { selectionMotion } from '$lib/utils/motion.js';
  let { value = $bindable(''), options = [], label, mobileColumns } = $props();
  let activeIndex = $derived(options.findIndex(option => option.value === value));

  function navigate(event, index) {
    const movement = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    let target;
    if (event.key === 'Home') target = 0;
    else if (event.key === 'End') target = options.length - 1;
    else if (movement[event.key]) target = (index + movement[event.key] + options.length) % options.length;
    else return;
    event.preventDefault();
    value = options[target].value;
    event.currentTarget.parentElement.querySelectorAll('button')[target]?.focus();
  }
</script>

<div class="segmented" role="group" aria-label={label} style:--segments={options.length} style:--mobile-segments={mobileColumns ?? options.length}>
  <span class="segment-indicator" aria-hidden="true" {@attach selectionMotion(activeIndex)}></span>
  {#each options as option, index (option.value)}
    <button type="button" aria-pressed={value === option.value} tabindex={value === option.value ? 0 : -1} onclick={() => value = option.value} onkeydown={event => navigate(event, index)}>
      {#if option.icon}<Icon name={option.icon} size={15} />{/if}<span>{option.label}</span>{#if option.meta !== undefined}<span class="count">{option.meta}</span>{/if}
    </button>
  {/each}
</div>

<style>
  .segmented { position: relative; display: inline-grid; grid-template-columns: repeat(var(--segments), minmax(0, 1fr)); max-width: 100%; gap: 3px; padding: 4px; border: 1px solid var(--border); border-radius: 8px; background: var(--muted-surface); }
  .segment-indicator { position: absolute; top: 0; left: 0; border-radius: 5px; background: var(--surface); border: 1px solid var(--segment-border); box-shadow: var(--segment-shadow); pointer-events: none; opacity: 0; visibility: hidden; z-index: 0; will-change: transform; }
  button { position: relative; z-index: 1; display: flex; align-items: center; justify-content: center; gap: 7px; min-height: 44px; padding: 9px 13px; background: transparent; border: 1px solid transparent; border-radius: 5px; color: var(--muted-foreground); font-size: var(--phone-label, 12px); font-weight: 500; transition: background 160ms, box-shadow 160ms, color 160ms; }
  button:hover { color: var(--foreground); }
  button[aria-pressed='true'] { background: var(--surface); color: var(--foreground); border-color: var(--segment-border); box-shadow: var(--segment-shadow); }
  .segmented:global(.has-indicator) button { transition: color 180ms ease; }
  .segmented:global(.has-indicator) button[aria-pressed='true'] { background: transparent; border-color: transparent; box-shadow: none; }
  button span { white-space: nowrap; }
  .count { min-width: 17px; font-size: var(--phone-caption, 10px); padding: 0 4px; border-radius: 3px; color: var(--muted-foreground); background: var(--muted-surface); }
  @media (max-width: 760px) { .segmented { display: grid; width: 100%; grid-template-columns: repeat(var(--mobile-segments), minmax(0, 1fr)); } button { padding: 9px 6px; gap: 6px; font-size: var(--phone-caption, 11px); } }
</style>
