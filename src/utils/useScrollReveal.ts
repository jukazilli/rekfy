import { useEffect, type RefObject } from 'react';

/**
 * Revela progressivamente seções marcadas com `.rk-reveal` usando IntersectionObserver.
 * Sob `prefers-reduced-motion: reduce` ou ambientes sem suporte (ex.: jsdom), revela imediatamente.
 */
export function useScrollReveal(containerRef: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const nodes = Array.from(root.querySelectorAll<HTMLElement>('.rk-reveal'));
    if (nodes.length === 0) return;

    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || typeof IntersectionObserver === 'undefined') {
      for (const el of nodes) {
        el.classList.add('is-visible');
      }
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -32px 0px' },
    );

    for (const el of nodes) {
      observer.observe(el);
    }

    return () => observer.disconnect();
  }, [containerRef]);
}
