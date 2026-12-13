import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdminReportsViewPreview } from "./preview";

export const dynamic = "force-dynamic";

/** Design-review fixture for PR 3 report view. Not part of the admin product surface. */
export default function AdminReportsViewPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Suspense fallback={<div className="admin-skel h-80 rounded-xl" />}>
      <AdminReportsViewPreview />
    </Suspense>
  );
}
