import type { ReactNode } from "react";
import { RootShell, rootMetadata, rootViewport } from "@/components/experience/RootShell";
import "../globals.css";

export const metadata = rootMetadata;
export const viewport = rootViewport;

export default function RootLayout({ children }: { children: ReactNode }) {
  return <RootShell locale="es">{children}</RootShell>;
}
