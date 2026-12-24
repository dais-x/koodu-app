<script>
  import { setFarmDemo } from '$lib/stores/context.js';
  import { Appearance, setAppearance } from '$lib/stores/appearance.svelte.js';
  import { FarmDemo } from '$lib/stores/farm-demo.svelte.js';
  import EmployeeProfile from '$lib/components/modules/admin/EmployeeProfile.svelte';
  import ContactProfile from '$lib/components/modules/admin/ContactProfile.svelte';
  let { employeeId = 'driver-arun', contactId = '', onback = () => {}, onnotify = () => {} } = $props();
  const demo = new FarmDemo();
  demo.initializeFleet('2026-11-27');
  setFarmDemo(demo);
  setAppearance(new Appearance());
</script>

{#if contactId}
  <ContactProfile {contactId} {onback} {onnotify} />
{:else}
  <EmployeeProfile {employeeId} {onback} {onnotify} />
{/if}
