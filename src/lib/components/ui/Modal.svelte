<script>
  import Icon from '$lib/components/ui/Icon.svelte';
  import { dialogMotion } from '$lib/utils/motion.js';
  let { open = $bindable(false), title, description = '', children, footer, busy = false, onclose = () => {} } = $props();
  let dialog;
  const uid = $props.id();
  $effect(() => {
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      return dialogMotion(dialog);
    }
    if (!open && dialog.open) dialog.close();
  });
  function close() { open = false; onclose(); }
  function nativeClose() {
    if (!open) return;
    open = false;
    onclose();
  }
  function cancel(event) { if (busy) event.preventDefault(); else close(); }
</script>

<dialog class="app-modal" bind:this={dialog} aria-labelledby={`${uid}-title`} aria-describedby={description ? `${uid}-description` : undefined} aria-busy={busy} onclose={nativeClose} oncancel={cancel}>
  <header><div><h2 id={`${uid}-title`}>{title}</h2>{#if description}<p id={`${uid}-description`}>{description}</p>{/if}</div><button type="button" class="icon-button dialog-close" aria-label="Close dialog" disabled={busy} onclick={close}><Icon name="X" size={18} /></button></header>
  <div class="content">{@render children?.()}</div>
  {#if footer}<footer>{@render footer()}</footer>{/if}
</dialog>

<style>
  dialog { width: min(480px, calc(100% - 32px)); max-height: calc(100dvh - 40px); padding: 0; border-radius: 10px; box-shadow: var(--modal-shadow); }
  dialog[open] { display: flex; flex-direction: column; overflow: hidden; }
  header { display: flex; flex-shrink: 0; justify-content: space-between; align-items: flex-start; gap: 20px; padding: 24px 24px 18px; }
  header > div { min-width: 0; overflow-wrap: anywhere; }
  header p { margin-top: 6px; color: var(--muted); font-size: var(--phone-body, 13px); }
  .content { min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 0 24px 24px; }
  .dialog-close { border-color: transparent; box-shadow: none; color: var(--muted-foreground); }
  footer { display: flex; flex-shrink: 0; flex-wrap: wrap; justify-content: flex-end; gap: 8px; padding: 16px 24px; border-top: 1px solid var(--border); background: var(--surface); }
  @media (max-width: 600px) { dialog { margin: auto auto 0; width: 100%; max-height: 90dvh; border-radius: 16px 16px 0 0; padding-bottom: env(safe-area-inset-bottom); } }
  @media (max-width: 600px) {
    header { padding: 20px 18px 16px; gap: 12px; }
    header h2 { font-size: 20px; line-height: 1.35; }
    header p { font-size: 15px; line-height: 1.6; }
    .content { padding: 0 18px 20px; }
    footer { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); padding: 16px 18px; gap: 12px; }
    footer > :global(button) { min-width: 0; width: 100%; margin: 0; min-height: 54px; font-size: 15px; white-space: normal; }
    footer > :global(button:last-child:nth-child(odd)) { grid-column: 1 / -1; }
    .dialog-close { width: 48px; min-width: 48px; height: 48px; }
  }
</style>
