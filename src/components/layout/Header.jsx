"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Bell, Maximize, Menu, Search, Wifi, WifiOff, Database, ChevronDown, User, LogOut } from "lucide-react";
import { setMobileOpen, toggleCollapsed } from "@/redux/slices/uiSlice";
import { clearUser } from "@/redux/slices/authSlice";
import { dataApi, useListQuery, useQueryOpQuery } from "@/redux/api/dataApi";
import { usePermission } from "@/hooks/usePermission";
import { useDebounce } from "@/hooks/useDebounce";
import { Avatar } from "@/components/common";
import { cn } from "@/utils/cn";
const shiftNow = () => { const h = new Date(Date.now() + 5 * 3600000).getUTCHours(); return h >= 8 && h < 16 ? "Morning" : h >= 16 ? "Evening" : "Night"; };
function GlobalSearch() {
  const [q, setQ] = useState(""); const dq = useDebounce(q, 300); const [open, setOpen] = useState(false); const ref = useRef(null); const router = useRouter();
  const { data } = useQueryOpQuery({ op: "globalSearch", payload: { q: dq } }, { skip: dq.trim().length < 2 });
  useEffect(() => { const f = (e) => !ref.current?.contains(e.target) && setOpen(false); document.addEventListener("mousedown", f); return () => document.removeEventListener("mousedown", f); }, []);
  const groups = data?.data || [];
  return (
    <div ref={ref} className="relative hidden min-w-0 max-w-sm flex-1 md:block">
      <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
      <input className="input pl-9" placeholder="Search orders, customers, items…" value={q} onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true); }} />
      {open && dq.trim().length >= 2 && <div className="card absolute left-0 right-0 top-11 z-50 max-h-96 overflow-y-auto p-2">{!groups.length ? <p className="p-3 text-muted">No results</p> : groups.map((g) => <div key={g.group}><div className="px-2 py-1 text-[11px] font-semibold uppercase text-muted">{g.group}</div>{g.items.map((i) => <button key={i.id} type="button" onClick={() => { setOpen(false); setQ(""); router.push(i.href); }} className="block w-full rounded-lg px-2 py-1.5 text-left hover:bg-slate-100"><div className="font-medium">{i.title}</div><div className="text-[12px] text-muted">{i.sub}</div></button>)}</div>)}</div>}
    </div>
  );
}
export default function Header() {
  const d = useDispatch(); const router = useRouter(); const { user, can } = usePermission(); const { online, offline, pending } = useSelector((s) => s.sync);
  const [menu, setMenu] = useState(false); const mref = useRef(null);
  const { data: n } = useListQuery({ entity: "notifications", params: { filters: { read: 0 }, limit: 1 } }, { skip: !can("notifications.view") });
  const unread = n?.pagination?.total || 0;
  useEffect(() => { const f = (e) => !mref.current?.contains(e.target) && setMenu(false); document.addEventListener("mousedown", f); return () => document.removeEventListener("mousedown", f); }, []);
  const logout = async () => { await d(dataApi.endpoints.runOp.initiate({ op: "logout", payload: {} })); d(clearUser()); router.replace("/login"); };
  const fs = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.());
  return (
    <header className="no-print flex h-16 shrink-0 items-center gap-2 border-b border-border bg-white px-3 sm:gap-3 sm:px-5">
      <button type="button" aria-label="Menu" className="rounded-lg p-2 hover:bg-slate-100" onClick={() => (window.innerWidth >= 1024 ? d(toggleCollapsed()) : d(setMobileOpen(true)))}><Menu size={20} /></button>
      <div className="min-w-0"><div className="truncate font-bold leading-tight">{user?.businessName}</div><div className="hidden text-[12px] text-muted sm:block">Main Branch</div></div>
      <span className="hidden items-center gap-1.5 rounded-full border border-border px-3 py-1 text-[12px] font-medium lg:flex"><span className="h-2 w-2 rounded-full bg-success" />Shift: {shiftNow()}</span>
      <GlobalSearch />
      <div className="ml-auto flex items-center gap-1 sm:gap-2">
        <span title={online ? "Online" : "Offline — working from the local database"} className={cn("hidden items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-medium sm:flex", online ? "bg-green-100 text-green-800" : "bg-orange-100 text-orange-800")}>{online ? <Wifi size={14} /> : <WifiOff size={14} />}{online ? "Online" : "Offline"}</span>
        <span title={offline.message || "Records are saved in this browser's local database"} className="hidden items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[12px] font-medium text-slate-700 xl:flex"><Database size={14} />{offline.state === "ready" ? "Offline Ready" : offline.state === "preparing" ? "Preparing…" : offline.state === "failed" ? "Offline prep failed" : "Saved Locally"}</span>
        {pending > 0 && <span className="rounded-full bg-yellow-100 px-2 py-1 text-[12px]">{pending} pending</span>}
        {can("notifications.view") && <Link href="/notifications" aria-label="Notifications" className="relative rounded-lg p-2 hover:bg-slate-100"><Bell size={20} />{unread > 0 && <span className="absolute right-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">{unread}</span>}</Link>}
        <button type="button" aria-label="Fullscreen" className="hidden rounded-lg p-2 hover:bg-slate-100 sm:block" onClick={fs}><Maximize size={19} /></button>
        <div className="relative" ref={mref}>
          <button type="button" onClick={() => setMenu(!menu)} className="flex items-center gap-2 rounded-lg p-1 hover:bg-slate-100"><Avatar name={user?.name} src={user?.photo} size={34} /><span className="hidden text-left sm:block"><span className="block text-[13px] font-semibold leading-tight">{user?.name}</span><span className="block text-[11px] text-muted">{user?.designation || user?.role}</span></span><ChevronDown size={14} className="hidden sm:block" /></button>
          {menu && <div className="card absolute right-0 top-12 z-50 w-48 p-1"><Link href="/profile" onClick={() => setMenu(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-slate-100"><User size={16} />Profile</Link><button type="button" onClick={logout} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-slate-100"><LogOut size={16} />Logout</button></div>}
        </div>
      </div>
    </header>
  );
}
