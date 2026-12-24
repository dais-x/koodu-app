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
  import { contactOptions } from '$lib/utils/people.js';
  import { formatPaise, formatWeight } from '$lib/utils/format.js';
  let { onnotify = () => {}, onsaved = () => {} } = $props();
  const demo = getFarmDemo();
  const uid = $props.id();
  let open = $state(false);
  let editingId = $state('');
  let date = $state('');
  let contactId = $state('');
  let contactName = $state('');
  let contactDetails = $state('');
  let contactGpayLast4 = $state('');

  // Regular pigs
  let pigCountInput = $state(undefined);
  let pigWeights = $state([]);
  let discountKg = $state(undefined);
  let pricePerKg = $state(undefined);

  // Piglets
  let showPiglets = $state(false);
  let pigletCountInput = $state(undefined);
  let pigletWeights = $state([]);
  let pigletDiscountKg = $state(undefined);
  let pigletPricePerKg = $state(undefined);

  // Damaged pigs
  let showDamaged = $state(false);
  let damagedCountInput = $state(undefined);
  let damagedWeights = $state([]);
  let damagedDiscountKg = $state(undefined);
  let damagedPricePerKg = $state(undefined);

  let receivedOverride = $state(undefined);
  let paymentModeId = $state('');
  let notes = $state('');
  let noteOpen = $state(false);
  let errors = $state({});

  let existing = $derived(demo.sales.find(sale => sale.id === editingId));
  let customerOptions = $derived(contactOptions(demo.contacts, existing?.contactId));
  let paymentOptions = $derived(demo.masters.payments.filter(mode => mode.active).map(mode => ({ value: mode.id, label: mode.name })));

  // Regular pigs derived
  let pigCount = $derived(parsePigCount(pigCountInput));
  let activePigWeights = $derived(pigCount ? Array.from({ length: pigCount }, (_, index) => pigWeights[index]) : []);
  let pigWeightSummary = $derived(sumPigWeightsHundredths(activePigWeights));
  let weightKg = $derived(pigWeightSummary.totalHundredths === null ? null : pigWeightSummary.totalHundredths / 100);
  let enteredDiscountKg = $derived(discountKg === '' || discountKg === null || discountKg === undefined ? 0 : discountKg);
  let discountHundredths = $derived(toHundredths(enteredDiscountKg));
  let payableWeightKg = $derived(pigWeightSummary.complete && weightKg !== null ? netWeightKg(weightKg, enteredDiscountKg) : null);
  let pigsTotalPaise = $derived(pigWeightSummary.complete && weightKg !== null ? saleTotalPaise(weightKg, pricePerKg, enteredDiscountKg) : null);

  // Piglets derived
  let pigletCount = $derived(showPiglets ? parsePigCount(pigletCountInput) : null);
  let activePigletWeights = $derived(pigletCount ? Array.from({ length: pigletCount }, (_, index) => pigletWeights[index]) : []);
  let pigletWeightSummary = $derived(sumPigWeightsHundredths(activePigletWeights));
  let pigletWeightKg = $derived(pigletWeightSummary.totalHundredths === null ? null : pigletWeightSummary.totalHundredths / 100);
  let enteredPigletDiscountKg = $derived(pigletDiscountKg === '' || pigletDiscountKg === null || pigletDiscountKg === undefined ? 0 : pigletDiscountKg);
  let pigletPayableWeightKg = $derived(pigletWeightSummary.complete && pigletWeightKg !== null ? netWeightKg(pigletWeightKg, enteredPigletDiscountKg) : null);
  let pigletsTotalPaise = $derived(pigletWeightSummary.complete && pigletWeightKg !== null ? saleTotalPaise(pigletWeightKg, pigletPricePerKg, enteredPigletDiscountKg) : null);

  // Damaged pigs derived
  let damagedCount = $derived(showDamaged ? parsePigCount(damagedCountInput) : null);
  let activeDamagedWeights = $derived(damagedCount ? Array.from({ length: damagedCount }, (_, index) => damagedWeights[index]) : []);
  let damagedWeightSummary = $derived(sumPigWeightsHundredths(activeDamagedWeights));
  let damagedWeightKg = $derived(damagedWeightSummary.totalHundredths === null ? null : damagedWeightSummary.totalHundredths / 100);
  let enteredDamagedDiscountKg = $derived(damagedDiscountKg === '' || damagedDiscountKg === null || damagedDiscountKg === undefined ? 0 : damagedDiscountKg);
  let damagedPayableWeightKg = $derived(damagedWeightSummary.complete && damagedWeightKg !== null ? netWeightKg(damagedWeightKg, enteredDamagedDiscountKg) : null);
  let damagedTotalPaise = $derived(damagedWeightSummary.complete && damagedWeightKg !== null ? saleTotalPaise(damagedWeightKg, damagedPricePerKg, enteredDamagedDiscountKg) : null);

  let totalPaise = $derived.by(() => {
    const hasPigs = pigCountInput !== undefined && pigCountInput !== '' && Number(pigCountInput) > 0;
    const hasPiglets = showPiglets && pigletCountInput !== undefined && pigletCountInput !== '' && Number(pigletCountInput) > 0;
    const hasDamaged = showDamaged && damagedCountInput !== undefined && damagedCountInput !== '' && Number(damagedCountInput) > 0;
    if (!hasPigs && !hasPiglets && !hasDamaged) return null;
    if (hasPigs && pigsTotalPaise === null) return null;
    if (hasPiglets && pigletsTotalPaise === null) return null;
    if (hasDamaged && damagedTotalPaise === null) return null;
    return (hasPigs ? pigsTotalPaise : 0) + (hasPiglets ? pigletsTotalPaise : 0) + (hasDamaged ? damagedTotalPaise : 0);
  });

  let amountReceived = $derived(editingId ? 0 : receivedOverride ?? (totalPaise ?? 0) / 100);
  let receivedPaise = $derived(existing ? saleBalance(existing, demo.salePayments).receivedPaise : toHundredths(amountReceived ?? 0) ?? 0);
  let duePaise = $derived(totalPaise === null ? null : totalPaise - receivedPaise);

  function updatePigCount(value) {
    pigCountInput = value;
    if (errors.pigCount || errors.weightKg || errors.pigWeights) errors = { ...errors, pigCount: '', weightKg: '', pigWeights: [] };
  }
  function updatePigWeight(index, value) {
    const next = pigWeights.slice(); next[index] = value === '' ? undefined : value; pigWeights = next;
    if (errors.pigWeights?.[index] || errors.weightKg || errors.discountKg || errors.total) {
      const nextErr = Array.isArray(errors.pigWeights) ? errors.pigWeights.slice() : []; nextErr[index] = '';
      errors = { ...errors, pigWeights: nextErr, weightKg: '', discountKg: '', total: '' };
    }
  }
  function updatePigletWeight(index, value) {
    const next = pigletWeights.slice(); next[index] = value === '' ? undefined : value; pigletWeights = next;
    if (errors.pigletWeights?.[index] || errors.pigletWeightKg || errors.pigletDiscountKg) {
      const nextErr = Array.isArray(errors.pigletWeights) ? errors.pigletWeights.slice() : []; nextErr[index] = '';
      errors = { ...errors, pigletWeights: nextErr, pigletWeightKg: '', pigletDiscountKg: '' };
    }
  }
  function updateDamagedWeight(index, value) {
    const next = damagedWeights.slice(); next[index] = value === '' ? undefined : value; damagedWeights = next;
    if (errors.damagedWeights?.[index] || errors.damagedWeightKg || errors.damagedDiscountKg) {
      const nextErr = Array.isArray(errors.damagedWeights) ? errors.damagedWeights.slice() : []; nextErr[index] = '';
      errors = { ...errors, damagedWeights: nextErr, damagedWeightKg: '', damagedDiscountKg: '' };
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
    contactId = sale?.contactId ?? '';
    contactName = ''; contactDetails = ''; contactGpayLast4 = '';

    pigCountInput = sale?.pigCount ? sale.pigCount : undefined;
    pigWeights = Array.isArray(sale?.pigWeightsKg) ? sale.pigWeightsKg.slice() : [];
    discountKg = sale?.discountKg ? sale.discountKg : undefined;
    pricePerKg = sale?.ratePaise ? sale.ratePaise / 100 : undefined;

    showPiglets = Boolean(sale?.pigletCount);
    pigletCountInput = sale?.pigletCount ? sale.pigletCount : undefined;
    pigletWeights = Array.isArray(sale?.pigletWeightsKg) ? sale.pigletWeightsKg.slice() : [];
    pigletDiscountKg = sale?.pigletDiscountKg ? sale.pigletDiscountKg : undefined;
    pigletPricePerKg = sale?.pigletRatePaise ? sale.pigletRatePaise / 100 : undefined;

    showDamaged = Boolean(sale?.damagedCount);
    damagedCountInput = sale?.damagedCount ? sale.damagedCount : undefined;
    damagedWeights = Array.isArray(sale?.damagedWeightsKg) ? sale.damagedWeightsKg.slice() : [];
    damagedDiscountKg = sale?.damagedDiscountKg ? sale.damagedDiscountKg : undefined;
    damagedPricePerKg = sale?.damagedRatePaise ? sale.damagedRatePaise / 100 : undefined;

    receivedOverride = undefined; paymentModeId = '';
    notes = sale?.notes ?? ''; noteOpen = Boolean(notes);
    errors = {}; open = true;
  }

  async function save(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const result = await demo.saveSale({
      id: editingId || undefined,
      date,
      contactId,
      contactName,
      contactDetails,
      contactGpayLast4,
      pigCount: pigCountInput,
      pigWeightsKg: pigCount ? activePigWeights : [],
      discountKg: discountKg ?? 0,
      pricePerKg,
      pigletCount: showPiglets ? pigletCountInput : 0,
      pigletWeightsKg: showPiglets && pigletCount ? activePigletWeights : [],
      pigletDiscountKg: showPiglets ? (pigletDiscountKg ?? 0) : 0,
      pigletPricePerKg: showPiglets ? pigletPricePerKg : 0,
      damagedCount: showDamaged ? damagedCountInput : 0,
      damagedWeightsKg: showDamaged && damagedCount ? activeDamagedWeights : [],
      damagedDiscountKg: showDamaged ? (damagedDiscountKg ?? 0) : 0,
      damagedPricePerKg: showDamaged ? damagedPricePerKg : 0,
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

<Modal busy={Boolean(demo.saving)} bind:open title={editingId ? 'Edit sale' : 'New pig sale'} description="Enter counts, individual weights, discounts and rates for pigs, piglets or damaged pigs.">
  <form id={`${uid}-form`} class="sales-form" onsubmit={save} novalidate>
    <Input label="Sale date" type="date" bind:value={date} required lang="en-GB" error={errors.date} />
    <Select label="Customer / F. contact" bind:value={contactId} options={customerOptions} placeholder="Choose a contact" required error={errors.contactId} />
    {#if contactId === 'new'}
      <Input label="Contact name" bind:value={contactName} required maxlength={80} placeholder="e.g. Green Valley Meats" error={errors.contactName} />
      <Input label="GPay last 4 digits (optional)" bind:value={contactGpayLast4} maxlength={4} inputmode="numeric" placeholder="e.g. 4821" error={errors.contactGpayLast4} />
      <Input label="Phone / note (optional)" bind:value={contactDetails} maxlength={500} placeholder="Phone or note" error={errors.contactDetails} />
    {/if}

    <div class="sales-form-section">
      <h3>Pigs</h3>
      <Input label="No. of pigs" type="number" inputmode="numeric" min="0" max={maxSalePigs} step="1" bind:value={() => pigCountInput, updatePigCount} placeholder="e.g. 5" error={errors.pigCount} hint={existing && !existing.pigCount && existing.weightKg ? `Previously recorded total weight: ${formatWeight(existing.weightKg)}. Enter the count and each pig’s weight to update.` : 'Weight fields appear below for each pig.'} />
      {#if pigCount}
        <div class="sales-pig-weights">
          <div class="sales-pig-weights-header"><span>Individual pig weights ({pigCount} {pigCount === 1 ? 'pig' : 'pigs'})</span></div>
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
            <div class="sales-pig-total" aria-live="polite"><span>Total sum</span><strong>{weightKg === null ? '—' : formatWeight(weightKg)}</strong></div>
          </div>
          {#if errors.weightKg}<p class="sales-form-error" role="alert">{errors.weightKg}</p>{/if}
        </div>
      {/if}
      <div class="sales-form-pair">
        <Input label="Discount (kg, optional)" type="number" inputmode="decimal" min="0" step="0.01" bind:value={discountKg} placeholder="0.00" error={errors.discountKg} hint="Subtracted once from total weight." />
        <Input label="Price per kg (₹)" type="number" inputmode="decimal" min="0.01" step="0.01" bind:value={pricePerKg} placeholder="e.g. 240.00" error={errors.pricePerKg} />
      </div>
      <div class="sales-net-field">
        <label for={`${uid}-net-weight`}>Total kg after discount</label>
        <div class="sales-net-control">
          <input id={`${uid}-net-weight`} type="text" readonly value={payableWeightKg === null ? '' : String(payableWeightKg)} placeholder="—" aria-live="polite" />
          <span>kg</span>
        </div>
      </div>
    </div>

    <div class="extra-group-toggles">
      <button type="button" class="toggle-group-btn" onclick={() => { showPiglets = !showPiglets; if (!showPiglets) { pigletCountInput = undefined; pigletWeights = []; pigletDiscountKg = undefined; pigletPricePerKg = undefined; } }}>
        <Icon name={showPiglets ? 'Minus' : 'Plus'} size={14} />{showPiglets ? 'Remove piglets' : 'Add piglets'}
      </button>
      <button type="button" class="toggle-group-btn" onclick={() => { showDamaged = !showDamaged; if (!showDamaged) { damagedCountInput = undefined; damagedWeights = []; damagedDiscountKg = undefined; damagedPricePerKg = undefined; } }}>
        <Icon name={showDamaged ? 'Minus' : 'Plus'} size={14} />{showDamaged ? 'Remove damaged pigs' : 'Add damaged pigs'}
      </button>
    </div>

    {#if showPiglets}
      <div class="sales-form-section">
        <h3>Piglets</h3>
        <Input label="No. of piglets" type="number" inputmode="numeric" min="1" max={maxSalePigs} step="1" bind:value={pigletCountInput} placeholder="e.g. 4" error={errors.pigletCount} />
        {#if pigletCount}
          <div class="sales-pig-weights">
            <div class="sales-pig-weights-header"><span>Individual piglet weights ({pigletCount})</span></div>
            <div class="sales-pig-table">
              <div class="sales-pig-list" aria-label="Piglet weights">
                {#each activePigletWeights as w, index (index)}
                  {@const rowError = errors.pigletWeights?.[index] ?? ''}
                  <div class="sales-pig-row">
                    <label for={`${uid}-piglet-${index}`}>Piglet {index + 1}</label>
                    <div class="sales-pig-input">
                      <input id={`${uid}-piglet-${index}`} type="number" inputmode="decimal" min="0.01" step="0.01" placeholder="0.00" required value={w ?? ''} oninput={event => updatePigletWeight(index, event.currentTarget.value)} aria-label={`Piglet ${index + 1} weight in kg`} aria-invalid={rowError ? 'true' : undefined} />
                      <span class="sales-pig-unit">kg</span>
                    </div>
                    {#if rowError}<span class="sales-pig-error" role="alert">{rowError}</span>{/if}
                  </div>
                {/each}
              </div>
              <div class="sales-pig-total" aria-live="polite"><span>Total sum</span><strong>{pigletWeightKg === null ? '—' : formatWeight(pigletWeightKg)}</strong></div>
            </div>
            {#if errors.pigletWeightKg}<p class="sales-form-error" role="alert">{errors.pigletWeightKg}</p>{/if}
          </div>
        {/if}
        <div class="sales-form-pair">
          <Input label="Piglet discount (kg, optional)" type="number" inputmode="decimal" min="0" step="0.01" bind:value={pigletDiscountKg} placeholder="0.00" error={errors.pigletDiscountKg} />
          <Input label="Piglet price per kg (₹)" type="number" inputmode="decimal" min="0.01" step="0.01" bind:value={pigletPricePerKg} placeholder="e.g. 200.00" error={errors.pigletPricePerKg} />
        </div>
        {#if pigletPayableWeightKg !== null}<p class="sales-hint">Piglets net: <strong>{formatWeight(pigletPayableWeightKg)}</strong> · Subtotal: <strong>{pigletsTotalPaise === null ? '—' : formatPaise(pigletsTotalPaise)}</strong></p>{/if}
      </div>
    {/if}

    {#if showDamaged}
      <div class="sales-form-section">
        <h3>Damaged pigs</h3>
        <Input label="No. of damaged pigs" type="number" inputmode="numeric" min="1" max={maxSalePigs} step="1" bind:value={damagedCountInput} placeholder="e.g. 1" error={errors.damagedCount} />
        {#if damagedCount}
          <div class="sales-pig-weights">
            <div class="sales-pig-weights-header"><span>Individual damaged pig weights ({damagedCount})</span></div>
            <div class="sales-pig-table">
              <div class="sales-pig-list" aria-label="Damaged pig weights">
                {#each activeDamagedWeights as w, index (index)}
                  {@const rowError = errors.damagedWeights?.[index] ?? ''}
                  <div class="sales-pig-row">
                    <label for={`${uid}-damaged-${index}`}>Damaged {index + 1}</label>
                    <div class="sales-pig-input">
                      <input id={`${uid}-damaged-${index}`} type="number" inputmode="decimal" min="0.01" step="0.01" placeholder="0.00" required value={w ?? ''} oninput={event => updateDamagedWeight(index, event.currentTarget.value)} aria-label={`Damaged pig ${index + 1} weight in kg`} aria-invalid={rowError ? 'true' : undefined} />
                      <span class="sales-pig-unit">kg</span>
                    </div>
                    {#if rowError}<span class="sales-pig-error" role="alert">{rowError}</span>{/if}
                  </div>
                {/each}
              </div>
              <div class="sales-pig-total" aria-live="polite"><span>Total sum</span><strong>{damagedWeightKg === null ? '—' : formatWeight(damagedWeightKg)}</strong></div>
            </div>
            {#if errors.damagedWeightKg}<p class="sales-form-error" role="alert">{errors.damagedWeightKg}</p>{/if}
          </div>
        {/if}
        <div class="sales-form-pair">
          <Input label="Damaged discount (kg, optional)" type="number" inputmode="decimal" min="0" step="0.01" bind:value={damagedDiscountKg} placeholder="0.00" error={errors.damagedDiscountKg} />
          <Input label="Damaged price per kg (₹)" type="number" inputmode="decimal" min="0.01" step="0.01" bind:value={damagedPricePerKg} placeholder="e.g. 120.00" error={errors.damagedPricePerKg} />
        </div>
        {#if damagedPayableWeightKg !== null}<p class="sales-hint">Damaged net: <strong>{formatWeight(damagedPayableWeightKg)}</strong> · Subtotal: <strong>{damagedTotalPaise === null ? '—' : formatPaise(damagedTotalPaise)}</strong></p>{/if}
      </div>
    {/if}

    {#if !editingId}
      <div class="sales-form-section">
        <h3>Payment at sale</h3>
        <div>
          <Input label="Amount received (₹, optional)" type="number" inputmode="decimal" min="0" step="0.01" bind:value={() => amountReceived, value => receivedOverride = value ?? 0} error={errors.amountReceived} hint="Defaults to the full sale total. Change it for a partial payment, or enter zero if unpaid." />
          <button type="button" class="full-balance" disabled={!totalPaise} onclick={useFullBalance}>Use full balance</button>
          {#if !totalPaise}<p class="sales-hint">Enter every item’s weight and price per kg to use the full balance.</p>{/if}
        </div>
        {#if Number(amountReceived) > 0}
          <Select label="Payment mode" bind:value={paymentModeId} options={paymentOptions} placeholder="Choose a payment mode" required error={errors.paymentModeId} />
          {#if !paymentOptions.length}<p class="sales-form-error" role="alert">No active payment modes. <a href={resolve('/admin')}>Configure a mode in Farm setup.</a></p>{/if}
          <p class="sales-hint">This initial collection is recorded on the sale date.</p>
        {/if}
      </div>
    {:else}
      <p class="sales-hint">Recorded collections: <strong>{formatPaise(receivedPaise)}</strong>. Add further payments through Record collection in the sale details.</p>
    {/if}

    <div class="sales-calculation" aria-live="polite">
      {#if pigCount}
        <div><span>No. of pigs</span><strong>{pigCount}</strong></div>
        <div><span>Total weight</span><strong>{weightKg === null ? '—' : formatWeight(weightKg)}</strong></div>
        {#if discountHundredths !== null && discountHundredths > 0}<div><span>Discount weight</span><strong>−{formatWeight(discountHundredths / 100)}</strong></div>{/if}
        <div><span>Net billable weight</span><strong>{payableWeightKg === null ? '—' : formatWeight(payableWeightKg)}</strong></div>
      {/if}
      {#if pigletCount}<div><span>Piglets ({pigletCount})</span><strong>{pigletsTotalPaise === null ? '—' : formatPaise(pigletsTotalPaise)}</strong></div>{/if}
      {#if damagedCount}<div><span>Damaged pigs ({damagedCount})</span><strong>{damagedTotalPaise === null ? '—' : formatPaise(damagedTotalPaise)}</strong></div>{/if}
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
  .extra-group-toggles { display: flex; flex-wrap: wrap; gap: 10px; }
  .toggle-group-btn { display: inline-flex; align-items: center; gap: 6px; min-height: 36px; padding: 6px 12px; border: 1px dashed var(--border-strong, var(--border)); border-radius: 7px; background: var(--muted-surface); color: var(--forest); font-size: var(--phone-label, 12px); font-weight: 500; cursor: pointer; }
  .full-balance { border: 0; background: transparent; padding: 8px 0; color: var(--forest); font-size: var(--phone-label, 12px); text-decoration: underline; }
  .full-balance:disabled { color: var(--muted); opacity: .6; }
</style>
