"use client";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { buildModel, type Filter, type Model } from "@/lib/calculations";
import { joinDataset } from "@/data/pack";
import { CUTOFF, DAY } from "@/lib/time";

export type Period = "30" | "90" | "365" | "custom";
export interface Controls { period: Period; custom: { from: number; to: number }; bs: 0 | 1 | null; nb: number | null }
interface Ctx { model: Model | null; error: string | null; controls: Controls; setControls: (c: Partial<Controls>) => void; filter: Filter; label: string }
const C = createContext<Ctx | null>(null);
export const useApp = () => { const c = useContext(C); if (!c) throw new Error("no provider"); return c; };

export function Providers({ children }: { children: React.ReactNode }) {
  const [model, setModel] = useState<Model | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [controls, setC] = useState<Controls>({ period: "90", custom: { from: CUTOFF - 60 * DAY, to: CUTOFF }, bs: null, nb: null });
  useEffect(() => {
    let live = true;
    Promise.all(["core", "leads", "touches"].map((n) => fetch(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/data/${n}.json`).then((r) => { if (!r.ok) throw new Error(n); return r.json(); })))
      .then(([core, leads, touches]) => { if (live) setModel(buildModel(joinDataset(core, leads, touches))); })
      .catch((e) => live && setError(`Could not load ${e.message} data`));
    return () => { live = false; };
  }, []);
  const value = useMemo<Ctx>(() => {
    const days = controls.period === "custom" ? 0 : Number(controls.period);
    const range = controls.period === "custom" ? controls.custom : { from: CUTOFF - days * DAY, to: CUTOFF };
    const label = controls.period === "custom" ? "Custom range" : controls.period === "365" ? "Last 12 months" : `Last ${controls.period} days`;
    return { model, error, controls, setControls: (c) => setC((p) => ({ ...p, ...c })), filter: { ...range, bs: controls.bs, nbs: controls.nb == null ? null : [controls.nb] }, label };
  }, [model, error, controls]);
  return <C.Provider value={value}>{children}</C.Provider>;
}
