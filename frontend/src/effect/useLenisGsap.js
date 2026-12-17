import { useEffect } from "react";
import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

/**
 * Shared Lenis smooth scroll + GSAP ScrollTrigger choreography hook.
 *
 * Supported element selectors inside `containerRef`:
 * - `.gsap-fade-out`         -> Scroll-Triggered Fade Out (scrubbed opacity + upward lift as section scrolls away)
 * - `.gsap-parallax`         -> Parallax depth motion (`data-speed="-30"` to `"40"`, scrubbed)
 * - `.gsap-parallax-reveal`  -> Parallax Reveal (scrubbed rise + opacity reveal as section enters viewport)
 * - `.gsap-stagger-group`    -> Parent container triggering staggered reveal of `.gsap-stagger-item` children
 * - `.gsap-batch-item`       -> ScrollTrigger.batch staggered reveal for dynamic lists & table rows
 * - `.gsap-reveal`           -> Smooth scroll-triggered card/section entrance
 */
export function useLenisGsap(containerRef, deps = []) {
  // 1. Initialize Lenis smooth scrolling synced with GSAP ticker
  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) return;

    const lenis = new Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      wheelMultiplier: 0.95,
      touchMultiplier: 1.5,
    });

    lenis.on("scroll", ScrollTrigger.update);

    const tick = (time) => {
      lenis.raf(time * 1000);
    };

    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    return () => {
      gsap.ticker.remove(tick);
      lenis.destroy();
    };
  }, []);

  // 2. Bind GSAP ScrollTrigger effects inside container scope
  useEffect(() => {
    const scope = containerRef?.current;
    if (!scope) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) return;

    const ctx = gsap.context(() => {
      // A) Scroll-Triggered Fade Out (for hero banners & top headers)
      gsap.utils.toArray(".gsap-fade-out", scope).forEach((el) => {
        gsap.fromTo(
          el,
          { opacity: 1, y: 0, scale: 1 },
          {
            opacity: 0.14,
            y: -26,
            scale: 0.975,
            ease: "none",
            scrollTrigger: {
              trigger: el,
              start: "top 64px",
              end: "bottom top",
              scrub: 0.75,
              invalidateOnRefresh: true,
            },
          }
        );
      });

      // B) Continuous Parallax Depth Shift (.gsap-parallax)
      gsap.utils.toArray(".gsap-parallax", scope).forEach((el) => {
        const speed = Number(el.dataset.speed ?? -24);
        gsap.to(el, {
          y: speed,
          ease: "none",
          scrollTrigger: {
            trigger: el.closest("section, div, main") || el,
            start: "top bottom",
            end: "bottom top",
            scrub: 1,
            invalidateOnRefresh: true,
          },
        });
      });

      // C) Parallax Reveal (.gsap-parallax-reveal)
      gsap.utils.toArray(".gsap-parallax-reveal", scope).forEach((el) => {
        const offset = Number(el.dataset.offset ?? 36);
        gsap.fromTo(
          el,
          { y: offset, opacity: 0.18, scale: 0.97 },
          {
            y: 0,
            opacity: 1,
            scale: 1,
            ease: "power2.out",
            scrollTrigger: {
              trigger: el,
              start: "top 95%",
              end: "top 52%",
              scrub: 0.9,
              invalidateOnRefresh: true,
            },
          }
        );
      });

      const vh = typeof window !== "undefined" ? window.innerHeight || 800 : 800;
      const isInOrAboveViewport = (el) => {
        if (!el || typeof el.getBoundingClientRect !== "function") return true;
        return el.getBoundingClientRect().top <= vh * 0.98;
      };

      // D) Staggered Reveal by Group (.gsap-stagger-group -> .gsap-stagger-item)
      gsap.utils.toArray(".gsap-stagger-group", scope).forEach((group) => {
        const items = group.querySelectorAll(".gsap-stagger-item");
        if (!items.length) return;

        if (isInOrAboveViewport(group)) {
          gsap.fromTo(
            items,
            { y: 14, opacity: 0.35 },
            {
              y: 0,
              opacity: 1,
              duration: 0.45,
              stagger: 0.05,
              ease: "power2.out",
              clearProps: "transform,opacity",
            }
          );
          return;
        }

        gsap.fromTo(
          items,
          { y: 26, opacity: 0, scale: 0.97 },
          {
            y: 0,
            opacity: 1,
            scale: 1,
            duration: 0.6,
            stagger: 0.075,
            ease: "power3.out",
            clearProps: "transform,opacity",
            scrollTrigger: {
              trigger: group,
              start: "top 98%",
              once: true,
            },
          }
        );
      });

      // E) Batch Staggered Reveal for long dynamic lists / tables (.gsap-batch-item)
      const batchItems = gsap.utils.toArray(".gsap-batch-item", scope);
      if (batchItems.length) {
        const visibleBatch = batchItems.filter(isInOrAboveViewport);
        const belowBatch = batchItems.filter((el) => !isInOrAboveViewport(el));

        if (visibleBatch.length) {
          gsap.fromTo(
            visibleBatch,
            { y: 12, opacity: 0.35 },
            {
              y: 0,
              opacity: 1,
              duration: 0.4,
              stagger: 0.04,
              ease: "power2.out",
              clearProps: "transform,opacity",
            }
          );
        }

        if (belowBatch.length) {
          gsap.set(belowBatch, { y: 20, opacity: 0 });
          ScrollTrigger.batch(belowBatch, {
            start: "top 98%",
            once: true,
            onEnter: (batch) =>
              gsap.to(batch, {
                y: 0,
                opacity: 1,
                duration: 0.5,
                stagger: 0.055,
                ease: "power3.out",
                clearProps: "transform,opacity",
              }),
          });
        }
      }

      // F) Individual Section Reveal (.gsap-reveal)
      gsap.utils.toArray(".gsap-reveal", scope).forEach((el) => {
        if (isInOrAboveViewport(el)) {
          gsap.fromTo(
            el,
            { y: 14, opacity: 0.35 },
            {
              y: 0,
              opacity: 1,
              duration: 0.45,
              ease: "power2.out",
              clearProps: "transform,opacity",
            }
          );
          return;
        }

        gsap.fromTo(
          el,
          { y: 24, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.6,
            ease: "power3.out",
            clearProps: "transform,opacity",
            scrollTrigger: {
              trigger: el,
              start: "top 98%",
              once: true,
            },
          }
        );
      });
    }, scope);

    const rafId = requestAnimationFrame(() => {
      ScrollTrigger.refresh();
    });

    return () => {
      cancelAnimationFrame(rafId);
      ctx.revert();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

export { gsap, ScrollTrigger };
