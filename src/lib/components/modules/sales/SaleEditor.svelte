<script>
  import { resolve } from '$app/paths';
  import { tick } from 'svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import Input from '$lib/components/ui/Input.svelte';
  import Select from '$lib/components/ui/Select.svelte';
  import Textarea from '$lib/components/ui/Textarea.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import Modal from '$lib/components/ui/Modal.svelte';
  import { getFarmDemo } from '$lib/stores/context.js';
  import { localDateKey } from '$lib/utils/attendance.js';
  import { saleTotalPaise, toHundredths, saleBalance, parsePigCount, sumPigWeightsHundredths, netWeightKg, maxSalePigs } from '$lib/utils/sales.js';
  import { dealPartyOptions } from '$lib/utils/people.js';
  import { formatPaise, formatWeight } from '$lib/utils/format.js';
  let { onnotify = () => {}, onsaved = () => {} } = $props();
  const demo = getFarmDemo();
  const uid = $props.id();
  let open = $state(false);
  let editingId = $state('');
  let date = $state('');
  let customerId = $state('');
  let customerName = $state('');
  let customerContact = $state('');
  let pigCountInput = $state(undefined);
  let pigWeights = $state([]);
  let discountKg = $state(undefined);
  let pricePerKg = $state(undefined);
  let receivedOverride = $state(undefined);
  let paymentModeId = $state('');
  let notes = $state('');
  let noteOpen = $state(false);
  let errors = $state({});
  let existing = $derived(demo.sales.find(sale => sale.id === editingId));
  let customerOptions = $derived(dealPartyOptions(demo, 'customer'));
  let paymentOptions = $derived(demo.masters.payments.filter(mode => mode.active).map(mode => ({ value: mode.id, label: mode.name })));
  let pigCount = $derived(parsePigCount(pigCountInput));
  let activePigWeights = $derived(pigCount ? Array.from({ length: pigCount }, (_, index) => pigWeights[index]) : []);
  let pigWeightSummary = $derived(sumPigWeightsHundredths(activePigWeights));
  let weightKg = $derived(pigWeightSummary.totalHundredths === null ? null : pigWeightSummary.totalHundredths / 100);
  let enteredDiscountKg = $derived(discountKg === '' || discountKg === null || discountKg === undefined ? 0 : discountKg);
  let discountHundredths = $derived(toHundredths(enteredDiscountKg));
  let payableWeightKg = $derived(pigWeightSummary.complete && weightKg !== null ? netWeightKg(weightKg, enteredDiscountKg) : null);
  let totalPaise = $derived(pigWeightSummary.complete && weightKg !== null ? saleTotalPaise(weightKg, pricePerKg, enteredDiscountKg) : null);
  let amountReceived = $derived(editingId ? 0 : receivedOverride ?? (totalPaise ?? 0) / 100);
  let receivedPaise = $derived(existing ? saleBalance(existing, demo.salePayments).receivedPaise : toHundredths(amountReceived ?? 0) ?? 0);
  let duePaise = $derived(totalPaise === null ? null : totalPaise - receivedPaise);

  function updatePigCount(value) {
    pigCountInput = value;
    if (errors.pigCount || errors.weightKg || errors.pigWeights) {
      errors = { ...errors, pigCount: '', weightKg: '', pigWeights: [] };
    }
  }

  function updatePigWeight(index, value) {
    const next = pigWeights.slice();
    next[index] = value === '' ? undefined : value;
    pigWeights = next;
    if (errors.pigWeights?.[index] || errors.weightKg || errors.discountKg || errors.total) {
      const nextPigErrors = Array.isArray(errors.pigWeights) ? errors.pigWeights.slice() : [];
      nextPigErrors[index] = '';
      errors = { ...errors, pigWeights: nextPigErrors, weightKg: '', discountKg: '', total: '' };
    }
  }

  function useFullBalance() {
    if (!totalPaise) return;
    receivedOverride = undefined;
    errors = { ...errors, amountReceived: '' };
  }

  export function show(id = '') {
    const sale = demo.sales.find(item => item.id === id);
    if (id && !sale) { onnotify('This sale is no longer available.', 'error'); return; }
    editingId = sale?.id ?? '';
    date = sale?.date ?? localDateKey();
    customerId = sale?.customerId ?? '';
    customerName = ''; customerContact = '';
    pigCountInput = sale?.pigCount ?? undefined;
    pigWeights = Array.isArray(sale?.pigWeightsKg) ? sale.pigWeightsKg.slice() : [];
    discountKg = sale?.discountKg ? sale.discountKg : undefined;
    pricePerKg = sale ? sale.ratePaise / 100 : undefined;
    receivedOverride = undefined; paymentModeId = '';
    notes = sale?.notes ?? ''; noteOpen = Boolean(notes);
    errors = {}; open = true;
  }

  async function save(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const isPartyRef = customerId.startsWith('party:');
    const result = await demo.saveSale({
      id: editingId || undefined,
      date,
      customerId: isPartyRef ? 'new' : customerId,
      customerName: isPartyRef ? customerId.slice(6) : customerName,
      customerContact: isPartyRef ? '' : customerContact,
      pigCount: pigCountInput,
      pigWeightsKg: pigCount ? activePigWeights : [],
      discountKg: discountKg ?? 0,
      pricePerKg,
      amountReceived,
      paymentModeId,
      notes
    });
    if (!result.ok) { errors = result.errors; await tick(); form.querySelector('[aria-invalid="true"], [role="alert"]')?.focus(); return; }
    open = false;
    onnotify(`${result.record.code} ${editingId ? 'updated' : 'added'}.`);
    await tick();
    onsaved(result.record.id);
  }
</script>

<Modal busy={Boolean(demo.saving)} bind:open title={editingId ? 'Edit sale' : 'New pig sale'} description="Enter the number of pigs, each pig’s weight, any discount kg and the price per kilogram.">
  <form id={`${uid}-form`} class="sales-form" onsubmit={save} novalidate>
    <Input label="Sale date" type="date" bind:value={date} required lang="en-GB" error={errors.date} />
    <Select label="Customer / F. contact" bind:value={customerId} options={customerOptions} placeholder="Choose a contact" required error={errors.customerId} />
    {#if customerId === 'new'}<Input label="Contact name" bind:value={customerName} required maxlength={80} placeholder="e.g. F.Green Valley Meats" error={errors.customerName} /><Input label="Phone / note (optional)" bind:value={customerContact} maxlength={80} placeholder="Phone or note" error={errors.customerContact} />{/if}
    <Input label="No. of pigs" type="number" inputmode="numeric" min="1" max={maxSalePigs} step="1" bind:value={() => pigCountInput, updatePigCount} placeholder="e.g. 5" required error={errors.pigCount} hint={existing && !existing.pigCount ? `Previously recorded total weight: ${formatWeight(existing.weightKg)}. Enter the count and each pig’s weight to update.` : 'Weight fields appear below for each pig.'} />
    {#if pigCount}
      <div class="sales-pig-weights">
        <div class="sales-pig-weights-header">
          <span>Individual pig weights ({pigCount} {pigCount === 1 ? 'pig' : 'pigs'})</span>
        </div>
        <div class="sales-pig-table">
          <div class="sales-pig-list" aria-label="Pig weights">
            {#each activePigWeights as pigWeight, index (index)}
              {@const rowError = errors.pigWeights?.[index] ?? ''}
              <div class="sales-pig-row">
                <label for={`${uid}-pig-${index}`}>Pig {index + 1}</label>
                <div class="sales-pig-input">
                  <input id={`${uid}-pig-${index}`} type="number" inputmode="decimal" min="0.01" step="0.01" placeholder="0.00" required value={pigWeight ?? ''} oninput={event => updatePigWeight(index, event.currentTarget.value)} aria-label={`Pig ${index + 1} weight in kg`} aria-invalid={rowError ? 'true' : undefined} />
                  <span class="sales-pig-unit">kg</span>
                </div>
                {#if rowError}<span class="sales-pig-error" role="alert">{rowError}</span>{/if}
              </div>
            {/each}
          </div>
          <div class="sales-pig-total" aria-live="polite">
            <span>Total sum</span>
            <strong>{weightKg === null ? '—' : formatWeight(weightKg)}</strong>
          </div>
        </div>
        {#if errors.weightKg}<p class="sales-form-error" role="alert">{errors.weightKg}</p>{/if}
      </div>
    {/if}
    <div class="sales-form-pair"><Input label="Discount (kg, optional)" type="number" inputmode="decimal" min="0" step="0.01" bind:value={discountKg} placeholder="0.00" error={errors.discountKg} hint="Subtracted once from total weight." /><Input label="Price per kg (₹)" type="number" inputmode="decimal" min="0.01" step="0.01" bind:value={pricePerKg} placeholder="e.g. 240.00" required error={errors.pricePerKg} /></div>
    <div class="sales-net-field">
      <label for={`${uid}-net-weight`}>Total kg after discount</label>
      <div class="sales-net-control">
        <input id={`${uid}-net-weight`} type="text" readonly value={payableWeightKg === null ? '' : String(payableWeightKg)} placeholder="—" aria-live="polite" />
        <span>kg</span>
      </div>
    </div>
    {#if !editingId}<div class="sales-form-section"><h3>Payment at sale</h3><div><Input label="Amount received (₹, optional)" type="number" inputmode="decimal" min="0" step="0.01" bind:value={() => amountReceived, value => receivedOverride = value ?? 0} error={errors.amountReceived} hint="Defaults to the full sale total. Change it for a partial payment, or enter zero if unpaid." /><button type="button" class="full-balance" disabled={!totalPaise} onclick={useFullBalance}>Use full balance</button>{#if !totalPaise}<p class="sales-hint">Enter every pig’s weight and price per kg to use the full balance.</p>{/if}</div>{#if Number(amountReceived) > 0}<Select label="Payment mode" bind:value={paymentModeId} options={paymentOptions} placeholder="Choose a payment mode" required error={errors.paymentModeId} />{#if !paymentOptions.length}<p class="sales-form-error" role="alert">No active payment modes. <a href={resolve('/admin')}>Configure a mode in Farm setup.</a></p>{/if}<p class="sales-hint">This initial collection is recorded on the sale date.</p>{/if}</div>{:else}<p class="sales-hint">Recorded collections: <strong>{formatPaise(receivedPaise)}</strong>. Add further payments through Record collection in the sale details.</p>{/if}
    <div class="sales-calculation" aria-live="polite">
      <div><span>No. of pigs</span><strong>{pigCount ?? '—'}</strong></div>
      <div><span>Total weight</span><strong>{weightKg === null ? '—' : formatWeight(weightKg)}</strong></div>
      {#if discountHundredths !== null && discountHundredths > 0}<div><span>Discount weight</span><strong>−{formatWeight(discountHundredths / 100)}</strong></div>{/if}
      <div><span>Net billable weight</span><strong>{payableWeightKg === null ? '—' : formatWeight(payableWeightKg)}</strong></div>
      <div><span>Sale total</span><strong>{totalPaise === null ? '—' : formatPaise(totalPaise)}</strong></div>
      <div><span>Amount received</span><strong>{formatPaise(receivedPaise)}</strong></div>
      <div class="balance"><span>Remaining balance</span><strong>{duePaise === null ? '—' : formatPaise(duePaise)}</strong></div>
    </div>
    {#if errors.total || errors.record}<p class="sales-form-error" role="alert" tabindex="-1">{errors.total || errors.record}</p>{/if}
    <details bind:open={noteOpen}><summary>Sale note (optional)</summary><Textarea label="Sale note" bind:value={notes} maxlength={500} placeholder="A brief note about this sale…" error={errors.notes} /></details>
  </form>
  {#snippet footer()}<Button disabled={Boolean(demo.saving)} variant="outline" onclick={() => open = false}>Cancel</Button><Button loading={Boolean(demo.saving)} disabled={demo.canWrite === false} type="submit" form={`${uid}-form`}><Icon name="Check" size={15} />{editingId ? 'Save changes' : 'Save sale'}</Button>{/snippet}
</Modal>

<style>
  .full-balance { border: 0; background: transparent; padding: 8px 0; color: var(--forest); font-size: var(--phone-label, 12px); text-decoration: underline; }
  .full-balance:disabled { color: var(--muted); opacity: .6; }
</style>
