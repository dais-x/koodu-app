<script>
  import { getFarmDemo } from '$lib/stores/context.js';
  import { availableAdvances, advanceFunding } from '$lib/utils/report.js';
  import { formatPaise } from '$lib/utils/format.js';
  import { toHundredths } from '$lib/utils/sales.js';
  import Select from '$lib/components/ui/Select.svelte';
  import Input from '$lib/components/ui/Input.svelte';
  let { amount, date, advanceId = $bindable(''), advanceAmount = $bindable(undefined), errors = {}, onchoose = () => {} } = $props();
  const farm = getFarmDemo();
  let available = $derived(availableAdvances(farm).filter(item => item.availablePaise > 0 || item.id === advanceId));
  let options = $derived([{ value: '', label: 'New payment' }, ...available.map(item => ({ value: item.id, label: `${item.partyName} · ${item.purpose} · ${formatPaise(item.availablePaise)} available` }))]);
  let funding = $derived(advanceFunding({ advanceId, advanceAmount, date }, farm, amount));
  let payment = $derived(toHundredths(amount) ?? 0);
</script>

{#if available.length}
  <div class="funding-choice">
    <Select label="Payment source" bind:value={advanceId} {options} onchange={event => { advanceAmount = undefined; onchoose(event.currentTarget.value); }} error={errors.advanceId} />
    {#if advanceId}
      <div class="funding-summary" aria-live="polite"><strong>{formatPaise(funding.amountPaise)} from advance</strong><span>{formatPaise(Math.max(0, payment - funding.amountPaise))} as a new payment</span></div>
      <details open={Boolean(errors.advanceAmount)}><summary>Adjust amount from advance</summary><Input label="Use from advance (₹)" type="number" min="0.01" step="0.01" bind:value={advanceAmount} placeholder={(funding.amountPaise / 100).toFixed(2)} error={errors.advanceAmount} /></details>
      <p>Already given money is used first. The advance balance updates when you save.</p>
    {/if}
  </div>
{/if}

<style>
  .funding-choice { display: grid; gap: 10px; }
  .funding-summary { display: grid; gap: 5px; padding: 12px; background: var(--sage); border: 1px solid var(--border); border-radius: 7px; font-size: var(--phone-label, 12px); }
  .funding-summary strong { font-weight: 500; } .funding-summary span, p { color: var(--muted); font-size: var(--phone-caption, 11px); line-height: 1.7; }
  summary { cursor: pointer; color: var(--muted); font-size: var(--phone-caption, 11px); min-height: 44px; padding: 12px 0; }
</style>
