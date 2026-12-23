<script>
  import { resolve } from '$app/paths';
  import { goto } from '$app/navigation';
  import { tick } from 'svelte';
  import { getAccount } from '$lib/stores/account.svelte.js';
  import Input from '$lib/components/ui/Input.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Checkbox from '$lib/components/ui/Checkbox.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  const account = getAccount();
  let mode = $state('signin');
  let email = $state(''); let password = $state(''); let confirmation = $state('');
  let showPassword = $state(false); let errors = $state({}); let error = $state(''); let notice = $state('');
  let effectiveMode = $derived(account.recovering ? 'reset' : mode);
  let title = $derived(effectiveMode === 'signup' ? 'Create your account' : effectiveMode === 'forgot' ? 'Reset your password' : effectiveMode === 'reset' ? 'Choose a new password' : 'Welcome back');

  function choose(next) { mode = next; password = ''; confirmation = ''; errors = {}; error = ''; notice = ''; }
  async function submit(event) {
    event.preventDefault(); if (account.busy) return;
    const form = event.currentTarget; error = ''; notice = ''; errors = {};
    if (effectiveMode !== 'reset' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errors.email = 'Enter a valid email address.';
    if (effectiveMode !== 'forgot' && !password) errors.password = 'Enter your password.';
    if (['signup', 'reset'].includes(effectiveMode) && (password.length < 8 || password.length > 128)) errors.password = 'Use between 8 and 128 characters.';
    if (['signup', 'reset'].includes(effectiveMode) && password !== confirmation) errors.confirmation = 'Passwords don’t match.';
    if (Object.keys(errors).length) { await tick(); form.querySelector('[aria-invalid="true"]')?.focus(); return; }
    const result = effectiveMode === 'forgot' ? await account.requestPasswordReset(email)
      : effectiveMode === 'reset' ? await account.updatePassword(password)
      : effectiveMode === 'signup' ? await account.signUp(email, password)
      : await account.signIn(email, password);
    if (!result.ok) { error = result.error; return; }
    password = ''; confirmation = '';
    if (effectiveMode === 'forgot' || result.confirmation) { notice = result.message; mode = 'signin'; }
    else await goto(resolve('/attendance'), { replaceState: true });
  }
</script>

<section class="account-form" aria-labelledby="account-heading">
  <h1 id="account-heading">{title}</h1>
  <p class="subtitle">{effectiveMode === 'signup' ? 'Start with a private farm workspace.' : effectiveMode === 'forgot' ? 'We’ll email you a link to choose a new password.' : effectiveMode === 'reset' ? 'Use a password you haven’t used here before.' : 'Sign in to your farm management workspace.'}</p>
  <form onsubmit={submit} novalidate>
    {#if effectiveMode !== 'reset'}<Input label="Email" type="email" bind:value={email} autocomplete="username" autocapitalize="none" spellcheck={false} required error={errors.email} disabled={account.busy} placeholder="you@example.com" />{/if}
    {#if effectiveMode !== 'forgot'}
      <Input label={effectiveMode === 'reset' ? 'New password' : 'Password'} type={showPassword ? 'text' : 'password'} bind:value={password} autocomplete={effectiveMode === 'signin' ? 'current-password' : 'new-password'} required error={errors.password} disabled={account.busy} maxlength={128} />
      {#if ['signup', 'reset'].includes(effectiveMode)}<Input label="Confirm password" type={showPassword ? 'text' : 'password'} bind:value={confirmation} autocomplete="new-password" required error={errors.confirmation} disabled={account.busy} maxlength={128} />{/if}
      <Checkbox label="Show password" bind:checked={showPassword} />
    {/if}
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    {#if notice || account.notice}<p class="notice" role="status">{notice || account.notice}</p>{/if}
    <Button type="submit" loading={account.busy}><Icon name={effectiveMode === 'signin' ? 'LogIn' : 'Check'} size={16} />{effectiveMode === 'signup' ? 'Create account' : effectiveMode === 'forgot' ? 'Send reset link' : effectiveMode === 'reset' ? 'Save password' : 'Sign in'}</Button>
  </form>
  {#if effectiveMode === 'signin'}<div class="account-links"><button disabled={account.busy} onclick={() => choose('forgot')}>Forgot password?</button><button disabled={account.busy} onclick={() => choose('signup')}>Create an account</button></div>
  {:else if effectiveMode !== 'reset'}<div class="account-links"><button disabled={account.busy} onclick={() => choose('signin')}>Back to sign in</button></div>{/if}
</section>

<style>
  h1 { font-size: 24px; letter-spacing: -.6px; }
  .subtitle { color: var(--muted); margin-top: 8px; margin-bottom: 26px; font-size: var(--phone-body, 13px); }
  form { display: grid; gap: 18px; }
  form > :global(button) { width: 100%; }
  .error { color: var(--danger); font-size: var(--phone-label, 12px); background: var(--danger-surface); border-radius: 6px; padding: 12px; }
  .notice { color: var(--forest); font-size: var(--phone-label, 12px); background: var(--muted-surface); border-radius: 6px; padding: 12px; }
  .account-links { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
  .account-links button { border: 0; background: transparent; color: var(--forest); min-height: 44px; font-size: var(--phone-label, 12px); padding: 6px 0; }
  .account-links button:hover { text-decoration: underline; }
</style>
