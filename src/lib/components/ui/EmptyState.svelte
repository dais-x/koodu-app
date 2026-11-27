<script>
  import Icon from '$lib/components/ui/Icon.svelte';
  let { title = 'Nothing here yet', description = 'Records will appear here when available.', children } = $props();
</script>

<div class="empty"><span class="icon"><Icon name="Inbox" size={23} strokeWidth={1.5} /></span><h3>{title}</h3><p>{description}</p>{@render children?.()}</div>

<style>
  .empty { display: grid; justify-items: center; text-align: center; padding: 32px 18px; gap: 10px; }
  .icon { display: grid; place-items: center; width: 46px; height: 46px; background: var(--sage); color: var(--forest); border-radius: 12px; margin-bottom: 2px; }
  p { color: var(--muted); max-width: 290px; font-size: var(--phone-label, 12px); }
</style>
