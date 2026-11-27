import { gsap } from 'gsap';

const motionQuery = 'screen and (prefers-reduced-motion: no-preference)';

// Attachments run only in the browser. Content remains visible without animation.
let scrollPlugin;
function loadScrollPlugin() {
  return scrollPlugin ??= import('gsap/ScrollTrigger.js').then(({ ScrollTrigger }) => {
    gsap.registerPlugin(ScrollTrigger);
    return ScrollTrigger;
  });
}

export function workspaceMotion(route) {
  void route;
  return node => {
    const media = gsap.matchMedia();
    media.add(motionQuery, context => {
      const seen = new WeakSet();
      const waiting = new Map();
      const triggers = new Map();
      const timelines = new Set();
      let frame; let refreshTimer; let disposed = false; let scroll;
      const selector = '.panel, [class$="-heading"], .stat-card, .metric-card, [class$="-summary"] > div, .fleet-overview > div, .login-form-area, .outstanding';
      context.add('play', targets => {
        const timeline = gsap.timeline({ defaults: { duration: 0.38, ease: 'power2.out', clearProps: 'transform,opacity' }, onComplete: () => timelines.delete(timeline) });
        timelines.add(timeline);
        const headings = targets.filter(element => element.className.endsWith('-heading'));
        const content = targets.filter(element => !headings.includes(element));
        const distance = gsap.utils.clamp(6, 14, window.innerWidth * 0.012);
        if (headings.length) timeline.from(headings, { y: distance, opacity: 0 }, 0);
        if (content.length) timeline.from(content, { y: distance, opacity: 0, stagger: { amount: gsap.utils.clamp(0, 0.18, content.length * 0.035) } }, headings.length ? 0.08 : 0);
      });
      const refresh = () => { if (disposed) return; clearTimeout(refreshTimer); refreshTimer = setTimeout(() => scroll?.refresh(), 100); };
      context.add('scan', () => {
        if (disposed) return;
        for (const [element, trigger] of triggers) {
          if (!node.contains(element)) { trigger.kill(); triggers.delete(element); waiting.delete(element); }
        }
        for (const [element, trigger] of waiting) {
          if (!node.contains(element)) { trigger?.kill(); waiting.delete(element); }
        }
        const candidates = gsap.utils.toArray(selector, node).filter(element => !element.closest('dialog') && !element.parentElement.closest(selector));
        // Measure the batch before starting any animation writes.
        const fresh = candidates.filter(element => !seen.has(element) && element.getClientRects().length)
          .map(element => ({ element, top: element.getBoundingClientRect().top }));
        const visible = [];
        for (const { element, top } of fresh) {
          seen.add(element);
          if (top < window.innerHeight * 0.94) visible.push(element);
          else waiting.set(element, null);
        }
        if (visible.length) context.play(visible);
        if (scroll) {
          for (const [element, trigger] of waiting) if (!trigger) {
            const instance = scroll.create({ trigger: element, start: 'clamp(top 94%)', once: true, onEnter: () => {
              waiting.delete(element);
              if (!disposed && element.isConnected) context.play([element]);
            } });
            triggers.set(element, instance);
            // ScrollTrigger may fire synchronously for a near-viewport target.
            if (waiting.has(element)) waiting.set(element, instance);
          }
          if (fresh.length) refresh();
        }
      });
      context.scan();
      loadScrollPlugin().then(plugin => {
        if (disposed) return;
        scroll = plugin; context.scan(); refresh();
      }).catch(() => { /* Unanimated content remains visible if a chunk cannot load. */ });
      const observer = new MutationObserver(() => {
        cancelAnimationFrame(frame); frame = requestAnimationFrame(() => context.scan());
      });
      observer.observe(node, { childList: true, subtree: true });
      const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(refresh);
      resize?.observe(node);
      const finish = () => { for (const timeline of [...timelines]) timeline.progress(1); };
      window.addEventListener('beforeprint', finish);
      return () => {
        disposed = true; observer.disconnect(); resize?.disconnect(); cancelAnimationFrame(frame); clearTimeout(refreshTimer);
        for (const trigger of triggers.values()) trigger.kill();
        waiting.clear(); triggers.clear(); window.removeEventListener('beforeprint', finish);
      };
    }, node);
    return () => media.revert();
  };
}

export function enterMotion(node) {
  const media = gsap.matchMedia();
  media.add(motionQuery, () => {
    gsap.from(node, { y: 8, opacity: 0, duration: 0.25, ease: 'power2.out', clearProps: 'transform,opacity' });
  }, node);
  return () => media.revert();
}

export function dialogMotion(node) {
  const media = gsap.matchMedia();
  media.add(motionQuery, context => {
    let tween;
    context.add('animate', () => {
      tween?.revert();
      if (node.open) tween = gsap.from(node, { y: 16, opacity: 0, duration: 0.24, ease: 'power2.out', clearProps: 'transform,opacity' });
    });
    const observer = new MutationObserver(() => context.animate());
    observer.observe(node, { attributes: true, attributeFilter: ['open'] });
    context.animate();
    const finish = () => tween?.progress(1);
    window.addEventListener('beforeprint', finish);
    return () => { observer.disconnect(); window.removeEventListener('beforeprint', finish); };
  }, node);
  return () => media.revert();
}

// Small feedback on real controls; no delays to clicks or form submission.
export function controlMotion(node) {
  const media = gsap.matchMedia();
  media.add(motionQuery, context => {
    context.add('press', () => { if (!node.disabled) gsap.to(node, { scale: 0.98, duration: 0.1, overwrite: 'auto' }); });
    context.add('release', () => gsap.to(node, { scale: 1, y: 0, duration: 0.18, ease: 'power2.out', overwrite: 'auto', clearProps: 'transform' }));
    context.add('hover', () => { if (!node.disabled && window.matchMedia('(hover: hover) and (pointer: fine)').matches) gsap.to(node, { y: -1, duration: 0.16, overwrite: 'auto' }); });
    const keydown = event => { if (event.key === 'Enter' || event.key === ' ') context.press(); };
    const keyup = event => { if (event.key === 'Enter' || event.key === ' ') context.release(); };
    const events = { pointerdown: context.press, pointerup: context.release, pointercancel: context.release, pointerleave: context.release, pointerenter: context.hover, blur: context.release, keydown, keyup };
    for (const [name, handler] of Object.entries(events)) node.addEventListener(name, handler);
    const disabled = new MutationObserver(() => { if (node.disabled) { gsap.killTweensOf(node); gsap.set(node, { clearProps: 'transform' }); } });
    disabled.observe(node, { attributes: true, attributeFilter: ['disabled'] });
    return () => { disabled.disconnect(); for (const [name, handler] of Object.entries(events)) node.removeEventListener(name, handler); };
  }, node);
  return () => media.revert();
}

export function selectionMotion(node) {
  const media = gsap.matchMedia();
  media.add(motionQuery, context => {
    context.add('select', () => {
      const active = node.querySelector('[aria-pressed="true"]');
      if (active) gsap.fromTo(active, { scale: 0.98 }, { scale: 1, duration: 0.2, ease: 'power2.out', overwrite: true, clearProps: 'transform' });
    });
    const observer = new MutationObserver(() => context.select());
    observer.observe(node, { subtree: true, attributes: true, attributeFilter: ['aria-pressed'] });
    return () => observer.disconnect();
  }, node);
  return () => media.revert();
}
