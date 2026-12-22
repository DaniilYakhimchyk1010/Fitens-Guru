import { useEffect, useState } from "react";

const COMPACT = "(max-width: 1023px)";

/** true на телефоне и планшете: нижнее меню и панели по одной; false — боковое меню десктопа. */
export function useCompactLayout() {
  const [isCompact, setIsCompact] = useState(() => window.matchMedia(COMPACT).matches);
  useEffect(() => {
    const mq = window.matchMedia(COMPACT);
    const sync = () => setIsCompact(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  return isCompact;
}
