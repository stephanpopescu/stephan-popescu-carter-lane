"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment } from "react";
import { NAV } from "@/config/nav";
import { PHOTOS } from "@/data/photos";
import { Skyline, Streetscape } from "./art/Housing";

export type Hub = "ov" | "mk" | "ld" | "ls";
export const HUB_OF_GROUP: Hub[] = ["ov", "mk", "ld", "ls"];
export const HUB_NAME: Record<Hub, string> = { ov: "Overview", mk: "Marketing Hub", ld: "Leads and Agent Growth", ls: "Leadership" };
export function hubOf(path: string): Hub {
  const p = path.replace(/\/$/, "") || "/";
  if (p === "/" || p.startsWith("/neighbourhoods")) return "ov";
  if (p.startsWith("/marketing")) return "mk";
  if (p.startsWith("/leads")) return "ld";
  return "ls";
}
export interface Figure { n: string; l: string; tag?: string }
export interface HeroProps {
  eyebrow?: string;
  /** Use *asterisks* around the one phrase to set in italics. */
  title: string;
  lede?: React.ReactNode;
  action?: { href: string; label: string };
  figures?: Figure[];
  /** Photo key from src/data/photos.ts. Falls back to line art when missing. */
  photo?: string;
  art?: "streets" | "skyline" | "none";
  /** Full-width signature visual under the text. */
  wide?: React.ReactNode;
  /** Right-hand signature visual in place of a photo. */
  visual?: React.ReactNode;
  tone?: "field" | "light";
  /** Photo sits in a framed panel on the right instead of bleeding off the edge. */
  framed?: boolean;
  streets?: ("row" | "detached" | "semi" | "tower" | "laneway")[];
  children?: React.ReactNode;
}
const em = (s: string) => s.split("*").map((t, i) => (i % 2 ? <em key={i}>{t}</em> : <Fragment key={i}>{t}</Fragment>));

function PhotoLayer({ k }: { k: string }) {
  const p = PHOTOS[k]; if (!p) return null; const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="hero-photo" src={`${base}/img/photos/${p.file}`} srcSet={`${base}/img/photos/${p.file.replace(".jpg", "-sm.jpg")} 720w, ${base}/img/photos/${p.file} 1400w`} sizes="(max-width: 960px) 100vw, 58vw" alt={p.alt} fetchPriority="high" decoding="async" onError={(e) => { e.currentTarget.style.display = "none"; }} />;
}

export function Hero({ eyebrow, title, lede, action, figures, photo, art, wide, visual, tone = "field", framed, streets, children }: HeroProps) {
  const hub = hubOf(usePathname() || "/");
  const hasPhoto = !!(photo && PHOTOS[photo]);
  return (
    <header className={`hero ${hub} ${tone}${wide ? " has-wide" : ""}${framed ? " framed" : ""}`}>
      {(photo ? hasPhoto : art ? art !== "none" : !visual && !wide) && (
        <div className="hero-bg" aria-hidden={!hasPhoto || undefined}>
          {hasPhoto ? <PhotoLayer k={photo!} /> : art === "skyline" ? <Skyline line="currentColor" className="hero-line sky" /> : art === "streets" || (!art && !hasPhoto) ? <Streetscape line="currentColor" order={streets} className="hero-line" /> : null}
        </div>
      )}
      <div className={`hero-grid${visual ? " has-visual" : ""}`}>
        <div className="hero-text">
          {eyebrow && <div className="hero-eyebrow">{eyebrow}</div>}
          <h1>{em(title)}</h1>
          {lede && <p className="hero-lede">{lede}</p>}
          {action && <Link href={action.href} className="btn gold">{action.label}</Link>}
          {children}
        </div>
        {visual && <div className="hero-visual">{visual}</div>}
      </div>
      {wide && <div className="hero-wide">{wide}</div>}
      {figures && (
        <dl className="hero-figs">
          {figures.map((f) => (<div key={f.l}><dt>{f.l}{f.tag && <span className="tag">{f.tag}</span>}</dt><dd className="figure">{f.n}</dd></div>))}
        </dl>
      )}
    </header>
  );
}
export const HUB_GROUP = NAV.map((g, i) => ({ title: g.title, hub: HUB_OF_GROUP[i] }));
