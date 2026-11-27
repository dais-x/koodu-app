<script>
  import Icon from '$lib/components/ui/Icon.svelte';
  let { label, value = $bindable(''), options = [], placeholder = 'Select an option', error = '', required = false, ...rest } = $props();
  const uid = $props.id();
</script>

<div class="field" data-invalid={error ? '' : undefined}>
  <label for={uid}>{label}{#if required}<span aria-hidden="true"> *</span>{/if}</label>
  <div class="control">
    <select id={uid} bind:value {required} aria-invalid={error ? 'true' : undefined} aria-describedby={error ? `${uid}-error` : undefined} {...rest}>
      {#if !options.some(option => option.value === '')}<option value="" disabled>{placeholder}</option>{/if}
      {#each options as option (option.value)}<option value={option.value}>{option.label}</option>{/each}
    </select>
    <Icon name="ChevronDown" size={15} aria-hidden="true" />
  </div>
  {#if error}<p id={`${uid}-error`}>{error}</p>{/if}
</div>

<style>
  .field { display: grid; gap: 7px; min-width: 0; }
  label { font-size: var(--phone-label, 12px); font-weight: 500; }
  label span, p { color: var(--danger); }
  .control { position: relative; }
  .control :global(svg) { position: absolute; right: 12px; top: 15px; pointer-events: none; color: var(--muted); }
  select { appearance: none; width: 100%; padding: 10px 34px 10px 12px; border: 1px solid var(--input); border-radius: 6px; background: var(--surface); color: var(--foreground); box-shadow: var(--shadow-xs); transition: border-color 160ms, box-shadow 160ms; }
  select:focus-visible { border-color: var(--primary); box-shadow: 0 0 0 3px var(--focus-shadow); }
  select[aria-invalid='true'] { border-color: var(--danger); }
  p { font-size: var(--phone-label, 12px); }
</style>
