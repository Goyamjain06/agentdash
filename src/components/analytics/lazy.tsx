"use client";
import dynamic from "next/dynamic";

/** Charts use the visitor's own clock and size, so they render in the browser only. */
export const LazyAnalytics = dynamic(() => import("./analytics"), {
  ssr: false,
  loading: () => <p className="py-24 text-center text-[13px] text-faint">Adding up the numbers…</p>,
});
