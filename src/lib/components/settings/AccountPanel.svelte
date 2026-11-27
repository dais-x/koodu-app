<script>
  import { getAccount } from '$lib/stores/account.svelte.js';
  import Button from '$lib/components/ui/Button.svelte';
  const account = getAccount();
</script>

{#if !account.demoMode && account.user}
  <section class="panel account-panel" aria-labelledby="account-panel-heading">
    <div class="panel-heading"><div><h2 id="account-panel-heading">Account</h2><p>{account.user.email}</p></div></div>
    <div class="account-actions"><div><strong>{account.farm.farm?.name || 'Koodu'}</strong><p>{account.farm.role === 'owner' ? 'Workspace owner' : account.farm.role === 'admin' ? 'Administrator' : account.farm.role === 'viewer' ? 'View-only access' : 'Team member'}</p></div><Button variant="outline" disabled={account.farm.saving} loading={account.busy} onclick={() => account.signOut()}>Sign out</Button></div>
  </section>
{/if}

<style>
  .account-panel { max-width: 760px; margin-top: 24px; }
  .account-actions { display: flex; align-items: center; justify-content: space-between; gap: 18px; padding: 24px; }
  strong { font-size: var(--phone-body, 13px); }
  .account-actions p { color: var(--muted); font-size: var(--phone-label, 12px); margin-top: 5px; }
  @media (max-width: 600px) { .account-actions { padding: 20px 18px; } }
</style>
