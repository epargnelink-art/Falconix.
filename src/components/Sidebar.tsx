"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { NAV } from "@/lib/nav";
import EngineStatus from "@/components/EngineStatus";

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const [path, setPath] = useState<string | null>(null);

  // Only read the router path after mount so static prerender never calls the hook
  useEffect(() => {
    setPath(pathname);
  }, [pathname]);

  return (
    <nav className="space-y-1">
      {NAV.map(({ label, href, live }) => {
        const active =
          path !== null && (href === "/" ? path === "/" : path.startsWith(href));
        return live ? (
          <Link
            key={label}
            href={href}
            onClick={onNavigate}
            className={`block rounded-lg px-3 py-2 ${
              active ? "bg-slate-800 text-white" : "hover:bg-slate-800"
            }`}
          >
            {label}
          </Link>
        ) : (
          <div key={label} className="flex items-center rounded-lg px-3 py-2 text-slate-500">
            <span className="flex-1">{label}</span>
            <span className="rounded bg-slate-800 px-1.5 text-[10px] uppercase">Soon</span>
          </div>
        );
      })}
    </nav>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-3 px-2">
      <img
        src="/branding/falconix-small.png"
        alt="Falconix"
        className="h-10 w-10 rounded-lg object-contain"
      />
      <div>
        <div className="font-semibold text-white">Falconix</div>
        <div className="text-xs text-slate-400">Studio for Xom videos</div>
      </div>
    </div>
  );
}

export default function Sidebar() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <header className="fixed inset-x-0 top-0 z-30 flex items-center justify-between bg-slate-900 p-3 text-slate-200 md:hidden">
        <Brand />
        <button onClick={() => setOpen(true)} aria-label="Open menu">
          <Menu />
        </button>
      </header>
      {open && (
        <div className="fixed inset-0 z-40 bg-slate-900/95 p-4 text-slate-200 md:hidden">
          <div className="mb-6 flex items-center justify-between">
            <Brand />
            <button onClick={() => setOpen(false)} aria-label="Close menu">
              <X />
            </button>
          </div>
          <NavList onNavigate={() => setOpen(false)} />
        </div>
      )}
      <aside className="hidden w-64 shrink-0 flex-col bg-slate-900 p-4 text-slate-200 md:flex">
        <div className="mb-8">
          <Brand />
        </div>
        <NavList />
        <div className="mt-auto"><EngineStatus /></div>
        <div className="px-2 text-xs italic text-slate-400">« Vivez l'anglais. »</div>
      </aside>
    </>
  );
}
