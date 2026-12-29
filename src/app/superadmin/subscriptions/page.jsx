"use client";
import { useState } from "react";
import { toast } from "sonner";
import * as api from "@/redux/api/subscriptionApi";
import { PageHeader, Button, Tabs, StatusBadge } from "@/components/common";
import DataTable from "@/components/tables/DataTable";
import AppModal from "@/components/modals/AppModal";
import { Field, NumberInput, SelectInput, TextInput } from "@/components/forms/fields";
import { useTableState } from "@/hooks/useTableState";
import { formatMoney } from "@/utils/currency";
import { fmtDateTime } from "@/utils/dates";
import { errMsg } from "@/utils/apiError";

const opts = (list) => list.map(([value, label]) => ({ value, label }));

export default function SubscriptionsPage() {
  const [tab, setTab] = useState("list");
  const [status, setStatus] = useState("");
  const [sub, setSub] = useState(null);
  const [f, setF] = useState({});
  const ts = useTableState({ sort: "endDate" });
  const { data: list, isLoading, error } = api.useListSubscriptionsQuery({ search: ts.debounced, status, page: ts.page, limit: ts.limit });
  const { data: payments } = api.useListPaymentsQuery({ status: "pending" });
  const [extendTrial, a] = api.useExtendTrialMutation();
  const [setTrial, b] = api.useSetTrialDaysMutation();
  const [extendPlan, c] = api.useExtendPlanMutation();
  const [activate, d] = api.useActivatePlanMutation();
  const [suspend, e1] = api.useSuspendSubscriptionMutation();
  const [reactivate, g] = api.useReactivateSubscriptionMutation();
  const [cancel, h] = api.useCancelSubscriptionMutation();
  const [approve, i] = api.useApprovePaymentMutation();
  const [reject, j] = api.useRejectPaymentMutation();
  const busy = [a, b, c, d, e1, g, h].some((x) => x.isLoading);

  const run = async (request, message) => {
    try { await request.unwrap(); toast.success(message); setSub(null); }
    catch (e) { toast.error(errMsg(e)); }
  };
  const submit = () => {
    const businessId = sub.business?._id || sub.business, note = f.note || undefined;
    if (f.action === "activate") return run(activate({ businessId, plan: f.plan, method: f.method, note }), "Plan activated");
    const days = { extendTrial, setTrial, extendPlan }[f.action];
    if (days) return run(days({ businessId, days: Number(f.days), note }), "Days updated");
    return run({ suspend, reactivate, cancel }[f.action]({ businessId, note }), "Subscription updated");
  };
  const manage = (s) => { setSub(s); setF({ action: "activate", plan: "monthly", method: "bank_transfer", days: 1, note: "" }); };
  const change = (key) => (e) => setF({ ...f, [key]: e.target.value });
  const badge = ({ getValue }) => <StatusBadge status={getValue()} />;

  const columns = [
    { id: "name", header: "Restaurant", cell: ({ row }) => row.original.business?.name || "—" },
    { accessorKey: "plan", header: "Plan" },
    { accessorKey: "status", header: "Status", cell: badge },
    { id: "end", header: "Ends", cell: ({ row }) => (row.original.endDate ? fmtDateTime(row.original.endDate) : "Never") },
    { id: "left", header: "Days left", cell: ({ row }) => row.original.daysLeft ?? "∞" },
    { id: "actions", header: "", cell: ({ row }) => <Button variant="outline" onClick={() => manage(row.original)}>Manage</Button> },
  ];
  const paymentColumns = [
    { id: "name", header: "Restaurant", cell: ({ row }) => row.original.business?.name || "—" },
    { accessorKey: "plan", header: "Plan" },
    { accessorKey: "amount", header: "Amount", cell: ({ getValue }) => formatMoney(getValue()) },
    { accessorKey: "method", header: "Method" }, { accessorKey: "reference", header: "Reference" },
    { id: "receipt", header: "Receipt", cell: ({ row }) => (row.original.receipt?.url ? <a className="text-info" href={row.original.receipt.url} target="_blank" rel="noreferrer">View</a> : "—") },
    { id: "actions", header: "", cell: ({ row }) => <div className="flex gap-2">
      <Button variant="success" disabled={i.isLoading} onClick={() => run(approve(row.original._id), "Payment approved")}>Approve</Button>
      <Button variant="danger" disabled={j.isLoading} onClick={() => run(reject({ paymentId: row.original._id }), "Payment rejected")}>Reject</Button>
    </div> },
  ];

  return (
    <div>
      <PageHeader title="Subscriptions" subtitle="Plans, trials and payment requests for every restaurant." />
      {error && <p className="mb-3 text-danger">{errMsg(error)}</p>}
      <Tabs value={tab} onChange={setTab} tabs={opts([["list", "Restaurants"], ["payments", `Payment requests (${payments?.data?.length || 0})`]])} />
      {tab === "list" ? <>
        <div className="my-3 max-w-xs"><SelectInput value={status} options={opts([["", "All statuses"], ["active", "Active"], ["expired", "Expired"], ["suspended", "Suspended"], ["cancelled", "Cancelled"]])} onChange={(e) => { setStatus(e.target.value); ts.setPage(1); }} /></div>
        <DataTable data={list?.data || []} loading={isLoading} total={list?.pagination?.total} page={ts.page} limit={ts.limit} onPage={ts.setPage} onLimit={ts.setLimit} sort={ts.sort} onSort={ts.setSort} search={ts.search} onSearch={ts.setSearch} columns={columns} />
      </> : <DataTable clientSide data={payments?.data || []} limit={20} columns={paymentColumns} />}
      <AppModal open={!!sub} onClose={() => setSub(null)} size="md" title={`Manage ${sub?.business?.name || ""}`} footer={<><Button variant="outline" onClick={() => setSub(null)}>Close</Button><Button loading={busy} onClick={submit}>Apply</Button></>}>
        <div className="grid gap-3">
          <Field label="Action"><SelectInput value={f.action || ""} onChange={change("action")} options={opts([["activate", "Activate a paid plan"], ...(sub?.plan === "trial" ? [["extendTrial", "Add trial days"], ["setTrial", "Set total trial days"]] : sub?.plan === "lifetime" ? [] : [["extendPlan", "Add bonus days"]]), ["suspend", "Suspend"], ["reactivate", "Reactivate"], ["cancel", "Cancel subscription"]])} /></Field>
          {f.action === "activate" && <>
            <Field label="Plan"><SelectInput value={f.plan} onChange={change("plan")} options={opts([["monthly", "Monthly"], ["yearly", "Yearly"], ["lifetime", "Lifetime"]])} /></Field>
            <Field label="Payment method"><SelectInput value={f.method} onChange={change("method")} options={opts([["cash", "Cash"], ["easypaisa", "Easypaisa"], ["jazzcash", "JazzCash"], ["bank_transfer", "Bank transfer"], ["card", "Card"], ["other", "Other"]])} /></Field>
          </>}
          {["extendTrial", "setTrial", "extendPlan"].includes(f.action) && <Field label="Days"><NumberInput min={1} value={f.days} onChange={change("days")} /></Field>}
          <Field label="Note"><TextInput value={f.note || ""} onChange={change("note")} /></Field>
        </div>
      </AppModal>
    </div>
  );
}
