// Original line illustrations of Toronto housing types. Drawn for this project, no third-party artwork.
type P = { line?: string; fill?: string; accent?: string; className?: string; title?: string };
const base = (line: string) => ({ fill: "none", stroke: line, strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const });

/** Victorian bay-and-gable row house, the classic downtown and Annex front. */
export function RowHouse({ line = "currentColor", fill = "transparent", accent = "#D9B77A", className, title }: P) {
  return (
    <svg viewBox="0 0 200 170" className={className} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <g {...base(line)}>
        <path d="M30 150V62L100 18l70 44v88" fill={fill} />
        <path d="M30 150h140M18 150h164" />
        <path d="M100 18v10M62 44l38 24 38-24" />
        <path d="M52 150V98h42v52M52 98l21-14 21 14" />
        <path d="M60 112h26v22H60zM73 112v22M60 123h26" />
        <rect x="112" y="92" width="36" height="30" /><path d="M130 92v30M112 107h36" />
        <rect x="112" y="128" width="36" height="22" fill="none" />
        <path d="M84 150v-8M92 150v-6M100 150v-4M108 150v-6" />
        <circle cx="100" cy="46" r="6" stroke={accent} />
      </g>
    </svg>
  );
}
/** Detached two-storey house with a front porch, common in Bloor West Village and Forest Hill. */
export function Detached({ line = "currentColor", fill = "transparent", accent = "#D9B77A", className, title }: P) {
  return (
    <svg viewBox="0 0 220 170" className={className} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <g {...base(line)}>
        <path d="M30 150V84h160v66M20 150h180" fill={fill} />
        <path d="M22 84l88-56 88 56M60 62l50-34M110 28V14h12v18" />
        <rect x="48" y="96" width="30" height="26" /><path d="M63 96v26M48 109h30" />
        <rect x="142" y="96" width="30" height="26" /><path d="M157 96v26M142 109h30" />
        <path d="M94 150v-40h32v40" /><path d="M94 110h32" />
        <path d="M84 110l26-14 26 14" stroke={accent} />
        <path d="M40 150v-24M40 126h50M180 150v-24" />
        <path d="M96 66h28v14H96z" />
      </g>
    </svg>
  );
}
/** Semi-detached pair, mirrored. */
export function Semi({ line = "currentColor", fill = "transparent", accent = "#D9B77A", className, title }: P) {
  return (
    <svg viewBox="0 0 240 170" className={className} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <g {...base(line)}>
        <path d="M20 150V80l50-38 50 38v70M120 150V80l50-38 50 38v70M12 150h216" fill={fill} />
        <path d="M120 80V42M70 42V30M170 42V30" />
        <rect x="36" y="96" width="24" height="22" /><rect x="80" y="96" width="24" height="22" />
        <rect x="136" y="96" width="24" height="22" /><rect x="180" y="96" width="24" height="22" />
        <path d="M54 150v-24h26v24M140 150v-24h26v24" />
        <path d="M50 66h18v10H50zM172 66h18v10h-18z" />
        <circle cx="120" cy="62" r="5" stroke={accent} />
      </g>
    </svg>
  );
}
/** Condo tower, a repeating window grid with a setback crown. */
export function Tower({ line = "currentColor", fill = "transparent", accent = "#D9B77A", className, title }: P) {
  const rows = [48, 64, 80, 96, 112, 128];
  return (
    <svg viewBox="0 0 160 190" className={className} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <g {...base(line)}>
        <path d="M44 170V40h72v130M54 40V24h52v16M70 24V12h20v12M80 12V4" fill={fill} />
        <path d="M24 170h112" />
        {rows.map((y) => [54, 74, 94].map((x) => <rect key={`${x}${y}`} x={x} y={y} width="12" height="9" />))}
        <path d="M70 170v-18h20v18" stroke={accent} />
        <path d="M44 150H30v20M116 150h14v20" />
      </g>
    </svg>
  );
}
/** Laneway suite behind a main house: low box, garage door, fence. */
export function Laneway({ line = "currentColor", fill = "transparent", accent = "#D9B77A", className, title }: P) {
  return (
    <svg viewBox="0 0 220 150" className={className} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <g {...base(line)}>
        <path d="M40 130V70h140v60M30 130h160M40 70l70-26 70 26" fill={fill} />
        <rect x="56" y="92" width="44" height="38" /><path d="M56 104h44M56 116h44" />
        <rect x="120" y="86" width="40" height="28" /><path d="M140 86v28M120 100h40" />
        <path d="M110 44V32h10v14" />
        <path d="M10 130V106M24 130V106M4 112h28" stroke={accent} />
        <path d="M190 130V106M204 130V106M184 112h30" stroke={accent} />
      </g>
    </svg>
  );
}
export const HOUSE_TYPES = [
  { key: "row", label: "Row house", Art: RowHouse },
  { key: "detached", label: "Detached", Art: Detached },
  { key: "semi", label: "Semi-detached", Art: Semi },
  { key: "tower", label: "Condo tower", Art: Tower },
  { key: "laneway", label: "Laneway suite", Art: Laneway },
] as const;

/** A street of the five types on one baseline, for hero backdrops. */
export function Streetscape({ line = "currentColor", accent = "#D9B77A", className, order }: P & { order?: (typeof HOUSE_TYPES)[number]["key"][] }) {
  const items = (order ?? ["detached", "row", "tower", "semi", "laneway"]).map((k) => HOUSE_TYPES.find((h) => h.key === k)!);
  return (
    <div className={className} aria-hidden style={{ display: "flex", alignItems: "flex-end", gap: 10, color: line }}>
      {items.map(({ key, Art }, i) => <Art key={`${key}-${i}`} line={line} accent={accent} className="street-art" {...(i % 2 ? {} : {})} />)}
    </div>
  );
}

/** Toronto skyline line drawing: tower with pod, bank towers, lake line. Original, not traced. */
export function Skyline({ line = "currentColor", accent = "#D9B77A", className }: P) {
  return (
    <svg viewBox="0 0 520 200" className={className} aria-hidden preserveAspectRatio="xMidYMax meet">
      <g {...base(line)}>
        <path d="M10 170h500" />
        <path d="M250 170V70M246 170V74M254 170V74M250 70V18M250 100h0" />
        <ellipse cx="250" cy="82" rx="14" ry="6" stroke={accent} />
        <path d="M236 82l-4 6h36l-4-6" />
        <path d="M60 170V110h32v60M96 170V88h26v82M126 170V120h24v50" />
        <path d="M290 170V96h30v74M324 170V120h26v50M354 170V74h34v96M392 170V108h30v62M426 170V130h28v52" />
        <path d="M200 170V126h34v44" />
        <path d="M70 124h12M70 136h12M70 148h12M104 102h10M104 116h10M104 130h10M104 144h10M364 90h14M364 104h14M364 118h14M364 132h14M364 146h14" />
        <path d="M20 184h120M180 184h160M380 184h120" stroke={accent} />
      </g>
    </svg>
  );
}
