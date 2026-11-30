import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AnalyticsTimeseriesPreview } from "./preview";

export const dynamic = "force-dynamic";

/** Design-review fixture. Not part of the admin product surface. */
export default function AnalyticsTimeseriesPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Suspense fallback={<div className="admin-skel h-80 rounded-xl" />}>
      <AnalyticsTimeseriesPreview />
    </Suspense>
  );
}
