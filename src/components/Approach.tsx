"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Check, Copy, ExternalLink, Printer } from "lucide-react";
import { PLAN, PRINCIPLES } from "@/data/approach";
import { PORTFOLIO } from "@/config/portfolio";
import { Hero } from "./Hero";

const H = ({ children, id }: { children: React.ReactNode; id?: string }) => <h2 id={id} style={{ fontSize: "clamp(24px, 2.4vw, 32px)" }}>{children}</h2>;
const Eyebrow = ({ children }: { children: React.ReactNode }) => <div className="eyebrow" style={{ color: "#6B5833" }}>{children}</div>;

export function Approach() {
  const printPlan = () => { document.body.dataset.print = "case"; const done = () => { delete document.body.dataset.print; window.removeEventListener("afterprint", done); }; window.addEventListener("afterprint", done); window.print(); };
  return (
    <div className="narrow-rest" style={{ display: "grid", gap: 18 }}>
      <Hero framed photo="shaw" eyebrow="Operations / How this operates" title="One growth operation, measured in signed clients. *Here is a sample 90-day operating plan.*" lede="This page sets out how I would run the client acquisition program and where each part shows up in this dashboard. Everything on it is a plan or a demonstration. It contains no results, and the numbers in the rest of the dashboard are synthetic.">
        <div className="noprint" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginTop: 14 }}>
          <button className="chip" onClick={printPlan}><Printer size={14} aria-hidden /> Print the 90-day plan</button>
          <a className="chip" href={PORTFOLIO.linkedin} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} aria-hidden /> LinkedIn</a>        </div>
      </Hero>

      <section className="card tr-section tr-case" aria-labelledby="plan" style={{ display: "grid", gap: 16, padding: "26px clamp(18px, 3vw, 34px)" }}>
        <div><Eyebrow>Operating plan</Eyebrow><H id="plan">The first 90 days of a client acquisition program</H></div>
        <div className="grid-3" style={{ alignItems: "start" }}>
          {PLAN.map((p) => (
            <div key={p.id} style={{ display: "grid", gap: 8 }}>
              <div className="eyebrow">{p.when}</div>
              <h3 style={{ margin: 0 }}>{p.headline}</h3>
              <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 10 }}>
                {p.items.map((i) => <li key={i.text} style={{ fontSize: 14.5, borderTop: "1px solid var(--line)", paddingTop: 8 }}><span className="eyebrow" style={{ display: "block" }}>{i.area}</span>{i.text} <Link href={i.href} className="noprint">See it</Link></li>)}
              </ul>
            </div>
          ))}
        </div>
        <div style={{ display: "grid", gap: 6 }}><h3 style={{ margin: 0 }}>Four operating rules</h3>
          <ol style={{ margin: 0, paddingLeft: 22, display: "grid", gap: 4, fontSize: 15 }}>{PRINCIPLES.map((x) => <li key={x}>{x}</li>)}</ol></div>
      </section>



      <section className="card tr-section noprint" aria-labelledby="assets" style={{ display: "grid", gap: 8 }}>
        <H id="assets">Contact</H>
        <dl style={{ margin: 0, display: "grid", gap: 6, fontSize: 15 }}>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}><dt style={{ minWidth: 100, fontWeight: 600 }}>LinkedIn</dt><dd style={{ margin: 0 }}><a href={PORTFOLIO.linkedin} target="_blank" rel="noopener noreferrer">{PORTFOLIO.linkedin}</a></dd></div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}><dt style={{ minWidth: 100, fontWeight: 600 }}>Email</dt><dd style={{ margin: 0 }}><a href={`mailto:${PORTFOLIO.email}`}>{PORTFOLIO.email}</a></dd></div>
        </dl>
      </section>
    </div>
  );
}
