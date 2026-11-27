<script>
  let { checked = false, label, descriptionId = '', disabled = false, onchange = () => {} } = $props();
</script>

<button type="button" role="switch" aria-checked={checked} aria-label={label} aria-describedby={descriptionId || undefined} {disabled} onclick={() => onchange(!checked)}>
  <span class={['track', { checked }]} aria-hidden="true"><span class="thumb"></span></span>
</button>

<style>
  button { display: inline-flex; align-items: center; justify-content: center; width: 56px; min-width: 56px; min-height: 44px; padding: 6px; border: 0; border-radius: 7px; background: transparent; }
  .track { display: flex; align-items: center; width: 44px; height: 25px; padding: 3px; border: 1px solid var(--input); border-radius: 99px; background: var(--switch-track); transition: background 160ms, border-color 160ms; }
  .thumb { width: 17px; height: 17px; border-radius: 50%; background: var(--switch-thumb); box-shadow: var(--shadow-xs); transition: transform 160ms; }
  .checked { background: var(--primary); border-color: var(--primary); }
  .checked .thumb { transform: translateX(19px); }
  button:disabled { opacity: .5; }
  @media (forced-colors: active) { .track { border-color: ButtonText; } .thumb { background: ButtonText; } .checked { background: Highlight; } .checked .thumb { background: HighlightText; } }
</style>
