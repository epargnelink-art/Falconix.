import { Suspense } from "react";
import DashboardContent from "@/components/DashboardContent";

export default function Dashboard() {
  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="text-slate-500">Francis DABOU, English Coach from Xom</p>
      </header>
      <Suspense fallback={<p className="text-slate-500">Loading…</p>}>
        <DashboardContent />
      </Suspense>
    </div>
  );
}
