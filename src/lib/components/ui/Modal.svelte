<script>
  import { dialogMotion } from '$lib/utils/motion.js';
  import Icon from '$lib/components/ui/Icon.svelte';
  let { open = $bindable(false), title, description = '', children, footer, busy = false, onclose = () => {} } = $props();
  let dialog;
  const uid = $props.id();
  $effect(() => {
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  });
  function close() { open = false; onclose(); }
  function cancel(event) { if (busy) event.preventDefault(); else close(); }
</script>

<dialog {@attach dialogMotion} bind:this={dialog} aria-labelledby={`${uid}-title`} aria-describedby={description ? `${uid}-description` : undefined} aria-busy={busy} onclose={close} oncancel={cancel}>
  <header><div><h2 id={`${uid}-title`}>{title}</h2>{#if description}<p id={`${uid}-description`}>{description}</p>{/if}</div><button type="button" class="icon-button dialog-close" aria-label="Close dialog" disabled={busy} onclick={close}><Icon name="X" size={18} /></button></header>
  <div class="content">{@render children?.()}</div>
  {#if footer}<footer>{@render footer()}</footer>{/if}
</dialog>

<style>
  dialog { width: min(480px, calc(100% - 32px)); max-height: calc(100dvh - 40px); padding: 0; border-radius: 10px; box-shadow: var(--modal-shadow); }
  dialog[open] { display: flex; flex-direction: column; overflow: hidden; }
  header { display: flex; flex-shrink: 0; justify-content: space-between; align-items: flex-start; gap: 20px; padding: 24px 24px 18px; }
  header > div { min-width: 0; overflow-wrap: anywhere; }
  header p { margin-top: 6px; color: var(--muted); font-size: 13px; }
  .content { min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 0 24px 24px; }
  .dialog-close { border-color: transparent; box-shadow: none; color: var(--muted-foreground); }
  footer { display: flex; flex-shrink: 0; flex-wrap: wrap; justify-content: flex-end; gap: 8px; padding: 16px 24px; border-top: 1px solid var(--border); background: var(--surface); }
  @media (max-width: 600px) { dialog { margin: auto auto 0; width: 100%; max-height: 90dvh; border-radius: 16px 16px 0 0; padding-bottom: env(safe-area-inset-bottom); } }
</style>
