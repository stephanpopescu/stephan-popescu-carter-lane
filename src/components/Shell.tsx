"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import { NAV } from "@/config/nav";
import { NEIGHBOURHOODS } from "@/data/entities";
import { useApp, type Period } from "./Providers";
import { isoDate, pick } from "@/lib/time";
import { HUB_OF_GROUP } from "./Hero";
import { PHOTOS } from "@/data/photos";

export const DISCLOSURE = "Fictional company. Illustrative demo data. Independent concept.";
export const FOOTER = "Portfolio demonstration by Stephan Popescu. Fictional company and illustrative data.";
const PERIODS: [Period, string, string][] = [["30", "Last 30 days", "30 days"], ["90", "Last 90 days", "90 days"], ["365", "Last 12 months", "12 months"], ["custom", "Custom range", "Custom"]];

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname() || "/"; const [open, setOpen] = useState(false); const menuBtn = useRef<HTMLButtonElement>(null); const closeBtn = useRef<HTMLButtonElement>(null); const wasOpen = useRef(false);
  useEffect(() => { if (open) closeBtn.current?.focus(); else if (wasOpen.current) menuBtn.current?.focus(); wasOpen.current = open; }, [open]);
  useEffect(() => { if (!open) return; const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [open]);
  const hdr = useRef<HTMLElement>(null);
  useEffect(() => { const el = hdr.current; if (!el) return; const set = () => document.documentElement.style.setProperty("--hdr", el.offsetHeight + "px"); set(); const ro = new ResizeObserver(set); ro.observe(el); return () => ro.disconnect(); }, []);
  const { controls, setControls, model, label } = useApp();
  const hrefs = NAV.flatMap((g) => g.items.map((i) => i.href));
  const active = (h: string) => (h === "/" ? path === "/" : (path === h || path.startsWith(h + "/")) && !hrefs.some((o) => o.length > h.length && o.startsWith(h) && (path === o || path.startsWith(o + "/"))));
  const offsets = NAV.map((_, gi) => NAV.slice(0, gi).reduce((a, g) => a + g.items.length, 0));
  const nav = (
    <nav aria-label="Primary" style={{ display: "grid", gap: 18 }}>
      {NAV.map((g, gi) => (
        <div key={g.title}>
          <div className="eyebrow rail-g"><b aria-hidden style={{ background: ["var(--f-ov)", "var(--f-mk)", "var(--f-ld)", "var(--f-ls)"][gi] }} />{g.title}</div>
          {g.items.map((i, ii) => { const n = offsets[gi] + ii + 1; return (
            <Link key={i.href} href={i.href} onClick={() => setOpen(false)} aria-current={active(i.href) ? "page" : undefined} className={`rail-i ${HUB_OF_GROUP[gi]}`}><i aria-hidden>{String(n).padStart(2, "0")}</i><span>{i.label}</span></Link>
          ); })}
        </div>
      ))}
    </nav>
  );
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <a href="#main" className="sr-only">Skip to content</a>
      <header ref={hdr} className="noprint" style={{ position: "sticky", top: 0, zIndex: 20, background: "rgba(246,244,239,0.94)", backdropFilter: "blur(6px)", borderBottom: "1px solid var(--line)" }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px 16px", padding: "10px 20px" }}>
          <button ref={menuBtn} className="chip lg-hide" aria-label="Open menu" onClick={() => setOpen(true)} style={{ display: "none" }} id="menu-btn"><Menu size={16} /></button>
          <Link href="/" style={{ textDecoration: "none", color: "var(--color-charcoal)", minWidth: 0 }}>
            <span style={{ fontFamily: "var(--font-head)", fontSize: 19, fontWeight: 500, letterSpacing: "-0.01em" }}>Halden & Rowe <span style={{ color: "var(--color-bronze-text)" }}>Growth Intelligence</span></span>
          </Link>
          <span className="chip" style={{ background: "var(--color-stone)", borderColor: "transparent", fontSize: 12 }}>{DISCLOSURE}</span>
          <span style={{ flex: 1 }} />
          <div role="group" aria-label="Reporting period" style={{ display: "flex", gap: 4 }}>
            {PERIODS.map(([p, l, short]) => <button key={p} className="chip" aria-label={l} aria-pressed={controls.period === p} onClick={() => setControls({ period: p })}>{short}</button>)}
          </div>
          {controls.period === "custom" && (
            <span style={{ display: "flex", gap: 4, alignItems: "center", fontSize: 13 }}>
              <input aria-label="From date" type="date" min="2025-12-01" max={isoDate(controls.custom.to - 1440)} value={isoDate(controls.custom.from)} onChange={(e) => e.target.value && setControls({ custom: pick(controls.custom, "from", e.target.value) })} />
              to
              <input aria-label="To date" type="date" min={isoDate(controls.custom.from)} max="2026-12-09" value={isoDate(controls.custom.to - 1440)} onChange={(e) => e.target.value && setControls({ custom: pick(controls.custom, "to", e.target.value) })} />
            </span>
          )}
          <div role="group" aria-label="Buyer or seller" style={{ display: "flex", gap: 4 }}>
            {([[null, "All"], [0, "Buyer"], [1, "Seller"]] as const).map(([v, l]) => <button key={l} className="chip" aria-pressed={controls.bs === v} onClick={() => setControls({ bs: v })}>{l}</button>)}
          </div>
          <label style={{ fontSize: 13 }}><span className="sr-only">Neighbourhood</span>
            <select className="chip" value={controls.nb ?? ""} onChange={(e) => setControls({ nb: e.target.value === "" ? null : Number(e.target.value) })}>
              <option value="">All neighbourhoods</option>
              {NEIGHBOURHOODS.map((n, i) => <option key={n.id} value={i}>{n.name}</option>)}
            </select>
          </label>
          <span className="chip hdr-wide" title="Data status" style={{ fontSize: 12.5 }}><span aria-hidden style={{ width: 8, height: 8, borderRadius: 8, background: model ? "var(--color-olive)" : "var(--color-bronze)" }} />{model ? `Reporting through ${isoDate(model.asOf - 1440)}` : "Loading data"}</span>
          <Link href="/approach" className="chip hdr-extra hdr-wide" style={{ textDecoration: "none" }}>How this operates</Link>
          <Link href="/ai" className="chip hdr-extra hdr-wide" style={{ textDecoration: "none" }}>AI Growth Workspace</Link>
          <Link href="/approach" aria-label="Stephan Popescu" className="chip hdr-extra" style={{ textDecoration: "none", width: 32, height: 32, borderRadius: 32, justifyContent: "center", padding: 0, background: "var(--color-olive-deep)", color: "#fff", borderColor: "transparent", fontWeight: 600 }}>SP</Link>
        </div>
        <div className="sr-only" aria-live="polite">{label}</div>
      </header>
      <div style={{ display: "flex", flex: 1, minWidth: 0 }}>
        <aside className="noprint side" style={{ width: 252, flex: "none", padding: "20px 12px", borderRight: "1px solid var(--line)", position: "sticky", top: "var(--hdr, 57px)", alignSelf: "flex-start", maxHeight: "calc(100vh - var(--hdr, 57px))", overflowY: "auto" }}>{nav}</aside>
        {open && (
          <div role="dialog" aria-modal="true" aria-label="Menu" style={{ position: "fixed", inset: 0, zIndex: 40, background: "rgba(38,40,36,0.4)" }} onClick={() => setOpen(false)}>
            <div onClick={(e) => e.stopPropagation()} style={{ width: 290, maxWidth: "88vw", height: "100%", background: "var(--color-ivory)", padding: 16, overflowY: "auto" }}>
              <button ref={closeBtn} className="chip" aria-label="Close menu" onClick={() => setOpen(false)} style={{ marginBottom: 12 }}><X size={16} /></button>{nav}
            </div>
          </div>
        )}
        <main id="main" style={{ flex: 1, minWidth: 0, padding: "28px clamp(16px, 3vw, 40px) 48px", maxWidth: 1700 }}>{children}</main>
      </div>
      <footer style={{ borderTop: "1px solid var(--line)", padding: "16px 20px", fontSize: 12.5, color: "var(--color-muted)" }}>
        <div>{FOOTER}</div>
        {Object.keys(PHOTOS).length > 0 && (
          <details style={{ marginTop: 6 }}><summary style={{ cursor: "pointer", width: "fit-content" }}>Photo credits</summary>
            <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>{Object.values(PHOTOS).map((p) => <li key={p.key}>{p.alt}. {p.author}, <a href={p.licenseUrl || p.page}>{p.license}</a>, via <a href={p.page}>Wikimedia Commons</a>.</li>)}</ul>
          </details>
        )}
        <div style={{ marginTop: 4 }}><Link href="/metrics">Metrics Dictionary</Link> · Contact stephan.popescu@gmail.com · <a href="https://www.linkedin.com/in/stephan-popescu/">LinkedIn</a></div>
      </footer>
      <style>{`@media (max-width: 700px){ .hdr-extra{display:none !important} }
@media (max-width: 1699px){ .hdr-wide{display:none !important} }
@media (max-width: 1100px){ .side{display:none !important} #menu-btn{display:inline-flex !important} }`}</style>
    </div>
  );
}
