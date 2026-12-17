import type { Metadata } from "next";
import "@fontsource-variable/newsreader";
import "@fontsource/instrument-sans/400.css";
import "@fontsource/instrument-sans/500.css";
import "@fontsource/instrument-sans/600.css";
import "@fontsource/instrument-serif";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { OpsProvider } from "@/components/OpsProvider";
import { SimProvider } from "@/components/SimProvider";
import { Shell } from "@/components/Shell";

export const metadata: Metadata = {
  title: "Halden & Rowe Growth Intelligence | Portfolio demonstration",
  icons: { icon: `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/favicon.svg` },
  robots: { index: false, follow: false },
  description: "A portfolio demonstration of a growth marketing operating system for a fictional Toronto real estate team. Illustrative demo data.",
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-CA"><head>{["core", "leads", "touches"].map((n) => <link key={n} rel="preload" as="fetch" crossOrigin="anonymous" href={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/data/${n}.json`} />)}</head><body><Providers><SimProvider><OpsProvider><Shell>{children}</Shell></OpsProvider></SimProvider></Providers></body></html>
  );
}
