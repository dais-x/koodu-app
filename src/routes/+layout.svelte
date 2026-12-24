<script>
  import { resolve } from '$app/paths';
  import { onMount } from 'svelte';
  import '$lib/styles/global.css';
  import '$lib/styles/mobile.css';
  import '$lib/styles/table-report.css';
  import AppShell from '$lib/components/layout/AppShell.svelte';
  import { page } from '$app/state';
  import { FarmDemo } from '$lib/stores/farm-demo.svelte.js';
  import { setFarmDemo } from '$lib/stores/context.js';
  import { Appearance, setAppearance } from '$lib/stores/appearance.svelte.js';
  import { browserStorage } from '$lib/utils/appearance.js';
  import { goto } from '$app/navigation';
  import { MobileSecurity, setMobileSecurity } from '$lib/stores/mobile-security.svelte.js';
  import Brand from '$lib/components/layout/Brand.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import { backendConfig } from '$lib/data/config.js';
  import { CloudFarm } from '$lib/stores/cloud-farm.svelte.js';
  import { Account, setAccount } from '$lib/stores/account.svelte.js';
  let { children } = $props();
  const farm = backendConfig.demo ? new FarmDemo() : new CloudFarm();
  setFarmDemo(farm);
  const appearance = new Appearance();
  setAppearance(appearance);
  const security = new MobileSecurity();
  setMobileSecurity(security);
  const account = new Account(farm, security);
  setAccount(account);
  $effect(() => {
    if (account.demoMode && security.ready && security.mobile && !security.eligible && !page.url.pathname.startsWith('/login')) {
      void goto(resolve('/login'), { replaceState: true });
    }
    if (!account.demoMode && account.configured && account.ready) {
      if ((!account.authenticated || account.recovering) && !page.url.pathname.startsWith('/login')) void goto(resolve('/login'), { replaceState: true });
      else if (account.authenticated && !account.recovering && farm.ready && !account.busy && page.url.pathname.startsWith('/login')) void goto(resolve('/attendance'), { replaceState: true });
    }
  });
  onMount(() => {
    appearance.initialize(document, browserStorage());
    void security.initialize();
    void account.initialize();
    let disposed = false; let stopNative = () => {};
    if (import.meta.env.VITE_CAPACITOR_BUILD === 'true') {
      import('$lib/native/shell.js').then(module => module.startNativeShell()).then(stop => {
        if (disposed) stop(); else stopNative = stop;
      }).catch(error => console.warn('Unable to initialise native controls.', error));
    }
    return () => { disposed = true; stopNative(); account.dispose(); security.dispose(); };
  });
  let isAdmin = $derived(page.url.pathname.startsWith('/admin'));
  let isAttendance = $derived(page.url.pathname.startsWith('/attendance'));
  let isSales = $derived(page.url.pathname.startsWith('/sales'));
  let isFleet = $derived(page.url.pathname.startsWith('/fleet'));
  let isPurchases = $derived(page.url.pathname.startsWith('/purchases'));
  let isExpenses = $derived(page.url.pathname.startsWith('/expenses'));
  let isSettings = $derived(page.url.pathname.startsWith('/settings'));
</script>

<svelte:head><title>Koodu</title></svelte:head>

{#if !account.demoMode && !account.configured}
  <div class="native-startup"><Brand /><p role="status">Workspace setup is in progress. Please try again shortly.</p><Button variant="outline" onclick={() => window.location.reload()}>Reload</Button></div>
{:else if !security.ready}
  <div class="native-startup"><Brand /><p role={security.startupError ? 'alert' : 'status'}>{security.startupError || 'Opening your workspace…'}</p>{#if security.startupError}<Button onclick={() => security.initialize()}>Try again</Button>{/if}</div>
{:else if !account.ready || account.startupFailed || (!account.demoMode && account.authenticated && !account.recovering && !farm.ready)}
  <div class="native-startup"><Brand /><p role={account.error ? 'alert' : 'status'}>{account.error || 'Opening your workspace…'}</p>{#if account.error}<Button onclick={() => account.initialize()}>Try again</Button>{#if account.authenticated}<Button variant="ghost" onclick={() => account.signOut()}>Sign out</Button>{/if}{/if}</div>
{:else if account.demoMode && security.mobile && !security.eligible && !page.url.pathname.startsWith('/login')}
  <div class="native-startup"><Brand /><p role="status">Opening sign in…</p></div>
{:else if !account.demoMode && (!account.authenticated || account.recovering) && !page.url.pathname.startsWith('/login')}
  <div class="native-startup"><Brand /><p role="status">Opening sign in…</p></div>
{:else if page.url.pathname.startsWith('/login')}{@render children()}
{:else}<AppShell active={isSettings ? 'settings' : isExpenses ? 'expenses' : isPurchases ? 'purchases' : isFleet ? 'fleet' : isSales ? 'sales' : isAttendance ? 'attendance' : isAdmin ? 'admin' : ''} currentPage={isSettings ? 'Settings' : isExpenses ? 'Money & advances' : isPurchases ? 'Purchase history' : isFleet ? 'Vehicle & fleet' : isSales ? 'Sales management' : isAttendance ? 'Employees' : isAdmin ? 'Farm setup' : 'Koodu'}>{@render children()}</AppShell>{/if}

<style>
  .native-startup { min-height: 100dvh; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 22px; padding: 32px; }
  .native-startup p { color: var(--muted); font-size: var(--phone-body, 13px); text-align: center; }
</style>
