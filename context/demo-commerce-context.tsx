"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { DEMO_STORAGE_KEY, emptyDemoState, parseDemoState, type DemoState } from "@/lib/demo-commerce";

type DemoContext = DemoState & { enabled: boolean; ready: boolean; update: (fn: (state: DemoState) => DemoState) => void };
const Context = createContext<DemoContext | null>(null);

export function DemoCommerceProvider({ enabled, children }: { enabled: boolean; children: React.ReactNode }) {
  const [state, setState] = useState(emptyDemoState);
  const [ready, setReady] = useState(false);
  const current = useRef(state);
  useEffect(() => {
    let stored = emptyDemoState;
    if (enabled) {
      try { stored = parseDemoState(sessionStorage.getItem(DEMO_STORAGE_KEY)); } catch { /* Storage may be unavailable. */ }
    }
    current.current = stored;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState(stored);
    setReady(true);
  }, [enabled]);

  function update(fn: (state: DemoState) => DemoState) {
    if (!enabled || !ready) throw new Error("Demo is unavailable.");
    const next = fn(current.current);
    // Persist before advancing the UI so a failed write cannot lose a checkout.
    sessionStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(next));
    current.current = next;
    setState(next);
  }
  return <Context.Provider value={{ ...state, enabled, ready, update }}>{children}</Context.Provider>;
}

export function useDemoCommerce() {
  const value = useContext(Context);
  if (!value) throw new Error("DemoCommerceProvider is required.");
  return value;
}
