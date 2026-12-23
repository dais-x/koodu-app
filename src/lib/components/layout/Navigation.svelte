<script>
  import { resolve } from '$app/paths';
  import Icon from '$lib/components/ui/Icon.svelte';
  let { compact = false, active = 'attendance', onselect = () => {} } = $props();
</script>

<nav aria-label="Main navigation" class:compact>
  <p class="nav-label">WORKSPACE</p>
  <a href={resolve('/admin')} class:active={active === 'admin'} aria-current={active === 'admin' ? 'page' : undefined} aria-label="Farm setup" title={compact ? 'Farm setup' : undefined} onclick={onselect}><Icon name="SlidersHorizontal" size={18} strokeWidth={1.7} />{#if !compact}<span>Farm setup</span>{#if active === 'admin'}<span class="active-dot"></span>{/if}{/if}</a>
  <a href={resolve('/attendance')} class:active={active === 'attendance'} aria-current={active === 'attendance' ? 'page' : undefined} aria-label="Employee attendance" title={compact ? 'Employee attendance' : undefined} onclick={onselect}><Icon name="UsersRound" size={18} strokeWidth={1.7} />{#if !compact}<span>Employee attendance</span>{#if active === 'attendance'}<span class="active-dot"></span>{/if}{/if}</a>
  <a href={resolve('/sales')} class:active={active === 'sales'} aria-current={active === 'sales' ? 'page' : undefined} aria-label="Sales management" title={compact ? 'Sales management' : undefined} onclick={onselect}><Icon name="Scale" size={18} strokeWidth={1.7} />{#if !compact}<span>Sales management</span>{#if active === 'sales'}<span class="active-dot"></span>{/if}{/if}</a>
  <a href={resolve('/fleet')} class:active={active === 'fleet'} aria-current={active === 'fleet' ? 'page' : undefined} aria-label="Vehicle & fleet" title={compact ? 'Vehicle & fleet' : undefined} onclick={onselect}><Icon name="Truck" size={18} strokeWidth={1.7} />{#if !compact}<span>Vehicle & fleet</span>{#if active === 'fleet'}<span class="active-dot"></span>{/if}{/if}</a>
  <a href={resolve('/purchases')} class:active={active === 'purchases'} aria-current={active === 'purchases' ? 'page' : undefined} aria-label="Purchase history" title={compact ? 'Purchase history' : undefined} onclick={onselect}><Icon name="ShoppingBasket" size={18} strokeWidth={1.7} />{#if !compact}<span>Purchase history</span>{#if active === 'purchases'}<span class="active-dot"></span>{/if}{/if}</a>
  <a href={resolve('/expenses')} class:active={active === 'expenses'} aria-current={active === 'expenses' ? 'page' : undefined} aria-label="Money & advances" title={compact ? 'Money & advances' : undefined} onclick={onselect}><Icon name="ReceiptText" size={18} strokeWidth={1.7} />{#if !compact}<span>Money & advances</span>{#if active === 'expenses'}<span class="active-dot"></span>{/if}{/if}</a>
  <a href={resolve('/settings')} class:active={active === 'settings'} aria-current={active === 'settings' ? 'page' : undefined} aria-label="Settings" title={compact ? 'Settings' : undefined} onclick={onselect}><Icon name="Settings2" size={18} strokeWidth={1.7} />{#if !compact}<span>Settings</span>{#if active === 'settings'}<span class="active-dot"></span>{/if}{/if}</a>
</nav>

<style>
  nav { display: grid; gap: 5px; }
  .nav-label { font-size: var(--phone-caption, 9px); font-weight: 600; letter-spacing: 1.6px; color: var(--nav-label); margin: 12px 12px 8px; }
  a { display: flex; align-items: center; gap: 11px; padding: 10px 12px; width: 100%; border: 1px solid transparent; border-radius: 6px; font-size: var(--phone-label, 12px); min-height: 44px; background: transparent; text-align: left; }
  a:not(.active):hover { background: var(--muted-surface); }
  .active { color: var(--forest); background: var(--surface); border-color: var(--nav-active-border); box-shadow: var(--shadow-xs); font-weight: 600; }
  .active-dot { margin-left: auto; width: 5px; height: 5px; background: var(--forest); border-radius: 50%; }
  .compact .nav-label { font-size: 0; margin: 12px 0 0; height: 1px; background: var(--border); }
  .compact a { justify-content: center; }
</style>
