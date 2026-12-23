<script>
  // Empty number inputs bind to undefined; do not force a string fallback.
  let { label, hideLabel = false, value = $bindable(), error = '', hint = '', required = false, type = 'text', ...rest } = $props();
  const uid = $props.id();
</script>

<div class="field" data-invalid={error ? '' : undefined}>
  <label for={uid} class:sr-only={hideLabel}>{label}{#if required}<span aria-hidden="true"> *</span>{/if}</label>
  <input id={uid} {type} {required} bind:value aria-invalid={error ? 'true' : undefined} aria-describedby={error || hint ? `${uid}-help` : undefined} {...rest} />
  {#if error || hint}<p id={`${uid}-help`} class={['help', { error }]}>{error || hint}</p>{/if}
</div>

<style>
  .field { display: grid; gap: 7px; min-width: 0; }
  label { font-size: var(--phone-label, 12px); font-weight: 500; }
  label span { color: var(--danger); }
  input { width: 100%; padding: 10px 12px; border: 1px solid var(--input); border-radius: 6px; background: var(--surface); color: var(--foreground); box-shadow: var(--shadow-xs); transition: border-color 160ms, box-shadow 160ms; }
  input:focus-visible { border-color: var(--primary); box-shadow: 0 0 0 3px var(--focus-shadow); }
  input::placeholder { color: var(--placeholder); }
  input[aria-invalid='true'] { border-color: var(--danger); background: var(--invalid-input); }
  input[aria-invalid='true']:focus-visible { outline-color: var(--danger); }
  .help { font-size: var(--phone-label, 12px); color: var(--muted); }
  .error { color: var(--danger); }
</style>
