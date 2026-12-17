"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useApp } from "./Providers";
import { advance, decide, initialState, ratesFrom, type Decision, type SimState } from "@/engine/sim";
import { pct } from "./ui";

interface Sim { s: SimState | null; playing: boolean; speed: 1 | 4 | 16; setPlaying: (p: boolean) => void; setSpeed: (v: 1 | 4 | 16) => void; step: (slots: number) => void; decide: (id: string, st: "approved" | "dismissed") => void; propose: (d: Omit<Decision, "id" | "status" | "createdAt">) => void }
const C = createContext<Sim | null>(null);
export const useSim = () => { const c = useContext(C); if (!c) throw new Error("no sim"); return c; };

export function SimProvider({ children }: { children: React.ReactNode }) {
  const { model } = useApp();
  const rates = useMemo(() => (model ? ratesFrom(model) : null), [model]);
  const [s, setS] = useState<SimState | null>(null);
  const [playing, setPlaying] = useState(false); const [speed, setSpeed] = useState<1 | 4 | 16>(4);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- start the clock once the data model loads
  useEffect(() => { if (model && !s) setS(initialState(model)); }, [model, s]);
  useEffect(() => {
    if (!playing || !rates) return;
    const id = setInterval(() => setS((p) => (p ? advance(p, rates, speed) : p)), 1000);
    return () => clearInterval(id);
  }, [playing, speed, rates]);
  const step = useCallback((n: number) => rates && setS((p) => (p ? advance(p, rates, n) : p)), [rates]);
  const dec = useCallback((id: string, st: "approved" | "dismissed") => setS((p) => (p ? decide(p, id, st) : p)), []);
  const propose = useCallback((d: Omit<Decision, "id" | "status" | "createdAt">) => setS((p) => {
    if (!p || p.queue.some((q) => q.status === "pending" && q.title === d.title)) return p;
    return { ...p, nd: p.nd + 1, queue: [...p.queue, { ...d, id: `d${p.nd + 1}`, status: "pending", createdAt: p.t }] };
  }), []);
  const v = useMemo(() => ({ s, playing, speed, setPlaying, setSpeed, step, decide: dec, propose }), [s, playing, speed, step, dec, propose]);
  return <C.Provider value={v}>{children}</C.Provider>;
}

/** Pending decisions from the rule agents. Optional filter limits the list to the agents a page cares about. */
export function DecisionQueue({ agents, limit = 6, title = "Decision queue" }: { agents?: string[]; limit?: number; title?: string }) {
  const { s, decide: d } = useSim(); if (!s) return null;
  const pending = s.queue.filter((q) => q.status === "pending" && (!agents || agents.includes(q.agent)));
  return (
    <section className="card" aria-label={title} style={{ display: "grid", gap: 8, alignContent: "start" }}>
      <div><h2>{title}</h2><div className="muted" style={{ fontSize: 13 }}>{pending.length} waiting. Rule agents propose, you approve. Approving records the decision only. Nothing sends. Demonstration mode: rules engine over synthetic data. No live AI processing.</div></div>
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8, maxHeight: 340, overflowY: "auto" }} tabIndex={0}>
        {pending.slice(0, limit).map((q) => (
          <li key={q.id} style={{ border: "1px solid var(--line)", borderRadius: 8, padding: "10px 12px", display: "grid", gap: 4 }}>
            <div className="eyebrow">{q.agent}</div><strong style={{ fontFamily: "var(--font-head)", fontSize: 15.5 }}>{q.title}</strong>
            <div style={{ fontSize: 13 }}>{q.why}</div>
            <details><summary className="muted" style={{ fontSize: 12.5 }}>Rule and data read</summary><div style={{ fontSize: 12.5 }}>Rule: {q.rule}. Data read: {q.dataRead.join(", ")}. Confidence {pct(q.confidence)}.</div></details>
            <div style={{ display: "flex", gap: 6 }}><button className="btn" onClick={() => d(q.id, "approved")}>Approve</button><button className="btn ghost" onClick={() => d(q.id, "dismissed")}>Dismiss</button><Link href={q.href} className="chip" style={{ textDecoration: "none" }}>Open page</Link></div>
          </li>
        ))}
        {pending.length === 0 && <li className="muted">Nothing waiting for these agents. Run the clock on the Executive page to generate events.</li>}
      </ul>
      {s.log.length > 0 && <div style={{ fontSize: 12.5 }}><div className="eyebrow">Decision log</div>{s.log.slice(0, 3).map((l, i) => <div key={i}>{l}</div>)}</div>}
    </section>
  );
}
