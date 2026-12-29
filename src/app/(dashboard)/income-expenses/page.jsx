"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Plus, Coins, TrendingUp, TrendingDown, Wallet, HandCoins, Banknote, Smartphone, Percent, Package } from "lucide-react";
import Link from "next/link";
import { useListQuery, useQueryOpQuery, useRunOpMutation } from "@/redux/api/dataApi";
import { PageHeader, Button, Tabs, StatusBadge } from "@/components/common";
import StatCard from "@/components/cards/StatCard";
import DataTable from "@/components/tables/DataTable";
import AppModal from "@/components/modals/AppModal";
import { DateFilter, FilterPopover } from "@/components/filters/Filters";
import { Field, NumberInput, SelectInput, TextInput, TextArea } from "@/components/forms/fields";
import { PAYMENT_METHODS, methodLabel } from "@/constants/paymentMethods";
import { useDateFilters } from "@/hooks/useDateFilters";
import { useTableState } from "@/hooks/useTableState";
import { usePermission } from "@/hooks/usePermission";
import { formatMoney } from "@/utils/currency";
import { fmtDateTime, toDateInput, toTimeInput, combine, monthKey } from "@/utils/dates";
import { errMsg } from "@/utils/apiError";
const dt = (c) => ({ accessorKey: c[0], header: c[1], cell: ({ getValue }) => fmtDateTime(getValue()) });
const mon = (k, h) => ({ accessorKey: k, header: h, cell: ({ getValue }) => formatMoney(getValue()) });
export default function IncomeExpenses() {
  const { can } = usePermission(); const df = useDateFilters("this_month"); const [tab, setTab] = useState("overview"); const ts = useTableState({ sort: "date" });
  const [flt, setFlt] = useState({}); const [modal, setModal] = useState(null); const [f, setF] = useState({}); const [run, { isLoading }] = useRunOpMutation();
  const range = df.range; const customerId = flt.customerId || undefined;
  const { data: sm } = useQueryOpQuery({ op: "financeSummary", payload: { ...range, customerId } });
  const { data: tbl } = useQueryOpQuery({ op: "financeTables", payload: { ...range, customerId } });
  const { data: cats } = useListQuery({ entity: "financeCategories", params: { limit: 200, filters: { active: true }, sort: "name", order: "asc" } });
  const { data: emps } = useListQuery({ entity: "employees", params: { limit: 300, sort: "name", order: "asc" } }); const { data: sups } = useListQuery({ entity: "suppliers", params: { limit: 300 } }); const { data: custs } = useListQuery({ entity: "customers", params: { limit: 500, sort: "name", order: "asc" } });
  const { data: exps, isLoading: el } = useListQuery({ entity: "expenses", params: { search: ts.debounced, searchFields: ["number", "description", "employeeName", "supplierName", "categoryName"], page: ts.page, limit: ts.limit, sort: ts.sort.key, order: ts.sort.dir, filters: { categoryId: flt.categoryId, method: flt.method }, dateField: "date", ...range } });
  const { data: ccs } = useListQuery({ entity: "cashCollections", params: { limit: 5, sort: "createdAt", order: "desc" } }, { skip: !can("cashCollection.view") });
  const s = sm?.data || {}; const showProfit = s.netProfit !== null && s.netProfit !== undefined;
  const catOpts = (type) => (cats?.data || []).filter((c) => c.type === type).map((c) => ({ value: c.id, label: c.name }));
  const selCat = (cats?.data || []).find((c) => c.id === f.categoryId); const cls = selCat?.classification;
  const submit = async () => {
    try {
      const date = new Date(combine(f.date, toTimeInput())).toISOString();
      if (modal === "income") await run({ op: "createIncome", payload: { categoryId: f.categoryId, date, amount: +f.amount, source: f.source, method: f.method, customerId: f.customerId, description: f.description, notes: f.notes } }).unwrap();
      else await run({ op: "createExpense", payload: { categoryId: f.categoryId, date, amount: +f.amount, method: f.method, description: f.description, employeeId: f.employeeId, supplierId: f.supplierId, month: f.month, notes: f.notes } }).unwrap();
      toast.success(modal === "income" ? "Income recorded successfully" : "Expense recorded successfully"); setModal(null);
    } catch (e) { toast.error(errMsg(e)); }
  };
  const open = (m) => { setF({ categoryId: "", date: toDateInput(), method: "cash", month: monthKey() }); setModal(m); };
  const cards = [["Total Sales", s.totalSales, Coins, "blue"], ["Other Income", s.otherIncome, HandCoins, "teal"], ["Total Income", s.totalIncome, TrendingUp, "green"], ["Total Received", s.totalReceived, Wallet, "green"], ["Cash Received", s.cashReceived, Banknote, "orange"], ["Online Received", s.onlineReceived, Smartphone, "purple"], ["Customer Outstanding", s.outstanding, Wallet, "red"], ...(showProfit ? [["Est. Item Cost", s.estimatedCost, Package, "slate"], ["Est. Gross Profit", s.grossProfit, TrendingUp, "green"]] : []), ["Operating Expenses", s.operatingExpenses, TrendingDown, "red"], ...(showProfit ? [["Est. Net Profit", s.netProfit, TrendingUp, s.netProfit < 0 ? "red" : "green"]] : [])];
  return (
    <div>
      <PageHeader title="Income & Expenses" subtitle="Track money received, money spent and estimated results." actions={<>{can("finance.addIncome") && <Button variant="success" icon={Plus} onClick={() => open("income")}>Add Income</Button>}{can("finance.addExpense") && <Button variant="danger" icon={Plus} onClick={() => open("expense")}>Add Expense</Button>}</>} />
      <div className="mb-4 flex flex-wrap items-center gap-2"><DateFilter state={df.state} setState={df.setState} /><FilterPopover filters={flt} setFilters={setFlt} fields={[{ name: "customerId", label: "Customer (income only)", options: (custs?.data || []).map((c) => ({ value: c.id, label: c.name })) }, { name: "categoryId", label: "Expense category", options: catOpts("expense") }, { name: "method", label: "Payment method", options: PAYMENT_METHODS }]} />{customerId && <span className="rounded-full bg-primary-light px-3 py-1 text-[12px]">Customer filter applies to customer-related records only</span>}</div>
      <Tabs value={tab} onChange={setTab} tabs={[["overview", "Overview"], ["income", "Income"], ["expenses", "Expenses"], ["transactions", "Transactions"], ["cash", "Cash Collection"]].map(([value, label]) => ({ value, label }))} />
      {tab === "overview" && <><div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">{cards.map(([l, v, I, t]) => <StatCard key={l} label={l} value={formatMoney(v)} icon={I} tone={t} />)}</div>
        <div className="card mt-4 p-4 text-[13px] text-muted"><b className="text-ink">How profit is calculated:</b> Estimated gross profit = net food sales − estimated purchase price of sold items. Net profit = gross profit + delivery/service/other income − operating expenses. Credit sales count when completed; old customer payments, stock purchases, supplier payments, advances and cash collections are never counted as sales or expenses. Margin: {s.margin ?? "—"}%.</div></>}
      {tab === "income" && <DataTable clientSide data={tbl?.data?.incomeRows || []} limit={20} searchPlaceholder="Search…" columns={[dt(["date", "Date & Time"]), { accessorKey: "ref", header: "Reference", cell: ({ row }) => (row.original.href ? <Link className="text-info" href={row.original.href}>{row.original.ref}</Link> : row.original.ref) }, { accessorKey: "category", header: "Income Category" }, { accessorKey: "source", header: "Source" }, { accessorKey: "customer", header: "Customer" }, { accessorKey: "method", header: "Payment Method", cell: ({ getValue }) => getValue().split(", ").map(methodLabel).join(", ") }, mon("amount", "Amount"), { accessorKey: "receivedBy", header: "Received By" }, { accessorKey: "notes", header: "Notes" }]} />}
      {tab === "expenses" && <DataTable data={exps?.data} loading={el} total={exps?.pagination?.total} page={ts.page} limit={ts.limit} onPage={ts.setPage} onLimit={ts.setLimit} sort={ts.sort} onSort={ts.setSort} search={ts.search} onSearch={ts.setSearch} columns={[dt(["date", "Date & Time"]), { accessorKey: "number", header: "Expense #" }, { accessorKey: "categoryName", header: "Category" }, { accessorKey: "description", header: "Description" }, { id: "who", header: "Employee / Supplier", cell: ({ row }) => row.original.employeeName || row.original.supplierName || "—" }, { accessorKey: "method", header: "Method", cell: ({ getValue }) => methodLabel(getValue()) }, mon("amount", "Amount"), { accessorKey: "paidBy", header: "Paid By" }, { accessorKey: "classification", header: "Type", cell: ({ getValue }) => <StatusBadge status={["operating_expense", "salary_payment"].includes(getValue()) ? "unpaid" : "other"} text={getValue().replace(/_/g, " ")} /> }]} />}
      {tab === "transactions" && <DataTable clientSide data={tbl?.data?.transactions || []} limit={20} columns={[dt(["date", "Date & Time"]), { accessorKey: "type", header: "Type" }, { accessorKey: "ref", header: "Reference" }, { accessorKey: "method", header: "Method", cell: ({ getValue }) => (getValue() ? methodLabel(getValue()) : "—") }, { accessorKey: "amount", header: "Amount", cell: ({ getValue }) => <span className={getValue() < 0 ? "text-danger" : ""}>{formatMoney(getValue())}</span> }, { accessorKey: "note", header: "Note" }]} />}
      {tab === "cash" && <div className="card p-4"><p className="mb-3 text-muted">Cash collection is a transfer of physical cash — it is not income, not an expense and does not change profit.</p>{can("cashCollection.view") && <Link href="/income-expenses/cash-collection" className="btn btn-primary">Open Cash Collection</Link>}<div className="mt-4 space-y-1">{(ccs?.data || []).map((c) => <Link key={c.id} href={`/income-expenses/cash-collection/${c.id}`} className="flex justify-between rounded-lg p-2 hover:bg-slate-50"><span>{c.number} · {fmtDateTime(c.createdAt)}</span><b>{formatMoney(c.collected)}</b></Link>)}</div></div>}
      <AppModal open={!!modal} onClose={() => setModal(null)} size="md" title={modal === "income" ? "Add other income" : "Add expense"} footer={<><Button variant="outline" onClick={() => setModal(null)}>Cancel</Button><Button loading={isLoading} onClick={submit}>Save</Button></>}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Category" required><SelectInput placeholder="Select…" options={catOpts(modal === "income" ? "income" : "expense").filter((o) => modal !== "income" || (cats?.data || []).find((c) => c.id === o.value)?.classification !== "sales_revenue")} value={f.categoryId} onChange={(e) => setF({ ...f, categoryId: e.target.value })} /></Field>
          <Field label="Date" required><TextInput type="date" value={f.date || ""} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          {["salary_payment", "employee_advance"].includes(cls) && <Field label="Employee" required><SelectInput placeholder="Select…" options={(emps?.data || []).map((e) => ({ value: e.id, label: e.name }))} value={f.employeeId || ""} onChange={(e) => setF({ ...f, employeeId: e.target.value })} /></Field>}
          {cls === "salary_payment" && <Field label="Salary month" required hint="Generate the salary first on the Salaries page."><input type="month" className="input" value={f.month || ""} onChange={(e) => setF({ ...f, month: e.target.value })} /></Field>}
          {cls === "supplier_settlement" && <Field label="Supplier" required><SelectInput placeholder="Select…" options={(sups?.data || []).map((e) => ({ value: e.id, label: e.name }))} value={f.supplierId || ""} onChange={(e) => setF({ ...f, supplierId: e.target.value })} /></Field>}
          <Field label="Amount (Rs.)" required><NumberInput min={0} value={f.amount ?? ""} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
          <Field label="Payment method"><SelectInput options={PAYMENT_METHODS} value={f.method || "cash"} onChange={(e) => setF({ ...f, method: e.target.value })} /></Field>
          {modal === "income" && <><Field label="Source"><TextInput value={f.source || ""} onChange={(e) => setF({ ...f, source: e.target.value })} /></Field><Field label="Customer (if applicable)"><SelectInput placeholder="None" options={(custs?.data || []).map((c) => ({ value: c.id, label: c.name }))} value={f.customerId || ""} onChange={(e) => setF({ ...f, customerId: e.target.value })} /></Field></>}
          <Field label="Description" className="sm:col-span-2"><TextInput value={f.description || ""} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
          <Field label="Notes" className="sm:col-span-2"><TextArea value={f.notes || ""} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
        </div>
      </AppModal>
    </div>
  );
}
