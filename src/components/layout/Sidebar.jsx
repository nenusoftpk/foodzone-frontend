"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useDispatch, useSelector } from "react-redux";
import { ChevronsLeft, ChevronsRight, LogOut, UtensilsCrossed, X, CreditCard, Settings, Users } from "lucide-react";
import { NAV_GROUPS } from "@/constants/navigation";
import { toggleCollapsed, setMobileOpen } from "@/redux/slices/uiSlice";
import { clearUser } from "@/redux/slices/authSlice";
import { dataApi } from "@/redux/api/dataApi";
import { usePermission } from "@/hooks/usePermission";
import { Avatar } from "@/components/common";
import { cn } from "@/utils/cn";

const SUPER_ADMIN_GROUPS = [{
  title: "Super admin", items: [
    { href: "/superadmin/users", label: "Users", icon: Users },
    { href: "/superadmin/subscriptions", label: "Subscriptions", icon: CreditCard },
    { href: "/superadmin/settings", label: "Settings", icon: Settings },
  ]
}];

export default function Sidebar() {
  const path = usePathname(); const d = useDispatch(); const router = useRouter();
  const { collapsed, mobileOpen } = useSelector((s) => s.ui); const { can, user } = usePermission();
  const logout = async () => { await d(dataApi.endpoints.runOp.initiate({ op: "logout", payload: {} })); d(clearUser()); router.replace("/login"); };
  const groups = user?.role === "super_admin"
    ? SUPER_ADMIN_GROUPS
    : NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => can(i.perm)) })).filter((g) => g.items.length);
  const active = (i) => (i.exact ? path === i.href : path === i.href || path.startsWith(i.href + "/")) && !(i.href === "/income-expenses" && path.startsWith("/income-expenses/"));
  const slim = collapsed && !mobileOpen;
  return (
    <>
      {mobileOpen && <div className="no-print fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={() => d(setMobileOpen(false))} />}
      <aside className={cn("no-print fixed inset-y-0 left-0 z-50 flex flex-col bg-sidebar text-slate-300 transition-all lg:static", mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0", slim ? "w-[250px] lg:w-[72px]" : "w-[250px]")}>
        <div className="flex h-16 shrink-0 items-center gap-2 px-4">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary text-ink"><UtensilsCrossed size={20} /></span>
          {!slim && <div className="min-w-0 flex-1"><div className="font-bold text-white">Restaurant <span className="text-primary">POS</span></div><div className="truncate text-[11px] text-slate-400">{user?.businessName}</div></div>}
          <button type="button" aria-label="Close menu" className="p-1 lg:hidden" onClick={() => d(setMobileOpen(false))}><X size={20} /></button>
        </div>
        <nav className="min-h-0 flex-1 space-y-3 overflow-y-auto px-2 py-2">
          {groups.map((g) => (
            <div key={g.title}>
              {!slim && <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{g.title}</div>}
              {g.items.map((i) => {
                const Icon = i.icon; const on = active(i); return (
                  <Link key={i.href} href={i.href} title={slim ? i.label : undefined} onClick={() => d(setMobileOpen(false))} className={cn("mb-0.5 flex items-center gap-3 rounded-lg px-3 py-2.5 text-[14px] font-medium", on ? "bg-primary text-ink" : "hover:bg-sidebar-hover", slim && "justify-center")}>
                    <Icon size={19} className="shrink-0" />{!slim && <span className="truncate">{i.label}</span>}
                  </Link>);
              })}
            </div>
          ))}
        </nav>
        <div className="shrink-0 border-t border-white/10 p-2">
          <button type="button" onClick={() => d(toggleCollapsed())} className="mb-2 hidden w-full items-center justify-center gap-2 rounded-lg py-2 hover:bg-sidebar-hover lg:flex" aria-label="Toggle sidebar">{collapsed ? <ChevronsRight size={18} /> : <><ChevronsLeft size={18} /><span>Collapse</span></>}</button>
          <div className={cn("flex items-center gap-2 rounded-lg bg-sidebar-hover p-2", slim && "justify-center")}>
            <Link href="/profile" onClick={() => d(setMobileOpen(false))}><Avatar name={user?.name} src={user?.photo} size={34} /></Link>
            {!slim && <div className="min-w-0 flex-1"><div className="truncate text-[13px] font-semibold text-white">{user?.name}</div><div className="truncate text-[11px] text-slate-400">{user?.designation || user?.role}</div></div>}
            <button type="button" title="Logout" aria-label="Logout" onClick={logout} className="rounded-lg p-1.5 hover:bg-white/10"><LogOut size={17} /></button>
          </div>
        </div>
      </aside>
    </>
  );
}
