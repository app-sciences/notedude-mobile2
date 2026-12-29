import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

/** A short message for the mode line, optionally with an Undo. */
export interface Flash {
  readonly message: string;
  readonly undo?: () => void;
}

interface StatusApi {
  readonly flash: Flash | null;
  show(flash: Flash, ms?: number): void;
  clear(): void;
}

const StatusContext = createContext<StatusApi | null>(null);

export function StatusProvider({ children }: { children: ReactNode }) {
  const [flash, setFlash] = useState<Flash | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clear = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setFlash(null);
  }, []);

  const show = useCallback((next: Flash, ms = 5000) => {
    if (timer.current) clearTimeout(timer.current);
    setFlash(next);
    timer.current = setTimeout(() => setFlash(null), ms);
  }, []);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const api = useMemo(() => ({ flash, show, clear }), [flash, show, clear]);
  return <StatusContext.Provider value={api}>{children}</StatusContext.Provider>;
}

export function useStatus(): StatusApi {
  const api = useContext(StatusContext);
  if (!api) throw new Error("useStatus needs a StatusProvider");
  return api;
}
