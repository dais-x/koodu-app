<script>
  import { onMount } from 'svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import Switch from '$lib/components/ui/Switch.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import { getMobileSecurity } from '$lib/stores/mobile-security.svelte.js';
  const security = getMobileSecurity();
  const uid = $props.id();
  let busy = $state(false);
  let feedback = $state('');
  let failed = $state(false);

  onMount(() => { security.refresh().catch(() => { failed = true; feedback = 'Unable to refresh app security. Please reopen Settings.'; }); });

  async function change(method, options, success) {
    if (busy) return;
    busy = true; feedback = ''; failed = false;
    try { await security.configure(method, options); feedback = success; }
    catch (error) {
      if (error.code !== 'CANCELLED') { failed = true; feedback = error.message || 'Unable to update app security. Please try again.'; }
    } finally { busy = false; }
  }
</script>

<section class="panel security-panel" aria-labelledby={`${uid}-heading`}>
  <div class="panel-heading"><div><h2 id={`${uid}-heading`}>App lock</h2><p>A little privacy for your workspace.</p></div></div>
  <div class="security-row"><span class="security-icon"><Icon name="LockKeyhole" size={21} /></span><div class="security-copy"><h3>Passcode lock</h3><p id={`${uid}-passcode`}>Ask for your six-digit passcode when you reopen or return to the app.</p></div><Switch checked={security.enabled} label="Passcode lock" descriptionId={`${uid}-passcode`} disabled={busy || !security.ready || !security.eligible} onchange={enabled => change(enabled ? 'setupPasscode' : 'disablePasscode', {}, enabled ? 'Passcode lock is on.' : 'App lock is off. Biometric unlock is also off.')} /></div>
  {#if security.enabled}
    <div class="passcode-action"><div><h3>Change passcode</h3><p>Confirm your current passcode and choose a new one.</p></div><Button variant="outline" disabled={busy} onclick={() => change('changePasscode', {}, 'Your passcode has been changed.')}>Change</Button></div>
  {/if}
  <div class="security-row"><span class="security-icon"><Icon name="Fingerprint" size={21} /></span><div class="security-copy"><h3>Biometric unlock</h3><p id={`${uid}-biometric`}>{!security.enabled ? 'Set an app passcode first, then add fingerprint or face unlock.' : security.biometricReason}</p></div><Switch checked={security.biometricEnabled} label="Biometric unlock" descriptionId={`${uid}-biometric`} disabled={busy || !security.enabled || (!security.biometricAvailable && !security.biometricEnabled)} onchange={enabled => change('setBiometric', { enabled }, enabled ? 'Biometric unlock is on. Your passcode is always available.' : 'Biometric unlock is off.')} /></div>
  <div class="security-footer"><p>Your passcode stays on this device.</p>{#if feedback}<p class:error={failed} role={failed ? 'alert' : 'status'}>{feedback}</p>{/if}</div>
</section>

<style>
  .security-panel { max-width: 760px; margin-top: 24px; }
  .security-row { display: flex; align-items: center; gap: 16px; padding: 24px; }
  .security-row + .security-row, .passcode-action + .security-row { border-top: 1px solid var(--border); }
  .security-icon { display: grid; place-items: center; flex-shrink: 0; width: 42px; height: 42px; border: 1px solid var(--border); border-radius: 9px; background: var(--muted-surface); color: var(--forest); }
  .security-copy { flex: 1; min-width: 0; }
  h3 { font-size: var(--phone-body, 13px); }
  .security-copy p, .passcode-action p { margin-top: 5px; color: var(--muted); font-size: var(--phone-label, 12px); }
  .passcode-action { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 0 24px 24px 82px; }
  .security-footer { padding: 14px 24px; border-top: 1px solid var(--border); color: var(--muted); font-size: var(--phone-caption, 11px); }
  .security-footer p + p { margin-top: 8px; }
  .error { color: var(--danger); }
  @media (max-width: 600px) { .security-row { padding: 20px 18px; gap: 12px; } .security-icon { width: 34px; height: 34px; } .passcode-action { padding: 0 18px 20px; } .security-footer { padding: 14px 18px; } }
</style>
