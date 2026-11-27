<script>
  import { onDestroy } from 'svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import Switch from '$lib/components/ui/Switch.svelte';
  import { getAppearance } from '$lib/stores/appearance.svelte.js';
  import { getMobileSecurity } from '$lib/stores/mobile-security.svelte.js';
  import MobileSecurityPanel from '$lib/components/settings/MobileSecurityPanel.svelte';
  import AccountPanel from '$lib/components/settings/AccountPanel.svelte';
  const appearance = getAppearance();
  const security = getMobileSecurity();
  const uid = $props.id();
  let themeTransitionTimer;

  function clearThemeTransition() {
    clearTimeout(themeTransitionTimer);
    if (typeof document !== 'undefined') delete document.documentElement.dataset.themeTransition;
  }

  function changeTheme(enabled) {
    clearThemeTransition();
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      document.documentElement.dataset.themeTransition = 'true';
      themeTransitionTimer = setTimeout(clearThemeTransition, 300);
    }
    appearance.setDark(enabled);
  }

  onDestroy(clearThemeTransition);
</script>

<svelte:head><title>Settings · Koodu</title><meta name="description" content="Personalise Koodu's appearance, switch between light and dark mode, and choose your status icon style." /></svelte:head>

<div class="settings-heading"><h1>Settings</h1><p>Personalise how Koodu looks on this device.</p></div>
<section class="panel appearance-panel" aria-labelledby="appearance-heading">
  <div class="panel-heading"><div><h2 id="appearance-heading">Appearance</h2><p>Choose a comfortable look for your workspace.</p></div></div>
  <div class="appearance-row"><span class="appearance-icon"><Icon name={appearance.dark ? 'Moon' : 'Sun'} size={21} /></span><div class="appearance-copy"><h3>Dark mode</h3><p id={`${uid}-description`}>Use a darker colour palette throughout the app.</p></div><Switch checked={appearance.dark} label="Dark mode" descriptionId={`${uid}-description`} disabled={!appearance.ready} onchange={changeTheme} /></div>
  <div class="appearance-row"><span class="appearance-icon"><Icon name="PiggyBank" size={21} /></span><div class="appearance-copy"><h3>Oink mode</h3><p id={`${uid}-pig-description`}>Use expressive pig faces for status badges, or keep simple dots.</p></div><Switch checked={appearance.pigIcons} label="Oink mode" descriptionId={`${uid}-pig-description`} disabled={!appearance.ready} onchange={enabled => appearance.setPigIcons(enabled)} /></div>
  <div class="appearance-footer"><p role="status">{#if !appearance.ready}Loading appearance…{:else}{appearance.dark ? 'Dark mode is on.' : 'Light mode is on.'} Oink mode is {appearance.pigIcons ? 'on' : 'off'}. {appearance.persistent ? 'Preferences are saved in this browser.' : 'Preferences apply for this session; browser storage is unavailable.'}{/if}</p></div>
</section>
{#if security.mobile && security.ready}<MobileSecurityPanel />{/if}
<AccountPanel />

<style>
  .settings-heading { margin-bottom: 24px; }
  .settings-heading p { margin-top: 8px; color: var(--muted); font-size: var(--phone-body, 13px); }
  .appearance-panel { max-width: 760px; }
  .appearance-row { display: flex; align-items: center; gap: 16px; padding: 24px; }
  .appearance-row + .appearance-row { border-top: 1px solid var(--border); }
  .appearance-icon { display: grid; place-items: center; flex-shrink: 0; width: 42px; height: 42px; border: 1px solid var(--border); border-radius: 9px; background: var(--muted-surface); color: var(--forest); }
  .appearance-copy { flex: 1; min-width: 0; }
  .appearance-copy h3 { font-size: var(--phone-body, 13px); }
  .appearance-copy p { margin-top: 5px; color: var(--muted); font-size: var(--phone-label, 12px); }
  .appearance-footer { padding: 14px 24px; border-top: 1px solid var(--border); color: var(--muted); font-size: var(--phone-caption, 11px); }
  @media (max-width: 600px) { .appearance-row { padding: 20px 18px; gap: 12px; } .appearance-icon { width: 34px; height: 34px; } .appearance-footer { padding: 14px 18px; } }
</style>
