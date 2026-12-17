// Signature visuals used inside page heroes. Each is data-driven, labelled directly, and has a list equivalent for small screens and screen readers.
const n0 = (n: number) => Math.round(n).toLocaleString("en-CA");

export interface Stage { label: string; count: number }
export function RibbonFunnel({ stages, summary }: { stages: Stage[]; summary: string }) {
  const W = 1200, H = 210, n = stages.length; if (n < 2) return null;
  const mx = Math.max(...stages.map((s) => s.count), 1);
  const cx = stages.map((_, i) => 60 + (i * (W - 120)) / (n - 1)); const cy = H / 2 - 18;
  const hs = stages.map((s) => Math.max(3, (s.count / mx) * (H - 80)));
  let d = `M${cx[0]},${cy - hs[0] / 2}`;
  for (let i = 1; i < n; i++) { const m = (cx[i - 1] + cx[i]) / 2; d += ` C${m},${cy - hs[i - 1] / 2} ${m},${cy - hs[i] / 2} ${cx[i]},${cy - hs[i] / 2}`; }
  d += ` L${cx[n - 1]},${cy + hs[n - 1] / 2}`;
  for (let i = n - 1; i > 0; i--) { const m = (cx[i - 1] + cx[i]) / 2; d += ` C${m},${cy + hs[i] / 2} ${m},${cy + hs[i - 1] / 2} ${cx[i - 1]},${cy + hs[i - 1] / 2}`; }
  d += "Z";
  return (
    <div className="sig">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" aria-hidden className="sig-svg" style={{ display: "block" }}>
        <defs><linearGradient id="rf" x1="0" x2="1"><stop offset="0" stopColor="#D9B77A" stopOpacity="0.95" /><stop offset="1" stopColor="#8C7650" stopOpacity="0.6" /></linearGradient></defs>
        <path d={d} fill="url(#rf)" />
        {stages.map((s, i) => (
          <g key={s.label}>
            <line x1={cx[i]} x2={cx[i]} y1={cy - hs[i] / 2} y2={cy + hs[i] / 2} stroke="#262824" strokeOpacity=".35" />
            <text x={cx[i]} y={H - 30} fill="#fff" fontSize="14" textAnchor="middle">{s.label}</text>
            <text x={cx[i]} y={H - 9} fill="#fff" fontSize="16" fontWeight="600" textAnchor="middle">{n0(s.count)}</text>
            {i > 0 && stages[i - 1].count > 0 && Math.min(hs[i], hs[i - 1]) > 16 && <text x={(cx[i - 1] + cx[i]) / 2} y={cy + 5} fill="#262824" fontSize="13" fontWeight="600" textAnchor="middle">{Math.round((s.count / stages[i - 1].count) * 100)}%</text>}
          </g>
        ))}
      </svg>
      <ol className="sig-list" aria-label={summary}>{stages.map((s, i) => <li key={s.label}><span>{s.label}</span><b>{n0(s.count)}</b>{i > 0 && stages[i - 1].count > 0 && <em>{Math.round((s.count / stages[i - 1].count) * 100)}% of the stage above</em>}</li>)}</ol>
    </div>
  );
}

export interface Lane { label: string; count: number; color?: string }
/** Proportional pipeline lanes. Width follows the count, with a floor so small stages stay readable. */
export function PipelineLanes({ lanes, summary, dark = false }: { lanes: Lane[]; summary: string; dark?: boolean }) {
  const w = lanes.map((l) => Math.sqrt(Math.max(l.count, 0))); const tot = w.reduce((a, b) => a + b, 0) || 1;
  const ramp = ["#7A6544", "#6B5838", "#B5573B", "#A04A30", "#8F4029", "#7A3624", "#5A3A26", "#3E3123", "#262824"];
  return (
    <div>
    <div className="lanes" role="list" aria-label={summary}>
      {lanes.map((l, i) => (
        <div key={l.label} role="listitem" className="lane" style={{ flex: `${Math.max((w[i] / tot) * 100, 10)} 1 0`, background: l.color ?? ramp[i % ramp.length], color: "#fff" }}>
          <b className="figure">{n0(l.count)}</b><span>{l.label}</span>
        </div>
      ))}
    </div>
      <p className="lane-note">Lane width follows the square root of the count so small stages stay readable.</p>
      <style>{`.lane-note{flex-basis:100%;margin:6px 0 0;font-size:12px;opacity:.8}.lanes{display:flex;gap:3px;min-height:96px;border-radius:12px;overflow:hidden}.lane{padding:12px 14px;display:flex;flex-direction:column;justify-content:flex-end;min-width:0}.lane b{font-weight:400;font-size:clamp(24px,2.4vw,36px)}.lane span{font-size:13px;overflow-wrap:normal;word-break:normal;hyphens:manual}.lane{min-width:84px}@media(max-width:700px){.lanes{flex-wrap:wrap}.lane{flex:1 1 40% !important}}`}</style>
    </div>
  );
}

export interface SankeyChannel { name: string; color: string; value: number; stages: number[] }
/** Channel families carried through stages to signed clients. `stages[i]` is the count that reached stage i for that channel (first = leads). */
export function Sankey({ channels, stageNames, summary }: { channels: SankeyChannel[]; stageNames: string[]; summary: string }) {
  const W = 720, H = 400, padT = 34, innerH = H - padT - 12, gap = 8;
  const tot = channels.reduce((a, c) => a + c.value, 0) || 1; const k = stageNames.length;
  const colX = (i: number) => 290 + (i * (W - 290 - 46)) / (k - 1);
  const stageTot = stageNames.map((_, i) => channels.reduce((a, c) => a + (c.stages[i] ?? 0), 0));
  const scale = (innerH - gap * (channels.length - 1)) / tot;
  const stackPos = (hs: number[], start: number) => hs.map((_, i) => start + hs.slice(0, i).reduce((a, b) => a + b, 0) + gap * i);
  const lh = channels.map((c) => Math.max(4, c.value * scale)); const ly = stackPos(lh, padT);
  const left = lh.map((h, i) => ({ y: ly[i], h }));
  const stageScale = () => (innerH - gap * (channels.length - 1)) / (stageTot[0] || 1);
  // per stage, stack each channel with the same gap so bands stay aligned
  const stack = stageNames.map((_, i) => { const hs = channels.map((c) => Math.max(1.5, (c.stages[i] ?? 0) * stageScale())); const ys = stackPos(hs, padT + (innerH - (stageTot[i] * stageScale() + gap * (channels.length - 1))) / 2); return hs.map((h, j) => ({ y: ys[j], h })); });
  return (
    <div className="sig">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" aria-hidden className="sig-svg" style={{ display: "block" }}>
        {channels.map((c, ci) => {
          const lh = left[ci];
          const segs = [{ x: 180, y: lh.y, h: lh.h }, ...stack.map((s, i) => ({ x: colX(i), y: s[ci].y, h: s[ci].h }))];
          return segs.slice(0, -1).map((a, i) => { const b = segs[i + 1]; const ax = i === 0 ? 180 : a.x + 14; const m = (ax + b.x) / 2; return <path key={`${ci}-${i}`} d={`M${ax},${a.y} C${m},${a.y} ${m},${b.y} ${b.x},${b.y} L${b.x},${b.y + b.h} C${m},${b.y + b.h} ${m},${a.y + a.h} ${ax},${a.y + a.h}Z`} fill={c.color} fillOpacity={0.62} />; });
        })}
        {channels.map((c, ci) => <g key={c.name}><rect x={164} y={left[ci].y} width={16} height={left[ci].h} rx="3" fill={c.color} /><text x={156} y={left[ci].y + left[ci].h / 2 + 5} fill="#fff" fontSize="14" textAnchor="end">{c.name}</text></g>)}
        {stageNames.map((s, i) => (<g key={s}><rect x={colX(i)} y={padT + (innerH - stageTot[i] * stageScale() - gap * (channels.length - 1)) / 2} width={14} height={stageTot[i] * stageScale() + gap * (channels.length - 1)} rx="3" fill="#E3E9E1" fillOpacity=".92" /><text x={colX(i) + 7} y={18} fill="#fff" fontSize="14" textAnchor="middle">{s}</text></g>))}
      </svg>
      <ol className="sig-list" aria-label={summary}>{channels.map((c) => <li key={c.name}><span><i style={{ background: c.color }} />{c.name}</span><b>{n0(c.value)} leads</b><em>{n0(c.stages[k - 1] ?? 0)} signed</em></li>)}</ol>
    </div>
  );
}
