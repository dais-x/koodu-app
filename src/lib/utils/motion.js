// Lightweight no-op attachment stubs; visual motion is handled with GPU-composited CSS
// so route switches and large tables never pay GSAP/MutationObserver/ScrollTrigger overhead.
const noopAttachment = () => () => {};

export function workspaceMotion(_route) {
  return noopAttachment;
}

export function enterMotion(_node) {
  return () => {};
}

export function dialogMotion(_node) {
  return () => {};
}

export function controlMotion(_node) {
  return () => {};
}

export function selectionMotion(_node) {
  return () => {};
}
