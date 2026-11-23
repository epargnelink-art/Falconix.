"use client";
import { useEffect, useState } from "react";

export default function EngineStatus() {
  const [online, setOnline] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    async function ping() {
      try {
        const r = await fetch("http://127.0.0.1:8765/health", {
          cache: "no-store",
          signal: AbortSignal.timeout(2000),
        });
        if (alive) setOnline(r.ok);
      } catch {
        if (alive) setOnline(false);
      }
    }
    ping();
    const t = setInterval(ping, 10000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  const dot = online ? "bg-emerald-400" : online === false ? "bg-slate-600" : "bg-slate-700";
  const text = online === null ? "Checking engine…" : online ? "Engine online" : "Engine offline";

  return (
    <div className="flex items-center gap-2 px-2 pb-3 text-xs text-slate-400">
      <span className={`h-2 w-2 rounded-full ${dot}`} />
      {text}
    </div>
  );
}
