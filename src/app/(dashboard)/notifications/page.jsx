"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { CheckCheck, Trash2, Bell } from "lucide-react";
import { useListQuery, useRunOpMutation } from "@/redux/api/dataApi";
import { PageHeader, Button, EmptyState, IconButton, LoadingBlock } from "@/components/common";
import { SelectInput } from "@/components/forms/fields";
import { fmtDateTime } from "@/utils/dates";
import { cn } from "@/utils/cn";
import { errMsg } from "@/utils/apiError";
const TONE = { info: "bg-blue-100 text-blue-700", warning: "bg-orange-100 text-orange-700", danger: "bg-red-100 text-red-700", success: "bg-green-100 text-green-700" };
export default function NotificationsPage() {
  const router = useRouter(); const [flt, setFlt] = useState(""); const [run] = useRunOpMutation();
  const { data, isLoading } = useListQuery({ entity: "notifications", params: { limit: 200, sort: "createdAt", order: "desc", filters: flt === "unread" ? { read: 0 } : flt ? { kind: flt } : {} } });
  const rows = data?.data || [];
  const call = (payload) => run({ op: "markNotifications", payload }).unwrap().catch((e) => toast.error(errMsg(e)));
  return (
    <div>
      <PageHeader title="Notifications" subtitle="In-app alerts stored on this device." actions={<Button variant="outline" icon={CheckCheck} onClick={() => call({ all: true })}>Mark all as read</Button>} />
      <div className="mb-3 w-56"><SelectInput placeholder="All notifications" value={flt} onChange={(e) => setFlt(e.target.value)} options={[{ value: "unread", label: "Unread" }, { value: "info", label: "Info" }, { value: "warning", label: "Warnings" }, { value: "danger", label: "Urgent" }, { value: "success", label: "Success" }]} /></div>
      <div className="card divide-y divide-border">{isLoading ? <LoadingBlock /> : !rows.length ? <EmptyState title="No notifications" /> : rows.map((n) => (
        <div key={n.id} className={cn("flex items-start gap-3 p-3", !n.read && "bg-primary-light/50")}>
          <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-full", TONE[n.kind] || TONE.info)}><Bell size={17} /></span>
          <button type="button" className="min-w-0 flex-1 text-left" onClick={() => { call({ id: n.id, read: 1 }); if (n.href) router.push(n.href); }}><div className="font-semibold">{n.title}</div><div className="text-[13px] text-slate-600">{n.message}</div><div className="text-[12px] text-muted">{fmtDateTime(n.createdAt)}</div></button>
          {!n.read && <IconButton icon={CheckCheck} label="Mark as read" onClick={() => call({ id: n.id, read: 1 })} />}<IconButton icon={Trash2} label="Dismiss" onClick={() => call({ id: n.id, remove: true })} />
        </div>))}</div>
    </div>
  );
}
