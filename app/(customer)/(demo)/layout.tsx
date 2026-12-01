import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = { title: "Akun Saya", robots: { index: false, follow: false } };

export default function DemoLayout({ children }: { children: React.ReactNode }) {
  if (process.env.COMMERCE_DEMO !== "true") notFound();
  return children;
}
