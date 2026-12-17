"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { PageHead } from "./leads/common";
import { GROUPS, METRICS } from "@/data/metrics";
import { COLORS } from "./ui";

export function MetricsDictionary() {
  const [q, setQ] = useState(""); const [g, setG] = useState<string>("All");
  const rows = useMemo(() => METRICS.filter((m) => (g === "All" || m.group === g) && (!q.trim() || `${m.name} ${m.definition} ${m.calc} ${m.notAre}`.toLowerCase().includes(q.trim().toLowerCase()))), [q, g]);
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <PageHead art="streets" streets={["tower", "row", "tower", "semi"]} headline="Every number on this dashboard has one definition. *Read it before you quote it.*" title="Metrics Dictionary" sub="What each number means, how it is calculated and what it does not mean. Every page reads from one calculation layer, and tests check that totals match their detail tables." />
      <section className="card" aria-label="Search and filter" style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "end" }}>
        <label style={{ display: "grid", gap: 3, fontSize: 13, flex: "1 1 260px" }}>Search the dictionary<input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="For example: cost per signed client" /></label>
        <div role="group" aria-label="Filter by group" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {["All", ...GROUPS].map((x) => <button key={x} className="chip" aria-pressed={g === x} onClick={() => setG(x)} style={g === x ? { background: COLORS.deep, color: "#fff", borderColor: COLORS.deep } : undefined}>{x}</button>)}
        </div>
        <div className="muted" role="status" style={{ fontSize: 13 }}>{rows.length} of {METRICS.length} metrics</div>
      </section>
      {rows.length === 0 && <div className="card muted">No metric matches. Clear the search or choose another group.</div>}
      <div className="grid-2">
        {rows.map((m) => (
          <article key={m.id} id={m.id} className="card" style={{ display: "grid", gap: 6, alignContent: "start" }}>
            <div className="eyebrow">{m.group}</div>
            <h2 style={{ fontSize: 20 }}>{m.name}</h2>
            <p style={{ margin: 0, fontSize: 14.5 }}>{m.definition}</p>
            <p style={{ margin: 0, fontSize: 14 }}><strong>How it is calculated.</strong> {m.calc}</p>
            <p style={{ margin: 0, fontSize: 14 }}><strong>What it is not.</strong> {m.notAre}</p>
            <div className="muted" style={{ fontSize: 13 }}>Used on <Link href={m.href}>{m.page}</Link></div>
          </article>
        ))}
      </div>
    </div>
  );
}
