"use client";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
export const COLORS = { olive: "#5B6B60", bronze: "#8C7650", ink: "#262824", grid: "#E8E3DB", muted: "#5E5F58", deep: "#3A4A3F" };
export const fmt = (n: number | null | undefined, d = 0) => (n == null || !isFinite(n) ? "n/a" : n.toLocaleString("en-CA", { maximumFractionDigits: d, minimumFractionDigits: d }));
export const money = (n: number | null | undefined) => (n == null || !isFinite(n) ? "n/a" : "$" + Math.round(n).toLocaleString("en-CA"));
export const pct = (n: number | null | undefined, d = 0) => (n == null || !isFinite(n) ? "n/a" : (n * 100).toFixed(d) + "%");
export function Delta({ delta, good, label = "vs previous period" }: { delta: number | null; good: boolean | null; label?: string }) {
  if (delta == null) return <span className="muted" style={{ fontSize: 12.5 }}>No previous period in the data</span>;
  const Icon = Math.abs(delta) < 0.005 ? Minus : delta > 0 ? ArrowUpRight : ArrowDownRight;
  const color = good == null || Math.abs(delta) < 0.005 ? COLORS.muted : good ? "#3A4A3F" : "#9B3B2E";
  return <span style={{ fontSize: 12.5, color, display: "inline-flex", alignItems: "center", gap: 3, fontWeight: 600 }}><Icon size={14} aria-hidden />{(delta > 0 ? "+" : "") + (delta * 100).toFixed(1)}% <span className="muted" style={{ fontWeight: 400 }}>{label}</span></span>;
}
export function Spark({ data, color = COLORS.olive }: { data: number[]; color?: string }) {
  const w = 120, h = 28, max = Math.max(...data, 1), min = Math.min(...data) * 0.9; const span = max - min || 1;
  const pts = data.map((v, i) => `${(i / Math.max(data.length - 1, 1)) * w},${h - 3 - ((v - min) / span) * (h - 6)}`).join(" ");
  return <svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden><polyline fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" points={pts} vectorEffect="non-scaling-stroke" /></svg>;
}
export function Section({ title, sub, children, right }: { title: string; sub?: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (<section className="card rise" style={{ display: "grid", gap: 12, alignContent: "start" }}>
    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline", flexWrap: "wrap" }}><div><h2>{title}</h2>{sub && <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>{sub}</div>}</div>{right}</div>{children}</section>);
}
export const Synthetic = ({ children = "Synthetic data" }: { children?: string }) => <span className="muted" style={{ fontSize: 12 }}>{children}</span>;
