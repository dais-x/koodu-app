<script>
  import { resolve } from '$app/paths';
  import { goto } from '$app/navigation';
  import Brand from '$lib/components/layout/Brand.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import Input from '$lib/components/ui/Input.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Checkbox from '$lib/components/ui/Checkbox.svelte';
  import { demoCredentials } from '$lib/mock/admin.js';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { getMobileSecurity } from '$lib/stores/mobile-security.svelte.js';
  import { getAccount } from '$lib/stores/account.svelte.js';
  import AccountForm from '$lib/components/auth/AccountForm.svelte';
  import { enterMotion } from '$lib/utils/motion.js';
  const demo = getFarmDemo();
  const security = getMobileSecurity();
  const account = getAccount();
  let username = $state('');
  let password = $state('');
  let showPassword = $state(false);
  let errors = $state({});
  let credentialError = $state('');
  let signingIn = $state(false);

  async function submit(event) {
    event.preventDefault();
    if (signingIn) return;
    credentialError = '';
    errors = { username: !username.trim() ? 'Enter your username.' : '', password: !password ? 'Enter your password.' : '' };
    if (errors.username || errors.password) { event.currentTarget.querySelector('[aria-invalid="true"]')?.focus(); return; }
    if (username.trim() !== demoCredentials.username || password !== demoCredentials.password) {
      credentialError = 'The username or password is incorrect. Please try again.';
      event.currentTarget.querySelector('input')?.focus();
      return;
    }
    signingIn = true;
    try {
      await security.completeLogin();
      demo.demoSignedIn = true;
      await goto(resolve('/admin'));
    } catch { credentialError = 'Unable to finish signing in. Please try again.'; }
    finally { signingIn = false; }
  }
</script>

<svelte:head><title>Sign in · Koodu</title><meta name="description" content="Sign in to your Koodu farm management workspace." /></svelte:head>

<a class="skip-link" href="#login-main">Skip to login</a>
<div class="login-page"><header class="login-header">{#if security.mobile && !security.eligible}<Brand />{:else}<a href={resolve('/')} aria-label="Koodu home"><Brand /></a><a href={resolve('/')} class="back-link">Back to workspace<Icon name="ArrowUpRight" size={15} /></a>{/if}</header>
  <main id="login-main" class="login-main" tabindex="-1" {@attach enterMotion}>
    {#if !account.demoMode}<AccountForm />{:else}<section class="login-form-area" aria-labelledby="login-title"><h1 id="login-title">Welcome back</h1><p class="login-subtitle">Sign in to your farm management workspace.</p>
      <form onsubmit={submit} novalidate><Input label="Username" bind:value={username} placeholder="Enter your username" autocomplete="username" required error={errors.username} maxlength={60} autocapitalize="none" spellcheck={false} /><Input label="Password" bind:value={password} type={showPassword ? 'text' : 'password'} placeholder="Enter your password" autocomplete="current-password" required error={errors.password} maxlength={100} /><Checkbox label="Show password" bind:checked={showPassword} />{#if credentialError}<p class="login-error" role="alert"><Icon name="CircleAlert" size={17} />{credentialError}</p>{/if}<Button type="submit" loading={signingIn}><Icon name="LogIn" size={16} />Sign in</Button></form>
    </section>{/if}
  </main>
</div>

<style>
  .login-page { min-height: 100dvh; display: flex; flex-direction: column; padding: max(28px, env(safe-area-inset-top)) max(36px, env(safe-area-inset-right)) max(18px, env(safe-area-inset-bottom)) max(36px, env(safe-area-inset-left)); }
  .login-header { display: flex; align-items: center; justify-content: space-between; gap: 20px; max-width: 1240px; width: 100%; margin: 0 auto; }
  .back-link { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; font-size: var(--phone-label, 12px); color: var(--forest); }
  .back-link:hover { text-decoration: underline; }
  .login-main { width: 100%; max-width: 380px; margin: auto; padding: 48px 0; }
  .login-main:focus { outline: none; }
  .login-form-area { width: 100%; }
  .login-form-area h1 { font-size: 24px; letter-spacing: -.6px; }
  .login-subtitle { color: var(--muted); margin-top: 8px; margin-bottom: 26px; font-size: var(--phone-body, 13px); }
  form { display: grid; gap: 18px; }
  form > :global(label) { margin-top: -10px; margin-bottom: -8px; }
  form > :global(button) { width: 100%; }
  .login-error { display: flex; align-items: flex-start; gap: 8px; color: var(--danger); font-size: var(--phone-label, 12px); background: var(--danger-surface); border-radius: 6px; padding: 12px; }
  @media (max-width: 600px) {
    .login-page { padding: max(20px, env(safe-area-inset-top)) 20px max(20px, env(safe-area-inset-bottom)); }
    .login-main { padding: 36px 0; }
    .back-link { font-size: var(--phone-caption, 11px); }
  }
</style>
