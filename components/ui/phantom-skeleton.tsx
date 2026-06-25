"use client";

import { createElement, useEffect, type CSSProperties, type ReactNode } from "react";
import type { PhantomUiAttributes } from "@aejkatappaja/phantom-ui";
import { cn } from "@/lib/utils";

let phantomUiImport: Promise<unknown> | null = null;

function loadPhantomUi() {
  phantomUiImport ??= import("@aejkatappaja/phantom-ui");
  return phantomUiImport;
}

type PhantomSkeletonProps = Omit<
  PhantomUiAttributes,
  "children" | "class" | "style" | "loading"
> & {
  children: ReactNode;
  className?: string;
  loading?: boolean;
  style?: CSSProperties;
};

export function PhantomSkeleton({
  children,
  className,
  loading = true,
  animation = "shimmer",
  duration = 1.45,
  reveal = 0.16,
  stagger = 0.012,
  "fallback-radius": fallbackRadius = 6,
  "loading-label": loadingLabel = "Memuat konten",
  style,
  ...props
}: PhantomSkeletonProps) {
  useEffect(() => {
    void loadPhantomUi();
  }, []);

  return createElement(
    "phantom-ui",
    {
      ...props,
      loading,
      animation,
      duration,
      reveal,
      stagger,
      "fallback-radius": fallbackRadius,
      "loading-label": loadingLabel,
      "aria-busy": loading,
      className: cn("block", className),
      style,
      suppressHydrationWarning: true,
    },
    children,
  );
}
