import { useEffect, useRef, useState } from "react";

// Animates a displayed integer smoothly toward `target` whenever it changes.
// Keeps things snappy (~350ms) rather than a slow crawl.
export default function useCountUp(target, duration = 350) {
  const [value, setValue] = useState(target);
  const frame = useRef(null);
  const from = useRef(target);

  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) {
      setValue(target);
      return;
    }

    const start = performance.now();
    const startValue = from.current;
    const delta = target - startValue;

    if (delta === 0) return;

    cancelAnimationFrame(frame.current);

    const tick = (now) => {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(startValue + delta * eased));
      if (progress < 1) {
        frame.current = requestAnimationFrame(tick);
      } else {
        from.current = target;
      }
    };

    frame.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, duration]);

  return value;
}
