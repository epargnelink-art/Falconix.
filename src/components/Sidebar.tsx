import Link from "next/link";
import { LayoutDashboard, Building2, BookOpen, FileText, Clapperboard, Image as ImageIcon,
  Film, Palette, Settings } from "lucide-react";

const items = [
  { label: "Dashboard", href: "/", icon: LayoutDashboard },
  { label: "Departments", href: "/departments", icon: Building2, soon: true },
  { label: "Lessons", href: "/lessons", icon: BookOpen, soon: true },
  { label: "Script Studio", href: "/scripts", icon: FileText, soon: true },
  { label: "Scene Studio", href: "/scenes", icon: Clapperboard, soon: true },
  { label: "Media Library", href: "/media", icon: ImageIcon, soon: true },
  { label: "Video Production", href: "/production", icon: Film, soon: true },
  { label: "Brand Identity", href: "/brand", icon: Palette, soon: true },
  { label: "Settings", href: "/settings", icon: Settings, soon: true },
];

export default function Sidebar() {
  return (
    <aside className="hidden w-64 shrink-0 flex-col bg-slate-900 p-4 text-slate-200 md:flex">
      <div className="mb-8 flex items-center gap-3 px-2">
        <img src="/branding/falconix-small.png" alt="Falconix" className="h-10 w-10 rounded-lg object-contain" />
        <div>
          <div className="font-semibold text-white">Falconix</div>
          <div className="text-xs text-slate-400">Studio for Xom videos</div>
        </div>
      </div>
      <nav className="space-y-1">
        {items.map(({ label, href, icon: Icon, soon }) =>
          soon ? (
            <div key={label} className="flex items-center gap-3 rounded-lg px-3 py-2 text-slate-500">
              <Icon size={18} /> <span className="flex-1">{label}</span>
              <span className="rounded bg-slate-800 px-1.5 text-[10px] uppercase">Soon</span>
            </div>
          ) : (
            <Link key={label} href={href}
              className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-slate-800">
              <Icon size={18} /> {label}
            </Link>
          )
        )}
      </nav>
      <div className="mt-auto px-2 text-xs italic text-slate-400">« Vivez l'anglais. »</div>
    </aside>
  );
}
