"use client";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { DEFAULT_OPS, type FeedbackSubmission, type OpsConfig, type OpsState, type SavedPlan, type SavedView } from "@/lib/leadops";
import type { LaunchProject } from "@/lib/growth";
import { CUTOFF } from "@/lib/time";

const KEY = "he-ops-v1";
const EMPTY: OpsState = { config: DEFAULT_OPS, reassign: {}, routingLog: [], feedback: [], done: {}, savedViews: [], assetRequests: [], plans: [], launches: [], msStatus: {}, martech: {} };
interface Ctx extends OpsState {
  setConfig: (c: Partial<OpsConfig>) => void; setTarget: (k: keyof OpsConfig["targets"], v: number) => void; setRule: (k: keyof OpsConfig["rules"], v: number) => void;
  reassignLead: (lead: number, from: number, to: number, why: string) => void; submitFeedback: (f: Omit<FeedbackSubmission, "at">) => void;
  markDone: (lead: number) => void; saveView: (v: SavedView) => void; removeView: (id: string) => void; requestAsset: (agent: number, kind: string, note: string) => void; savePlan: (p: SavedPlan) => void; removePlan: (id: string) => void; setMartech: (k: string, v: string) => void; saveLaunch: (p: LaunchProject) => void; removeLaunch: (id: string) => void; setMilestone: (key: string, status: string) => void; reset: () => void;
}
const C = createContext<Ctx | null>(null);
export const useOps = () => { const c = useContext(C); if (!c) throw new Error("no ops"); return c; };

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const arr = <T,>(x: unknown, max: number, ok: (v: unknown) => boolean): T[] => (Array.isArray(x) ? (x.filter(ok).slice(0, max) as T[]) : []);
const rec = (x: unknown, ok: (v: unknown) => boolean): Record<string, never> => { const o: Record<string, unknown> = {}; if (isObj(x)) for (const [k, v] of Object.entries(x).slice(0, 2000)) if (ok(v)) o[k] = v; return o as Record<string, never>; };
const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
/** Rebuild saved state from storage, keeping only well-formed entries so a damaged or edited value cannot break a page. */
export function sanitizeOps(p: unknown): OpsState {
  if (!isObj(p)) return EMPTY;
  const cfg = isObj(p.config) ? p.config : {};
  const config = { ...DEFAULT_OPS, ...cfg, targets: { ...DEFAULT_OPS.targets, ...(isObj(cfg.targets) ? cfg.targets : {}) }, rules: { ...DEFAULT_OPS.rules, ...(isObj(cfg.rules) ? cfg.rules : {}) } } as OpsConfig;
  return {
    config,
    reassign: rec(p.reassign, num),
    routingLog: arr(p.routingLog, 100, (v) => isObj(v) && num(v.lead) && num(v.to)),
    feedback: arr(p.feedback, 500, (v) => isObj(v) && num(v.lead) && v.lead >= 0 && v.lead < 20000 && num(v.quality) && v.quality >= 1 && v.quality <= 5 && (v.outcome === 0 || v.outcome === 1 || v.outcome === 2)),
    done: rec(p.done, num),
    savedViews: arr(p.savedViews, 50, (v) => isObj(v) && typeof v.id === "string" && typeof v.label === "string"),
    assetRequests: arr(p.assetRequests, 50, (v) => isObj(v) && num(v.agent) && typeof v.kind === "string"),
    plans: arr(p.plans, 20, (v) => isObj(v) && typeof v.id === "string" && Array.isArray(v.alloc)),
    launches: arr(p.launches, 20, (v) => isObj(v) && typeof v.id === "string" && typeof v.name === "string" && num(v.nb) && Array.isArray(v.milestones)),
    msStatus: rec(p.msStatus, (v) => typeof v === "string"),
    martech: rec(p.martech, (v) => typeof v === "string"),
  };
}

export function OpsProvider({ children }: { children: React.ReactNode }) {
  const [s, setS] = useState<OpsState>(EMPTY); const [ready, setReady] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hydration from localStorage
    try { const raw = localStorage.getItem(KEY); if (raw) setS(sanitizeOps(JSON.parse(raw))); } catch { /* ignore a corrupt saved state */ }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hydration from localStorage
    setReady(true);
  }, []);
  useEffect(() => {
    const on = (e: StorageEvent) => { if (e.key !== KEY) return; try { setS(e.newValue ? sanitizeOps(JSON.parse(e.newValue)) : EMPTY); } catch { /* ignore */ } };
    window.addEventListener("storage", on); return () => window.removeEventListener("storage", on);
  }, []);
  useEffect(() => { if (ready) try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage full or blocked */ } }, [s, ready]);
  const v = useMemo<Ctx>(() => ({
    ...s,
    setConfig: (c) => setS((p) => ({ ...p, config: { ...p.config, ...c } })),
    setTarget: (k, val) => setS((p) => ({ ...p, config: { ...p.config, targets: { ...p.config.targets, [k]: val } } })),
    setRule: (k, val) => setS((p) => ({ ...p, config: { ...p.config, rules: { ...p.config.rules, [k]: val } } })),
    reassignLead: (lead, from, to, why) => setS((p) => ({ ...p, reassign: { ...p.reassign, [lead]: to }, routingLog: [{ lead, from, to, at: CUTOFF, why }, ...p.routingLog].slice(0, 100) })),
    submitFeedback: (f) => setS((p) => ({ ...p, feedback: [{ ...f, at: CUTOFF }, ...p.feedback.filter((x) => x.lead !== f.lead)] })),
    markDone: (lead) => setS((p) => ({ ...p, done: { ...p.done, [lead]: CUTOFF } })),
    saveView: (view) => setS((p) => ({ ...p, savedViews: [...p.savedViews.filter((x) => x.id !== view.id), view] })),
    removeView: (id) => setS((p) => ({ ...p, savedViews: p.savedViews.filter((x) => x.id !== id) })),
    requestAsset: (agent, kind, note) => setS((p) => ({ ...p, assetRequests: [{ agent, kind, note, at: CUTOFF }, ...p.assetRequests].slice(0, 50) })),
    savePlan: (pl) => setS((p) => ({ ...p, plans: [pl, ...p.plans.filter((x) => x.id !== pl.id)].slice(0, 20) })),
    removePlan: (id) => setS((p) => ({ ...p, plans: p.plans.filter((x) => x.id !== id) })),
    saveLaunch: (p) => setS((q) => ({ ...q, launches: [p, ...q.launches.filter((x) => x.id !== p.id)] })),
    removeLaunch: (id) => setS((q) => ({ ...q, launches: q.launches.filter((x) => x.id !== id) })),
    setMilestone: (key, status) => setS((q) => ({ ...q, msStatus: { ...q.msStatus, [key]: status } })),
    setMartech: (k, v) => setS((p) => ({ ...p, martech: { ...p.martech, [k]: v } })),
    reset: () => setS(EMPTY),
  }), [s]);
  return <C.Provider value={v}>{children}</C.Provider>;
}
