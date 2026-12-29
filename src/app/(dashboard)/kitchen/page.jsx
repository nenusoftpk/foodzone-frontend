"use client";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ChefHat, Clock, Flame, CheckCheck } from "lucide-react";
import { useListQuery, useRunOpMutation } from "@/redux/api/dataApi";
import { PageHeader, Button, StatusBadge, EmptyState } from "@/components/common";
import StatCard from "@/components/cards/StatCard";
import { STATIONS } from "@/fakeData/fixtures/catalog";
import { usePermission } from "@/hooks/usePermission";
import { minutesSince, fmtTime } from "@/utils/dates";
import { typeLabel } from "@/constants/statuses";
import { errMsg } from "@/utils/apiError";
import { cn } from "@/utils/cn";
const NEXT = { pending: "preparing", preparing: "ready", ready: "served" };
export default function KitchenPage() {
  const { can, user } = usePermission(); const [station, setStation] = useState("all"); const [run] = useRunOpMutation();
  const { data, isLoading } = useListQuery({ entity: "kitchenTickets", params: { limit: 300, sort: "createdAt", order: "asc", filters: { status: ["pending", "preparing", "ready"] } } }, { pollingInterval: 15000 });
  const tickets = (data?.data || []).filter((t) => station === "all" || t.station === station);
  const totals = useMemo(() => { const m = {}; for (const t of tickets) for (const i of t.items) { if (i.status === "cancelled" || i.status === "served") continue; const k = i.name; const r = (m[k] ||= { name: k, required: 0, ready: 0 }); r.required += i.qty; if (i.status === "ready") r.ready += i.qty; } return Object.values(m).sort((a, b) => b.required - a.required); }, [tickets]);
  const upd = async (ticketId, indexes, status) => { if (!can("kitchen.update")) return toast.error("You do not have permission to update the kitchen"); try { await run({ op: "updateKot", payload: { ticketId, indexes, status } }).unwrap(); } catch (e) { toast.error(errMsg(e)); } };
  const c = (s) => tickets.filter((t) => t.status === s).length;
  return (
    <div>
      <PageHeader title="Kitchen Display" subtitle="Cooks see what to prepare and how many portions." />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4"><StatCard label="Pending" value={c("pending")} icon={Clock} tone="orange" /><StatCard label="Preparing" value={c("preparing")} icon={Flame} tone="red" /><StatCard label="Ready" value={c("ready")} icon={CheckCheck} tone="green" /><StatCard label="Open tickets" value={tickets.length} icon={ChefHat} /></div>
      <div className="mb-4 flex gap-2 overflow-x-auto">{["all", ...STATIONS].map((s) => <button key={s} type="button" onClick={() => setStation(s)} className={cn("shrink-0 rounded-full border px-4 py-1.5 text-[13px] font-semibold", station === s ? "border-primary bg-primary" : "border-border bg-white")}>{s === "all" ? "All stations" : s}</button>)}</div>
      {totals.length > 0 && <div className="card mb-4 p-3"><h3 className="mb-2 font-semibold">Total required food</h3><div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">{totals.map((t) => <div key={t.name} className="rounded-lg bg-slate-50 p-2.5 text-[13px]"><div className="font-semibold">{t.name}</div><div className="text-muted">Required {t.required} · Ready {t.ready} · <b className="text-ink">Remaining {t.required - t.ready}</b></div></div>)}</div></div>}
      {isLoading ? null : !tickets.length ? <div className="card"><EmptyState title="No active kitchen tickets" text="New orders sent from POS appear here automatically." /></div> : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{tickets.map((t) => { const wait = minutesSince(t.createdAt); const late = wait > 25 && t.status !== "ready"; return (
          <div key={t.id} className={cn("card p-3", late && "border-danger ring-1 ring-danger/40")}>
            <div className="flex items-start justify-between"><div><div className="text-[16px] font-bold">{t.kotNo} {t.isAddition && <span className="rounded bg-orange-100 px-1.5 text-[11px] text-orange-800">ADDITIONAL</span>}</div><div className="text-[12px] text-muted">{t.orderNo} · {t.tableName ? `Table ${t.tableName}` : typeLabel(t.orderType)} · {t.station}</div></div><StatusBadge status={t.status} /></div>
            <div className={cn("my-1 text-[12px]", late ? "font-semibold text-danger" : "text-muted")}>Ordered {fmtTime(t.createdAt)} · waiting {wait} min{late && " · DELAYED"}</div>
            <div className="divide-y divide-border">{t.items.map((i, idx) => (
              <div key={idx} className="flex items-center justify-between gap-2 py-1.5"><div className={cn("min-w-0", i.status === "cancelled" && "line-through opacity-50")}><div className="font-medium">{i.qty} × {i.name}</div>{i.note && <div className="text-[12px] font-semibold text-orange-700">⚠ {i.note}</div>}</div>
                {i.status !== "cancelled" && (NEXT[i.status] ? <Button variant={i.status === "pending" ? "outline" : "primary"} className="!min-h-[34px] !px-2.5 text-[12px]" onClick={() => upd(t.id, [idx], NEXT[i.status])}>{{ pending: "Start", preparing: "Ready", ready: "Served" }[i.status]}</Button> : <StatusBadge status={i.status} />)}</div>))}</div>
            <div className="mt-2 flex gap-2"><Button variant="outline" className="flex-1" onClick={() => upd(t.id, "all", "preparing")}>All preparing</Button><Button variant="success" className="flex-1" onClick={() => upd(t.id, "all", "ready")}>All ready</Button></div>
          </div>); })}</div>)}
    </div>
  );
}
