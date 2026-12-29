"use client";
import { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useGetQuery, useListQuery } from "@/redux/api/dataApi";
import { PageHeader, Card, KV, LoadingBlock, ErrorState, StatusBadge, Tabs, Avatar } from "@/components/common";
import DataTable from "@/components/tables/DataTable";
import { PERMISSION_GROUPS } from "@/constants/permissions";
import { formatMoney } from "@/utils/currency";
import { fmtDate, fmtDateTime } from "@/utils/dates";
import { errMsg } from "@/utils/apiError";
const money = (k, h) => ({ accessorKey: k, header: h, cell: ({ getValue }) => formatMoney(getValue()) });
export default function EmployeeDetail() {
  const { id } = useParams(); const [tab, setTab] = useState("overview");
  const { data, isLoading, error } = useGetQuery({ entity: "employees", id });
  const q = (entity, filters) => useListQuery({ entity, params: { filters, limit: 500 } });
  const orders = q("orders", { waiterId: id }).data?.data || []; const att = q("attendance", { employeeId: id }).data?.data || [];
  const sal = q("salaries", { employeeId: id }).data?.data || []; const adv = q("advances", { employeeId: id }).data?.data || []; const exp = q("expenses", { employeeId: id }).data?.data || [];
  const fl = useListQuery({ entity: "floors", params: { limit: 100 } }).data?.data || []; const tb = useListQuery({ entity: "tables", params: { limit: 500 } }).data?.data || [];
  if (isLoading) return <LoadingBlock />; if (error) return <ErrorState message={errMsg(error)} />;
  const e = data.data;
  return (
    <div>
      <Link href="/employees" className="mb-2 inline-flex items-center gap-1 text-info"><ArrowLeft size={16} />Employees</Link>
      <PageHeader title={e.name} subtitle={`${e.designation} · ${e.code}`} actions={<StatusBadge status={e.status} />} />
      <Tabs value={tab} onChange={setTab} tabs={[["overview", "Overview"], ["duties", "Assigned Duties"], ["orders", "Orders"], ["attendance", "Attendance"], ["salaries", "Salaries"], ["advances", "Advances"], ["payments", "Payment History"], ["permissions", "Permissions"]].map(([value, label]) => ({ value, label }))} />
      {tab === "overview" && <Card className="grid gap-4 p-4 sm:grid-cols-3"><div className="flex items-center gap-3 sm:col-span-3"><Avatar name={e.name} src={e.photo} size={56} /><div><div className="font-semibold">{e.name}</div><div className="text-muted">{e.email}</div></div></div><KV k="Mobile" v={e.mobile} /><KV k="CNIC" v={e.cnic} /><KV k="Address" v={e.address} /><KV k="Joining date" v={e.joiningDate} /><KV k="Salary" v={`${formatMoney(e.basicSalary)} (${e.salaryType})`} /><KV k="Shift" v={e.shiftName} /></Card>}
      {tab === "duties" && <Card className="space-y-2 p-4"><KV k="Kitchen station" v={e.station || "—"} /><KV k="Floors" v={fl.filter((f) => e.assignedFloorIds?.includes(f.id)).map((f) => f.name).join(", ") || "—"} /><KV k="Tables" v={tb.filter((t) => e.assignedTableIds?.includes(t.id)).map((t) => t.name).join(", ") || "—"} /></Card>}
      {tab === "orders" && <DataTable clientSide data={orders} columns={[{ accessorKey: "orderNo", header: "Order", cell: ({ row }) => <Link className="text-info" href={`/orders/${row.original.id}`}>{row.original.orderNo}</Link> }, { accessorKey: "createdAt", header: "Date", cell: ({ getValue }) => fmtDateTime(getValue()) }, money("total", "Total"), { accessorKey: "status", header: "Status", cell: ({ getValue }) => <StatusBadge status={getValue()} /> }]} />}
      {tab === "attendance" && <DataTable clientSide data={att} columns={[{ accessorKey: "date", header: "Date" }, { accessorKey: "status", header: "Status", cell: ({ getValue }) => <StatusBadge status={getValue()} /> }, { accessorKey: "overtimeHours", header: "Overtime (h)" }]} />}
      {tab === "salaries" && <DataTable clientSide data={sal} columns={[{ accessorKey: "month", header: "Month" }, money("payable", "Payable"), money("paid", "Paid"), { accessorKey: "status", header: "Status", cell: ({ getValue }) => <StatusBadge status={getValue()} /> }]} />}
      {tab === "advances" && <DataTable clientSide data={adv} columns={[{ accessorKey: "date", header: "Date", cell: ({ getValue }) => fmtDate(getValue()) }, money("amount", "Amount"), { accessorKey: "method", header: "Method" }]} />}
      {tab === "payments" && <DataTable clientSide data={exp} columns={[{ accessorKey: "date", header: "Date", cell: ({ getValue }) => fmtDate(getValue()) }, { accessorKey: "description", header: "Description" }, money("amount", "Amount")]} />}
      {tab === "permissions" && <Card className="p-4">{e.role === "admin" ? "Administrator: all permissions." : Object.entries(PERMISSION_GROUPS).map(([g, ps]) => <div key={g} className="mb-2"><b>{g}:</b> {ps.filter((p) => e.permissions?.includes(p)).map((p) => p.split(".").slice(1).join(".")).join(", ") || <span className="text-muted">none</span>}</div>)}</Card>}
    </div>
  );
}
