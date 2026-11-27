// Keep confirmations above native modal dialogs and inside their accessible tree.
export function toastLayer(anchor) {
  const node = anchor.firstElementChild;
  const supportsPopover = typeof node.showPopover === 'function';
  if (supportsPopover) node.setAttribute('popover', 'manual');
  function place() {
    const dialogs = [...document.querySelectorAll('dialog[open]')];
    const parent = dialogs.at(-1) ?? anchor;
    if (!parent || !node.isConnected) return;
    if (node.parentNode !== parent) {
      if (supportsPopover) node.hidePopover();
      parent.append(node);
    }
    if (supportsPopover && !node.matches(':popover-open')) node.showPopover();
  }
  place();
  const observer = new MutationObserver(place);
  observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] });
  return () => {
    observer.disconnect();
    if (supportsPopover) node.hidePopover();
    anchor.append(node);
  };
}
