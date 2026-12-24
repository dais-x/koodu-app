<script>
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import '$lib/styles/admin.css';
  import Toast from '$lib/components/ui/Toast.svelte';
  import MasterDataPanel from '$lib/components/modules/admin/MasterDataPanel.svelte';
  import FleetPanel from '$lib/components/modules/admin/FleetPanel.svelte';
  import EmployeePanel from '$lib/components/modules/admin/EmployeePanel.svelte';
  import FinancePanel from '$lib/components/modules/admin/FinancePanel.svelte';
  import AadharPanel from '$lib/components/modules/admin/AadharPanel.svelte';
  import SegmentedControl from '$lib/components/ui/SegmentedControl.svelte';
  import { masterSections } from '$lib/mock/admin.js';
  import { tabMotion } from '$lib/utils/motion.js';
  let selected = $state('tasks');
  let personId = $state('');
  let contactId = $state('');
  let notice = $state('');
  let noticeTone = $state('success');
  let section = $derived(masterSections.find(item => item.id === selected));
  const sectionOptions = masterSections.map(item => ({ value: item.id, label: item.label, icon: item.icon }));
  onMount(() => {
    const sectionId = page.url.searchParams.get('section');
    const requestedPerson = page.url.searchParams.get('person') ?? '';
    const requestedContact = page.url.searchParams.get('contact') ?? '';
    if (masterSections.some(item => item.id === sectionId)) selected = sectionId;
    else if (requestedContact) selected = 'finance';
    else if (requestedPerson) selected = 'employees';
    if (requestedPerson && selected === 'employees') personId = requestedPerson;
    if (requestedContact && selected === 'finance') contactId = requestedContact;
  });
  $effect(() => {
    const requestedPerson = page.url.searchParams.get('person') ?? '';
    const requestedContact = page.url.searchParams.get('contact') ?? '';
    if (requestedPerson !== personId) personId = requestedPerson;
    if (requestedContact !== contactId) contactId = requestedContact;
  });
  function openPerson(id) { if (id) { selected = 'employees'; void goto(resolve(`/admin?section=employees&person=${encodeURIComponent(id)}`), { noScroll: true, keepFocus: true }); } }
  function closePerson() { void goto(resolve('/admin?section=employees'), { replaceState: true, noScroll: true, keepFocus: true }); }
  function openContact(id) { if (id) { selected = 'finance'; void goto(resolve(`/admin?section=finance&contact=${encodeURIComponent(id)}`), { noScroll: true, keepFocus: true }); } }
  function closeContact() { void goto(resolve('/admin?section=finance'), { replaceState: true, noScroll: true, keepFocus: true }); }

  let notificationSequence = $state(0);
  function notify(message, tone = 'success') { notificationSequence += 1; notice = message; noticeTone = tone; }
</script>

<svelte:head><title>Setup · Koodu</title><meta name="description" content="Manage workers, F. contacts, vehicles, tasks and Aadhar details in Koodu." /></svelte:head>

<div class="admin-heading"><div><h1>Setup</h1><p class="muted">People, F. contacts, vehicles, and lists.</p></div></div>

<div class="section-selector"><SegmentedControl bind:value={selected} options={sectionOptions} label="Choose farm setup section" mobileColumns={2} /></div>

{#key selected}
  <div {@attach tabMotion(selected)}>
    {#if selected === 'employees'}<EmployeePanel {personId} onopenperson={openPerson} oncloseperson={closePerson} onnotify={notify} />
    {:else if selected === 'finance'}<FinancePanel {contactId} onopencontact={openContact} onclosecontact={closeContact} onnotify={notify} />
    {:else if selected === 'aadhar'}<AadharPanel onnotify={notify} />
    {:else if selected === 'fleet'}<FleetPanel onnotify={notify} />
    {:else}<MasterDataPanel {section} onnotify={notify} />{/if}
  </div>
{/key}

<Toast sequence={notificationSequence} message={notice} tone={noticeTone} ondismiss={() => notice = ''} />

<style>
  .admin-heading { display: flex; align-items: center; justify-content: space-between; gap: 24px; margin-bottom: 28px; }
  .admin-heading .muted { font-size: var(--phone-body, 13px); margin-top: 10px; }
  .section-selector { margin-bottom: 22px; overflow-x: auto; }
  @media (min-width: 761px) and (max-width: 1350px) { .section-selector :global(.segmented) { display: grid; width: 100%; grid-template-columns: repeat(4, minmax(0, 1fr)); } }
  @media (max-width: 1150px) { .admin-heading { flex-wrap: wrap; } }
  @media (max-width: 600px) {
    .admin-heading { align-items: flex-start; flex-direction: column; gap: 18px; }
  }
</style>
