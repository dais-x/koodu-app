<script>
  let { label, value = $bindable(''), error = '', hint = '', rows = 4, ...rest } = $props();
  const uid = $props.id();
</script>

<div class="field" data-invalid={error ? '' : undefined}>
  <label for={uid}>{label}</label>
  <textarea id={uid} bind:value {rows} aria-invalid={error ? 'true' : undefined} aria-describedby={error || hint ? `${uid}-help` : undefined} {...rest}></textarea>
  {#if error || hint}<p id={`${uid}-help`} class:error={Boolean(error)}>{error || hint}</p>{/if}
</div>

<style>
  .field { display: grid; gap: 7px; min-width: 0; }
  label { font-size: var(--phone-label, 12px); font-weight: 500; }
  textarea { width: 100%; padding: 10px 12px; resize: vertical; min-height: 100px; border: 1px solid var(--input); border-radius: 6px; background: var(--surface); color: var(--foreground); box-shadow: var(--shadow-xs); }
  textarea:focus-visible { border-color: var(--primary); }
  textarea[aria-invalid='true'] { border-color: var(--danger); }
  p { font-size: var(--phone-label, 12px); color: var(--muted); }
  .error { color: var(--danger); }
</style>
