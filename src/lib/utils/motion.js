import { gsap } from 'gsap';

// Configure shared defaults once at module level (gsap-core).
// Core GSAP only — no ScrollTrigger or heavy plugins so route switches stay fast on low-RAM tablets.
gsap.defaults({
  duration: 0.24,
  ease: 'power2.out'
});

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const COMPACT_QUERY = '(max-width: 600px)';
const MAX_STAGGER_ITEMS = 6;
const MAX_STAGGER_TOTAL = 0.14;

/**
 * Collect up to MAX_STAGGER_ITEMS visible top-level blocks for entrance choreography.
 * Never targets individual table rows or hidden dialogs so large data tables stay instant.
 */
function getEntranceTargets(root) {
  const selector = ':scope > :not(dialog):not(.sr-only):not([hidden]):not(.table-report-printable)';
  const direct = gsap.utils.toArray(selector, root).filter((el) => el instanceof HTMLElement);
  const candidates =
    direct.length === 1 && direct[0].children.length > 1
      ? gsap.utils.toArray(selector, direct[0]).filter((el) => el instanceof HTMLElement)
      : direct;
  return candidates.slice(0, MAX_STAGGER_ITEMS);
}

/**
 * Route-switch entrance attachment for AppShell <main>.
 * Re-runs cleanly via Svelte 5 {@attach} when `route` changes, reverting prior tweens first.
 */
export function workspaceMotion(route) {
  return (node) => {
    void route;
    if (!node) return () => {};
    const mm = gsap.matchMedia();
    mm.add(
      {
        reduceMotion: REDUCED_MOTION_QUERY,
        isCompact: COMPACT_QUERY
      },
      (context) => {
        const { reduceMotion, isCompact } = context.conditions;
        if (reduceMotion) return;
        const targets = getEntranceTargets(node);
        if (!targets.length) return;
        const distance = isCompact ? 8 : 12;
        const step = targets.length > 1 ? Math.min(0.04, MAX_STAGGER_TOTAL / (targets.length - 1)) : 0;
        const tl = gsap.timeline({
          defaults: {
            duration: 0.22,
            ease: 'power2.out'
          }
        });
        tl.from(targets, {
          y: distance,
          opacity: 0,
          stagger: step,
          overwrite: 'auto',
          clearProps: 'transform,opacity'
        });
      },
      node
    );
    return () => mm.revert();
  };
}

/**
 * Sequenced entrance for focused standalone surfaces (e.g. login page).
 */
export function enterMotion(node) {
  if (!node) return () => {};
  const mm = gsap.matchMedia();
  mm.add(
    { reduceMotion: REDUCED_MOTION_QUERY },
    (context) => {
      if (context.conditions.reduceMotion) return;
      const targets = getEntranceTargets(node);
      if (!targets.length) return;
      const tl = gsap.timeline({
        defaults: { duration: 0.26, ease: 'power2.out' }
      });
      tl.from(targets, {
        y: 12,
        opacity: 0,
        stagger: 0.045,
        overwrite: 'auto',
        clearProps: 'transform,opacity'
      });
    },
    node
  );
  return () => mm.revert();
}

/**
 * Play entrance animation for a native <dialog> modal when opened from reactive state.
 * Avoids MutationObserver on [open]; callers invoke this only on actual open transitions.
 */
export function dialogMotion(node) {
  if (!node) return () => {};
  const mm = gsap.matchMedia();
  mm.add(
    {
      reduceMotion: REDUCED_MOTION_QUERY,
      isCompact: COMPACT_QUERY
    },
    (context) => {
      const { reduceMotion, isCompact } = context.conditions;
      if (reduceMotion) return;
      gsap.from(node, {
        y: isCompact ? 28 : 12,
        scale: isCompact ? 1 : 0.985,
        autoAlpha: 0,
        duration: isCompact ? 0.26 : 0.2,
        ease: isCompact ? 'power3.out' : 'power2.out',
        overwrite: 'auto',
        clearProps: 'transform,opacity,visibility'
      });
    },
    node
  );
  return () => mm.revert();
}

/**
 * Slide-in entrance for the mobile/tablet navigation drawer.
 */
export function drawerMotion(node) {
  if (!node) return () => {};
  const mm = gsap.matchMedia();
  mm.add(
    { reduceMotion: REDUCED_MOTION_QUERY },
    (context) => {
      if (context.conditions.reduceMotion) return;
      gsap.from(node, {
        xPercent: -100,
        duration: 0.24,
        ease: 'power3.out',
        overwrite: 'auto',
        clearProps: 'transform'
      });
    },
    node
  );
  return () => mm.revert();
}

/**
 * Toast lifecycle timeline (enter -> optional hold -> exit -> ondismiss).
 * Uses gsap.timeline labels so timing stays synchronized and cleanly cancellable.
 */
export function toastMotion(node, { tone = 'success', ondismiss = () => {} } = {}) {
  if (!node) return { dismiss: ondismiss, revert: () => {} };
  let dismissed = false;
  let tl;
  let exitTween;
  const finish = () => {
    if (dismissed) return;
    dismissed = true;
    ondismiss();
  };
  const mm = gsap.matchMedia();
  mm.add(
    { reduceMotion: REDUCED_MOTION_QUERY },
    (context) => {
      if (context.conditions.reduceMotion) {
        if (tone !== 'error') {
          tl = gsap.delayedCall(3, finish);
        }
        return;
      }
      tl = gsap.timeline({ defaults: { ease: 'power2.out' } });
      tl.addLabel('enter', 0).fromTo(
        node,
        { y: 12, autoAlpha: 0 },
        { y: 0, autoAlpha: 1, duration: 0.22, overwrite: 'auto' },
        'enter'
      );
      if (tone !== 'error') {
        tl.addLabel('exit', '+=2.8').to(
          node,
          { y: 8, autoAlpha: 0, duration: 0.18, ease: 'power2.in', onComplete: finish },
          'exit'
        );
      }
    },
    node
  );
  return {
    dismiss() {
      const prefersReduced =
        typeof window !== 'undefined' && window.matchMedia?.(REDUCED_MOTION_QUERY)?.matches;
      if (prefersReduced) {
        mm.revert();
        finish();
        return;
      }
      tl?.kill();
      exitTween = gsap.to(node, {
        y: 8,
        autoAlpha: 0,
        duration: 0.15,
        ease: 'power2.in',
        overwrite: 'auto',
        onComplete: () => {
          mm.revert();
          finish();
        }
      });
    },
    revert() {
      exitTween?.kill();
      mm.revert();
    }
  };
}

/**
 * Sliding GPU-only active pill for SegmentedControl.
 * Batches DOM geometry reads before issuing a single transform tween (zero layout thrashing).
 */
export function selectionMotion(activeIndex) {
  return (indicator) => {
    if (!indicator) return () => {};
    const container = indicator.parentElement;
    if (!container) return () => {};

    // Read geometry in one pass before writing styles.
    const buttons = gsap.utils.toArray(':scope > button', container);
    const activeButton = buttons[activeIndex];
    if (!activeButton) {
      gsap.set(indicator, { autoAlpha: 0 });
      container.classList.remove('has-indicator');
      return () => {
        container.classList.remove('has-indicator');
      };
    }

    const width = activeButton.offsetWidth;
    const height = activeButton.offsetHeight;
    if (width <= 0 || height <= 0) return () => {};
    const x = activeButton.offsetLeft;
    const y = activeButton.offsetTop;

    container.classList.add('has-indicator');
    const mm = gsap.matchMedia();
    mm.add(
      { reduceMotion: REDUCED_MOTION_QUERY },
      (context) => {
        const reduceMotion = context.conditions.reduceMotion;
        const sizeChanged =
          Math.abs(indicator.offsetWidth - width) > 1 ||
          Math.abs(indicator.offsetHeight - height) > 1;
        if (!indicator.dataset.motionReady || sizeChanged) {
          indicator.style.width = `${width}px`;
          indicator.style.height = `${height}px`;
          if (!indicator.dataset.motionReady) {
            gsap.set(indicator, { x, y, autoAlpha: 1 });
            indicator.dataset.motionReady = '1';
            return;
          }
        }
        gsap.to(indicator, {
          x,
          y,
          autoAlpha: 1,
          duration: reduceMotion ? 0 : 0.22,
          ease: 'power3.out',
          overwrite: 'auto'
        });
      },
      container
    );
    return () => mm.revert();
  };
}

/**
 * Intentionally a no-op: buttons use GPU-composited CSS :hover/:active feedback
 * to avoid creating per-control GSAP matchMedia/MutationObserver instances.
 */
export function controlMotion(_node) {
  return () => {};
}
