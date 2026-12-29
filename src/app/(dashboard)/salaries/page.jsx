"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Calculator, HandCoins, Banknote } from "lucide-react";
import { useListQuery, useRunOpMutation } from "@/redux/api/dataApi";
import { PageHeader, Button, StatusBadge, IconButton } from "@/components/common";
import StatCard from "@/components/cards/StatCard";
import DataTable from "@/components/tables/DataTable";
import AppModal from "@/components/modals/AppModal";
import { Field, NumberInput, SelectInput } from "@/components/forms/fields";
import { FilterPopover } from "@/components/filters/Filters";
import { PAYMENT_METHODS } from "@/constants/paymentMethods";
import { useTableState } from "@/hooks/useTableState";
import { usePermission } from "@/hooks/usePermission";
import { formatMoney } from "@/utils/currency";
import { monthKey } from "@/utils/dates";
import { errMsg } from "@/utils/apiError";
export default function Page() {
  const { can } = usePermission(); const ts = useTableState({ sort: "month" }); const [run, { isLoading }] = useRunOpMutation();
  const { data, isLoading: loading, error } = useListQuery({ entity: "salaries", params: { search: ts.debounced, searchFields: ["employeeName", "month"], page: ts.page, limit: ts.limit, sort: ts.sort.key, order: ts.sort.dir, filters: ts.filters } });
  const { data: emps } = useListQuery({ entity: "employees", params: { limit: 500, filters: { status: "active" } } });
  const [modal, setModal] = useState(null); const [f, setF] = useState({}); const sm = data?.summary || {};
  const eo = (emps?.data || []).map((e) => ({ value: e.id, label: e.name }));
  const submit = async () => {
    try {
      if (modal === "gen") await run({ op: "generateSalary", payload: { employeeId: f.employeeId, month: f.month, bonus: +f.bonus || 0, deductions: +f.deductions || 0, advanceAdj: +f.advanceAdj || 0 } }).unwrap();
      if (modal === "pay") await run({ op: "paySalary", payload: { employeeId: f.employeeId, month: f.month, amount: +f.amount, method: f.method } }).unwrap();
      if (modal === "adv") await run({ op: "giveAdvance", payload: { employeeId: f.employeeId, amount: +f.amount, method: f.method } }).unwrap();
      toast.success("Saved locally"); setModal(null);
    } catch (e) { toast.error(errMsg(e)); }
  };
  const open = (m, extra = {}) => { setF({ employeeId: "", month: monthKey(), method: "cash", ...extra }); setModal(m); };
  return (
    <div>
      <PageHeader title="Salaries" subtitle="Net salary = basic + overtime + bonus − deductions − advance recovery." actions={<>{can("salary.pay") && <Button icon={Calculator} onClick={() => open("gen")}>Generate Salary</Button>}{can("salary.advance") && <Button variant="outline" icon={HandCoins} onClick={() => open("adv")}>Give Advance</Button>}</>} />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4"><StatCard label="Total Payable" value={formatMoney(sm.payable)} /><StatCard label="Total Paid" value={formatMoney(sm.paid)} tone="green" /><StatCard label="Remaining" value={formatMoney(sm.remaining)} tone="orange" /></div>
      <DataTable data={data?.data} loading={loading} error={error && errMsg(error)} total={data?.pagination?.total} page={ts.page} limit={ts.limit} onPage={ts.setPage} onLimit={ts.setLimit} sort={ts.sort} onSort={ts.setSort} search={ts.search} onSearch={ts.setSearch}
        toolbar={<FilterPopover fields={[{ name: "status", label: "Status", options: [{ value: "unpaid", label: "Unpaid" }, { value: "partial", label: "Partial" }, { value: "paid", label: "Paid" }] }, { name: "month", label: "Month", options: [...new Set((data?.data || []).map((s) => s.month))].map((m) => ({ value: m, label: m })) }]} filters={ts.filters} setFilters={ts.setFilters} />}
        columns={[{ accessorKey: "employeeName", header: "Employee" }, { accessorKey: "month", header: "Month" }, { accessorKey: "basic", header: "Basic", cell: ({ getValue }) => formatMoney(getValue()) }, { accessorKey: "attendanceDays", header: "Days" }, { accessorKey: "overtime", header: "Overtime", cell: ({ getValue }) => formatMoney(getValue()) }, { accessorKey: "bonus", header: "Bonus", cell: ({ getValue }) => formatMoney(getValue()) }, { accessorKey: "deductions", header: "Deductions", cell: ({ getValue }) => formatMoney(getValue()) }, { accessorKey: "advanceAdj", header: "Advance Adj.", cell: ({ getValue }) => formatMoney(getValue()) }, { accessorKey: "payable", header: "Payable", cell: ({ getValue }) => formatMoney(getValue()) }, { accessorKey: "paid", header: "Paid", cell: ({ getValue }) => formatMoney(getValue()) }, { accessorKey: "remaining", header: "Remaining", cell: ({ getValue }) => formatMoney(getValue()) }, { accessorKey: "status", header: "Status", cell: ({ getValue }) => <StatusBadge status={getValue()} /> },
          { id: "a", header: "Actions", cell: ({ row }) => can("salary.pay") && row.original.remaining > 0 ? <IconButton icon={Banknote} label="Pay salary" onClick={() => open("pay", { employeeId: row.original.employeeId, month: row.original.month, amount: String(row.original.remaining) })} /> : null }]} />
      <AppModal open={!!modal} onClose={() => setModal(null)} size="sm" title={{ gen: "Generate salary", pay: "Pay salary", adv: "Give advance" }[modal]} footer={<><Button variant="outline" onClick={() => setModal(null)}>Cancel</Button><Button loading={isLoading} onClick={submit}>Save</Button></>}>
        <div className="space-y-3"><Field label="Employee" required><SelectInput placeholder="Select…" options={eo} value={f.employeeId || ""} onChange={(e) => setF({ ...f, employeeId: e.target.value })} disabled={modal === "pay"} /></Field>
          {modal !== "adv" && <Field label="Salary month"><input type="month" className="input" value={f.month || ""} onChange={(e) => setF({ ...f, month: e.target.value })} disabled={modal === "pay"} /></Field>}
          {modal === "gen" && <><Field label="Bonus"><NumberInput value={f.bonus ?? ""} onChange={(e) => setF({ ...f, bonus: e.target.value })} /></Field><Field label="Deductions"><NumberInput value={f.deductions ?? ""} onChange={(e) => setF({ ...f, deductions: e.target.value })} /></Field><Field label="Advance recovery" hint="Only reduces the payable amount; no new cash outflow."><NumberInput value={f.advanceAdj ?? ""} onChange={(e) => setF({ ...f, advanceAdj: e.target.value })} /></Field></>}
          {modal !== "gen" && <><Field label="Amount" required><NumberInput value={f.amount ?? ""} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field><Field label="Payment method"><SelectInput options={PAYMENT_METHODS} value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })} /></Field></>}</div>
      </AppModal>
    </div>
  );
}
