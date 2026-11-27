<script>
  let { label, checked = $bindable(false), ...rest } = $props();
</script>

<label><input type="checkbox" bind:checked {...rest} /><span>{label}</span></label>

<style>
  label { display: flex; align-items: center; gap: 10px; min-height: 44px; font-size: var(--phone-label, 12px); cursor: pointer; }
  input { appearance: none; width: 17px; height: 17px; min-height: 17px; margin: 0; border: 1px solid var(--input); border-radius: 4px; background: var(--surface); box-shadow: var(--shadow-xs); flex-shrink: 0; cursor: pointer; }
  input:checked { border-color: var(--primary); background-color: var(--primary); background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='none'%3E%3Cpath d='m3.5 8 3 3 6-6' stroke='white' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E"); }
  @media (forced-colors: active) { input { appearance: auto; } }
</style>
