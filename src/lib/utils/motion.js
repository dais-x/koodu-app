import { gsap } from 'gsap';

// Core GSAP defaults (gsap-core). Core engine only — no ScrollTrigger plugin or per-button observers.
gsap.defaults({
  duration: 0.34,
  ease: 'power3.out'
});

const MOTION_QUERY = 'screen and (prefers-reduced-motion: no-preference)';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const COMPACT_QUERY = '(max-width: 600px)';
const BLOCK_SELECTOR =
  '.panel, [class$="-heading"], .stat-card, .metric-card, .profile-stats > div, [class$="-summary"] > div, .fleet-overview > div, .login-form-area, .outstanding, .view-selector, .section-selector, .date-toolbar';
const MAX_BLOCKS = 10;
const MAX_STAGGER_TOTAL = 0.22;

function getBlockTargets(root) {
  const matched = gsap.utils
    .toArray(BLOCK_SELECTOR, root)
    .filter(
      (el) =>
        el instanceof HTMLElement &&
        !el.closest('dialog') &&
        !el.closest('.table-report-printable') &&
        !el.parentElement?.closest('.panel') &&
        el.getClientRects().length > 0
    );
  if (matched.length) return matched.slice(0, MAX_BLOCKS);
  return gsap.utils
    .toArray(':scope > :not(dialog):not(.sr-only):not([hidden]):not(.table-report-printable)', root)
    .filter((el) => el instanceof HTMLElement && el.getClientRects().length > 0)
    .slice(0, MAX_BLOCKS);
}

function playEntrance(root, { headingFirst = true, isCompact = false } = {}) {
  const targets = getBlockTargets(root);
  if (!targets.length) return null;
  const headings = headingFirst
    ? targets.filter((el) => /(?:^|\s)[a-z-]+-heading(?:\s|$)/.test(el.className))
    : [];
  const rest = headingFirst
    ? targets.filter((el) => !headings.includes(el))
    : targets;
  const distance = isCompact ? 12 : 18;
  const step = rest.length > 1 ? Math.min(0.045, MAX_STAGGER_TOTAL / (rest.length - 1)) : 0;

  const tl = gsap.timeline({
    defaults: {
      duration: isCompact ? 0.28 : 0.36,
      ease: 'power3.out',
      overwrite: 'auto',
      clearProps: 'transform,opacity'
    }
  });
  if (headings.length) {
    tl.from(headings, { y: distance * 0.75, opacity: 0 }, 0);
  }
  if (rest.length) {
    tl.from(
      rest,
      { y: distance, opacity: 0, stagger: step },
      headings.length ? 0.06 : 0
    );
  }
  return tl;
}

/**
 * Route-switch entrance attachment for AppShell <main>.
 * Uses MOTION_QUERY (positive match) so gsap.matchMedia always invokes on tablet/desktop.
 * Waits one animation frame so SvelteKit swaps the incoming route's DOM before animating.
 */
export function workspaceMotion(route) {
  return (node) => {
    void route;
    if (!node) return () => {};
    let frame = 0;
    let disposed = false;
    let activeTimeline = null;
    const finish = () => activeTimeline?.progress(1);
    const mm = gsap.matchMedia();
    mm.add(
      {
        animate: MOTION_QUERY,
        isCompact: COMPACT_QUERY
      },
      (context) => {
        const { animate, isCompact } = context.conditions;
        if (!animate) return;
        const run = () => {
          if (disposed || !node.isConnected) return;
          context.add(() => {
            activeTimeline = playEntrance(node, { headingFirst: true, isCompact });
          });
        };
        frame = requestAnimationFrame(run);
        window.addEventListener('beforeprint', finish);
        return () => {
          cancelAnimationFrame(frame);
          window.removeEventListener('beforeprint', finish);
          activeTimeline = null;
        };
      },
      node
    );
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      mm.revert();
    };
  };
}

/**
 * Entrance animation for tab panels and standalone surfaces (e.g. login page).
 * Safe as either a Svelte 5 {@attach} or a plain call returning cleanup.
 */
export function enterMotion(node) {
  if (!node) return () => {};
  let activeTimeline = null;
  const finish = () => activeTimeline?.progress(1);
  const mm = gsap.matchMedia();
  mm.add(
    {
      animate: MOTION_QUERY,
      isCompact: COMPACT_QUERY
    },
    (context) => {
      const { animate, isCompact } = context.conditions;
      if (!animate) return;
      const targets = getBlockTargets(node);
      if (targets.length > 1) {
        activeTimeline = playEntrance(node, { headingFirst: false, isCompact });
      } else {
        activeTimeline = gsap.from(node, {
          y: isCompact ? 10 : 14,
          opacity: 0,
          duration: 0.3,
          ease: 'power3.out',
          overwrite: 'auto',
          clearProps: 'transform,opacity'
        });
      }
      window.addEventListener('beforeprint', finish);
      return () => {
        window.removeEventListener('beforeprint', finish);
        activeTimeline = null;
      };
    },
    node
  );
  return () => mm.revert();
}

/**
 * Tab/view-change attachment: re-runs enterMotion cleanly whenever `key` changes.
 */
export function tabMotion(key) {
  return (node) => {
    void key;
    return enterMotion(node);
  };
}

/**
 * Entrance animation for native <dialog> modals when opened from reactive state.
 * Bottom-sheet slide on phone (<=600px); crisp lift + scale on tablet/desktop.
 */
export function dialogMotion(node) {
  if (!node) return () => {};
  let activeTween = null;
  const finish = () => activeTween?.progress(1);
  const mm = gsap.matchMedia();
  mm.add(
    {
      animate: MOTION_QUERY,
      isCompact: COMPACT_QUERY
    },
    (context) => {
      const { animate, isCompact } = context.conditions;
      if (!animate) return;
      activeTween = gsap.from(node, {
        y: isCompact ? 48 : 22,
        scale: isCompact ? 1 : 0.96,
        autoAlpha: 0,
        duration: isCompact ? 0.3 : 0.26,
        ease: 'power3.out',
        overwrite: 'auto',
        clearProps: 'transform,opacity,visibility'
      });
      window.addEventListener('beforeprint', finish);
      return () => {
        window.removeEventListener('beforeprint', finish);
        activeTween = null;
      };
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
  mm.add(MOTION_QUERY, () => {
    gsap.from(node, {
      xPercent: -100,
      duration: 0.28,
      ease: 'power3.out',
      overwrite: 'auto',
      clearProps: 'transform'
    });
  }, node);
  return () => mm.revert();
}

/**
 * Toast lifecycle timeline (enter -> optional hold -> exit -> ondismiss).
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
    {
      animate: MOTION_QUERY,
      reduceMotion: REDUCED_MOTION_QUERY
    },
    (context) => {
      if (!context.conditions.animate) {
        if (tone !== 'error') {
          tl = gsap.delayedCall(3, finish);
        }
        return;
      }
      tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
      tl.addLabel('enter', 0).fromTo(
        node,
        { y: 18, scale: 0.96, autoAlpha: 0 },
        { y: 0, scale: 1, autoAlpha: 1, duration: 0.26, overwrite: 'auto' },
        'enter'
      );
      if (tone !== 'error') {
        tl.addLabel('exit', '+=2.8').to(
          node,
          { y: 10, autoAlpha: 0, duration: 0.2, ease: 'power2.in', onComplete: finish },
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
        y: 10,
        autoAlpha: 0,
        duration: 0.16,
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
 * Persistent sliding GPU-only indicator for SegmentedControl.
 * Keeps one controller per indicator element so gsap.to() glides smoothly from the
 * previous tab's exact (x, y) to the newly selected tab without snapping back.
 */
const indicatorState = new WeakMap();

export function selectionMotion(activeIndex) {
  return (indicator) => {
    if (!indicator) return;
    const container = indicator.parentElement;
    if (!container) return;

    // Batch geometry reads first (gsap-performance).
    const buttons = gsap.utils.toArray(':scope > button', container);
    const activeButton = buttons[activeIndex];
    if (!activeButton) {
      gsap.set(indicator, { autoAlpha: 0 });
      container.classList.remove('has-indicator');
      return;
    }

    const width = activeButton.offsetWidth;
    const height = activeButton.offsetHeight;
    if (width <= 0 || height <= 0) return;
    const x = activeButton.offsetLeft;
    const y = activeButton.offsetTop;

    container.classList.add('has-indicator');
    let state = indicatorState.get(indicator);
    if (!state) {
      state = { ready: false, width, height, tween: null };
      indicatorState.set(indicator, state);
    }

    const prefersReduced =
      typeof window !== 'undefined' && window.matchMedia?.(REDUCED_MOTION_QUERY)?.matches;
    const sizeChanged =
      Math.abs(state.width - width) > 1 || Math.abs(state.height - height) > 1;
    if (!state.ready || sizeChanged) {
      indicator.style.width = `${width}px`;
      indicator.style.height = `${height}px`;
      state.width = width;
      state.height = height;
    }

    state.tween?.kill();
    if (!state.ready || prefersReduced) {
      gsap.set(indicator, { x, y, autoAlpha: 1 });
      state.ready = true;
      return;
    }

    state.tween = gsap.to(indicator, {
      x,
      y,
      autoAlpha: 1,
      duration: 0.28,
      ease: 'power3.out',
      overwrite: 'auto',
      onUpdate: () => {
        if (!indicator.isConnected) state.tween?.kill();
      },
      onComplete: () => {
        state.tween = null;
      }
    });
  };
}

/**
 * Intentionally a no-op: buttons use GPU-composited CSS :hover/:active feedback
 * to avoid creating per-control GSAP matchMedia/MutationObserver instances.
 */
export function controlMotion(_node) {
  return () => {};
}
