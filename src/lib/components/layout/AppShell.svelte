<script>
  import { resolve } from '$app/paths';
  import { setContext, untrack } from 'svelte';
  import { goto } from '$app/navigation';
  import { mobileLayoutKey, mobileFallback } from '$lib/navigation/layout.js';
  import Icon from '$lib/components/ui/Icon.svelte';
  import Brand from './Brand.svelte';
  import Navigation from './Navigation.svelte';
  import WorkspaceSync from './WorkspaceSync.svelte';
  import { getAccount } from '$lib/stores/account.svelte.js';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { drawerMotion, workspaceMotion } from '$lib/utils/motion.js';
  const account = getAccount(); const farm = getFarmDemo();
  let { children, active = 'attendance', currentPage = 'Employees' } = $props();
  let collapsed = $state(false);
  let drawer;
  let stopDrawerMotion;
  let actions = $state.raw([]);
  let headerHeight = $state(68);
  let barHeight = $state(80);
  function openDrawer() {
    if (!drawer || drawer.open) return;
    drawer.showModal();
    stopDrawerMotion?.();
    stopDrawerMotion = drawerMotion(drawer);
  }
  function closeDrawer() {
    if (drawer?.open) drawer.close();
  }
  function onDrawerClose() {
    stopDrawerMotion?.();
    stopDrawerMotion = undefined;
  }
  $effect(() => () => stopDrawerMotion?.());
  $effect(() => {
    const root = document.documentElement;
    root.style.setProperty('--app-scroll-top', `${headerHeight + 16}px`);
    root.style.setProperty('--app-scroll-bottom', `${barHeight + 24}px`);
    return () => {
      root.style.removeProperty('--app-scroll-top');
      root.style.removeProperty('--app-scroll-bottom');
    };
  });
  let nextActionId = 0;
  setContext(mobileLayoutKey, {
    register(value) {
      const entry = { ...value, id: ++nextActionId };
      untrack(() => {
        actions = [...actions, entry];
      });
      return () => {
        untrack(() => {
          actions = actions.filter(item => item.id !== entry.id);
        });
      };
    }
  });
</script>

<a class="skip-link" href="#main">Skip to content</a>
<div class={['app-shell', { collapsed }]}>
  <aside class="sidebar" aria-label="Sidebar">
    <div class="sidebar-brand"><Brand compact={collapsed} /></div>
    <Navigation compact={collapsed} {active} />
    <div class="sidebar-bottom">
      <button class="collapse-button" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed} onclick={() => collapsed = !collapsed}>{#if collapsed}<Icon name="PanelLeftOpen" size={18} />{:else}<Icon name="PanelLeftClose" size={18} /><span>Collapse sidebar</span>{/if}</button>
    </div>
  </aside>
  <div class="workspace" style:--mobile-header-height={`${headerHeight}px`} style:--mobile-bar-height={`${barHeight}px`}>
    <header class="topbar" bind:clientHeight={headerHeight}>
      <div class="breadcrumb"><button class="icon-button mobile-menu" aria-label="Open navigation" aria-haspopup="dialog" onclick={openDrawer}><Icon name="Menu" size={20} /></button><span class="mobile-brand"><Brand small /></span><span class="desktop-crumb">Workspace<Icon name="ChevronRight" size={14} /></span><span class="breadcrumb-page">{currentPage}</span></div>
      <WorkspaceSync />
    </header>
    {#if !account.demoMode && farm.message}<div class="workspace-message" role={farm.pending || farm.stale ? 'alert' : 'status'}>{farm.message}</div>{/if}
    {#if !account.demoMode && account.error}<div class="workspace-message" role="alert">{account.error}</div>{/if}
    <main id="main" tabindex="-1" {@attach workspaceMotion(active)}>{@render children?.()}</main>
    <div class="mobile-action-bar" aria-label="Page actions" bind:clientHeight={barHeight} style:--action-count={Math.max(1, actions.length)}>
      {#if actions.length}
        {#each actions as item, index (item.id)}
          <button class="mobile-primary-action" class:secondary-action={actions.length > 1 && index === 0} disabled={item.disabled ?? false} onclick={() => item.run()}>{item.label}</button>
        {/each}
      {:else}
        <button class="mobile-primary-action" onclick={() => goto(resolve(mobileFallback.href))}>{mobileFallback.label}</button>
      {/if}
    </div>
  </div>
</div>

<dialog class="navigation-drawer" bind:this={drawer} aria-labelledby="navigation-title" onclose={onDrawerClose}>
  <div class="drawer-header"><Brand /><button class="icon-button" aria-label="Close navigation" onclick={closeDrawer}><Icon name="X" size={20} /></button></div>
  <h2 id="navigation-title" class="sr-only">Workspace navigation</h2>
  <Navigation {active} onselect={closeDrawer} />
</dialog>

<style>
  .app-shell { --sidebar-width: 238px; }
  .app-shell.collapsed { --sidebar-width: 80px; }
  .sidebar { position: fixed; inset: 0 auto 0 0; width: var(--sidebar-width); padding: max(28px, env(safe-area-inset-top)) 16px max(16px, env(safe-area-inset-bottom)); background: var(--sidebar); border-right: 1px solid var(--border); display: flex; flex-direction: column; overflow-y: auto; z-index: 5; }
  .sidebar-brand { padding: 2px 13px 29px; }
  .collapsed .sidebar-brand { padding: 2px 2px 29px; }
  .sidebar-bottom { margin-top: auto; padding-top: 48px; }
  .collapse-button { background: transparent; border: 0; display: flex; align-items: center; gap: 12px; padding: 12px; width: 100%; color: var(--muted); font-size: var(--phone-caption, 11px); border-radius: 7px; }
  .collapse-button:hover { background: var(--sage); }
  .workspace { margin-left: var(--sidebar-width); min-width: 0; min-height: 100dvh; display: flex; flex-direction: column; }
  .topbar { height: calc(72px + env(safe-area-inset-top)); min-height: calc(72px + env(safe-area-inset-top)); display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: env(safe-area-inset-top) max(36px, env(safe-area-inset-right)) 0 max(36px, env(safe-area-inset-left)); background: var(--surface); border-bottom: 1px solid var(--border); }
  .breadcrumb { display: flex; align-items: center; gap: 13px; font-size: var(--phone-label, 12px); }
  .desktop-crumb { color: var(--muted); display: inline-flex; align-items: center; gap: 13px; }
  .mobile-brand { display: none; }
  .mobile-menu { display: none; }
  main { padding: 34px 36px max(28px, env(safe-area-inset-bottom)); width: 100%; max-width: 1536px; margin: 0 auto; flex: 1; }
  main:focus { outline: none; }
  .workspace-message { padding: 12px 20px; color: var(--foreground); background: var(--muted-surface); border-bottom: 1px solid var(--border); font-size: var(--phone-label, 12px); }
  .navigation-drawer { position: fixed; inset: 0 auto 0 0; margin: 0; width: min(310px, calc(100% - 32px)); height: 100dvh; max-height: 100dvh; border: 0; border-right: 1px solid var(--border); padding: max(24px, env(safe-area-inset-top)) 18px max(24px, env(safe-area-inset-bottom)); background: var(--drawer); }
  .drawer-header { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 30px; }
  .mobile-action-bar { display: none; }
  @media print { .mobile-action-bar { display: none !important; } }
  @media (max-width: 1100px) { .app-shell { --sidebar-width: 210px; } main { padding: 24px 20px max(28px, env(safe-area-inset-bottom)); } .topbar { padding: env(safe-area-inset-top) max(20px, env(safe-area-inset-right)) 0 max(20px, env(safe-area-inset-left)); } }
  @media screen and (max-width: 900px) {
    .topbar { position: fixed; inset: 0 0 auto; z-index: 10; }
    .workspace { padding-top: calc(var(--mobile-header-height) + 8px); }
    main { min-width: 0; padding-inline: max(18px, env(safe-area-inset-left)) max(18px, env(safe-area-inset-right)); overflow-wrap: anywhere; }
    main > :global(*) { min-width: 0; max-width: 100%; }
    .workspace-message { position: relative; }
    .sidebar { display: none; }
    .workspace { margin-left: 0; }
    .mobile-menu { display: inline-flex; }
    .topbar { padding: env(safe-area-inset-top) max(18px, env(safe-area-inset-right)) 0 max(18px, env(safe-area-inset-left)); height: calc(64px + env(safe-area-inset-top)); min-height: calc(64px + env(safe-area-inset-top)); }
  }
  @media screen and (max-width: 600px) {
    .workspace { padding-bottom: calc(var(--mobile-bar-height) + 24px); }
    .mobile-action-bar { position: fixed; inset: auto 0 0; z-index: 10; display: grid; grid-template-columns: repeat(var(--action-count, 1), minmax(0, 1fr)); gap: 10px; padding: 12px max(16px, env(safe-area-inset-right)) max(12px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left)); background: var(--surface); border-top: 1px solid var(--border); }
    .mobile-action-bar button { min-height: 54px; min-width: 0; border-radius: 10px; font-size: 15px; font-weight: 600; line-height: 1.3; padding: 10px; }
    .mobile-primary-action { background: var(--primary); color: var(--primary-foreground); border: 1px solid transparent; }
    .mobile-primary-action.secondary-action { background: var(--surface); color: var(--text); border-color: var(--input); }
    .mobile-primary-action:disabled { opacity: .5; }
    :global(.mobile-page-action) { display: none !important; }
    .topbar { padding: env(safe-area-inset-top) 16px 0; height: calc(64px + env(safe-area-inset-top)); }
    .desktop-crumb, .breadcrumb-page { display: none; }
    .mobile-brand { display: inline-flex; }
    .breadcrumb { gap: 10px; }
    main { padding: 20px max(16px, env(safe-area-inset-right)) 32px max(16px, env(safe-area-inset-left)); }
  }
</style>
