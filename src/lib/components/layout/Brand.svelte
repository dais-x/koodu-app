<script>
  import { base } from '$app/paths';
  let { compact = false, small = false } = $props();
</script>

<div class={['brand', { small, compact }]}>
  <span class="mark"><img src={`${base}/logo.webp?v=2`} width="160" height="160" decoding="async" fetchpriority="high" alt={compact ? 'Koodu' : ''} /></span>
  {#if !compact}<div class="wordmark-copy"><span class="wordmark brand-name" lang="ml">കൂട്</span>{#if !small}<span class="english-wordmark" lang="en"><span class="brand-rule" aria-hidden="true"></span><span class="english-name">koodu<span class="brand-period">.</span></span></span>{/if}</div>{/if}
</div>

<style>
  .brand { --logo-size: 56px; display: flex; gap: 10px; align-items: center; width: fit-content; }
  .mark { display: grid; place-items: center; width: var(--logo-size); height: var(--logo-size); flex-shrink: 0; }
  .mark img { display: block; width: 100%; height: 100%; object-fit: contain; }
  .wordmark-copy { display: grid; align-content: center; gap: 2px; padding-bottom: 2px; }
  .wordmark { display: block; font-size: 26px; font-weight: 600; color: var(--forest); letter-spacing: normal; line-height: 1.35; }
  .english-wordmark { display: flex; align-items: center; gap: 7px; width: fit-content; }
  .brand-rule { width: 10px; height: 1px; background: var(--forest); opacity: .45; }
  .english-name { color: var(--forest); font-size: var(--phone-caption, 11px); font-weight: 650; letter-spacing: 1px; line-height: 1; }
  .brand-period { color: var(--brand-period); font-size: 17px; font-weight: 700; letter-spacing: 0; line-height: 0; }
  .small { --logo-size: 40px; gap: 6px; }
  .compact { --logo-size: 40px; }
  .small .wordmark { font-size: 21px; }
  .small .wordmark-copy { gap: 0; padding-bottom: 0; }
</style>
