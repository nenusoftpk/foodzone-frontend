"use client";
import { useListQuery } from "@/redux/api/dataApi";
import CrudPage from "@/features/crud/CrudPage";
import { StatusBadge, Avatar, Button } from "@/components/common";
import { Users, UserCheck, Palmtree, UserX } from "lucide-react";
import { DESIGNATIONS, PERMISSION_GROUPS, ROLE_PRESETS } from "@/constants/permissions";
import { formatMoney } from "@/utils/currency";
import { toDateInput } from "@/utils/dates";
import { z } from "zod";
import { STATIONS } from "@/fakeData/fixtures/catalog";
const ST = ["active", "on_leave", "inactive", "resigned", "archived"].map((v) => ({ value: v, label: v.replace("_", " ").replace(/^./, (c) => c.toUpperCase()) }));
function Multi({ form, name, entity, filter }) {
  const { data } = useListQuery({ entity, params: { limit: 500, sort: "name", order: "asc" } }); const val = form.watch(name) || [];
  const rows = (data?.data || []).filter((r) => !filter || filter(r, form.watch()));
  return <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-border p-2">{rows.map((r) => { const on = val.includes(r.id); return <button key={r.id} type="button" onClick={() => form.setValue(name, on ? val.filter((x) => x !== r.id) : [...val, r.id])} className={`rounded-full border px-2.5 py-0.5 text-[12px] ${on ? "border-primary bg-primary-light font-semibold" : "border-border"}`}>{r.name}</button>; })}{!rows.length && <span className="text-muted">None available</span>}</div>;
}
function Perms({ form }) {
  const val = form.watch("permissions") || []; const set = (v) => form.setValue("permissions", v, { shouldDirty: true });
  return (
    <div className="rounded-lg border border-border p-3">
      <div className="mb-2 flex flex-wrap gap-2"><Button variant="outline" onClick={() => set(Object.values(PERMISSION_GROUPS).flat())}>Select All</Button><Button variant="outline" onClick={() => set([])}>Clear All</Button><Button variant="outline" onClick={() => set(ROLE_PRESETS[form.watch("designation")] || [])}>Apply {form.watch("designation") || "role"} preset</Button></div>
      <div className="grid max-h-64 gap-3 overflow-y-auto sm:grid-cols-2">{Object.entries(PERMISSION_GROUPS).map(([g, ps]) => { const all = ps.every((p) => val.includes(p)); return (
        <div key={g}><label className="flex items-center gap-2 font-semibold"><input type="checkbox" className="accent-[#FFC400]" checked={all} onChange={() => set(all ? val.filter((p) => !ps.includes(p)) : [...new Set([...val, ...ps])])} />{g}</label>
          <div className="ml-6">{ps.map((p) => <label key={p} className="flex items-center gap-2 text-[13px]"><input type="checkbox" className="accent-[#FFC400]" checked={val.includes(p)} onChange={() => set(val.includes(p) ? val.filter((x) => x !== p) : [...val, p])} />{p.split(".").slice(1).join(".")}</label>)}</div></div>); })}</div>
    </div>
  );
}
const fields = [
  { name: "code", label: "Employee code", required: true }, { name: "name", label: "Full name", required: true }, { name: "photo", label: "Photo", type: "image" },
  { name: "mobile", label: "Mobile number", type: "tel", required: true }, { name: "cnic", label: "CNIC", placeholder: "35202-1234567-1" }, { name: "address", label: "Address" }, { name: "joiningDate", label: "Joining date", type: "date", default: toDateInput() },
  { name: "designation", label: "Job designation", type: "select", required: true, options: DESIGNATIONS.map((d) => ({ value: d, label: d })), default: "Waiter" },
  { name: "salaryType", label: "Salary type", type: "select", required: true, options: [{ value: "monthly", label: "Monthly" }, { value: "daily", label: "Daily" }, { value: "hourly", label: "Hourly" }], default: "monthly" },
  { name: "basicSalary", label: "Basic salary (Rs.)", type: "number", min: 0, required: true }, { name: "shiftId", label: "Assigned shift", optionsFrom: { entity: "shifts" } },
  { name: "station", label: "Kitchen station", type: "select", options: STATIONS.map((s) => ({ value: s, label: s })), placeholder: "None" },
  { name: "assignedFloorIds", label: "Assigned floors", type: "custom", render: ({ form }) => <Multi form={form} name="assignedFloorIds" entity="floors" /> },
  { name: "assignedTableIds", label: "Assigned tables", type: "custom", render: ({ form }) => <Multi form={form} name="assignedTableIds" entity="tables" /> },
  { name: "email", label: "Login email", type: "email", required: true }, { name: "password", label: "Local demo password", type: "text", hint: "Leave empty to keep the current password. Demo only — not production security.", schema: z.string().optional() },
  { name: "status", label: "Account status", type: "select", required: true, options: ST, default: "active" }, { name: "notes", label: "Notes", type: "textarea" },
  { name: "permissions", label: "Permissions", type: "custom", render: ({ form }) => <Perms form={form} /> },
];
const columns = [
  { accessorKey: "photo", header: "", enableSorting: false, cell: ({ row }) => <Avatar name={row.original.name} src={row.original.photo} /> }, { accessorKey: "code", header: "Code" }, { accessorKey: "name", header: "Name" }, { accessorKey: "designation", header: "Designation" }, { accessorKey: "mobile", header: "Mobile" }, { accessorKey: "shiftName", header: "Shift" },
  { accessorKey: "basicSalary", header: "Salary", cell: ({ row }) => `${formatMoney(row.original.basicSalary)}/${row.original.salaryType === "monthly" ? "mo" : row.original.salaryType === "daily" ? "day" : "hr"}` },
  { accessorKey: "status", header: "Status", cell: ({ getValue }) => <StatusBadge status={getValue()} /> },
];
export default function Page() {
  return <CrudPage title="Employees" subtitle="Staff, duties, logins and permissions." entity="employees" module="employees" singular="employee" addLabel="Add Employee" fields={fields} columns={columns} modalSize="lg" searchFields={["name", "code", "email", "designation"]} defaultSort={{ key: "name", dir: "asc" }} detailHref={(r) => `/employees/${r.id}`} deactivatePatch={{ status: "inactive" }}
    defaults={{ permissions: [], assignedFloorIds: [], assignedTableIds: [] }} toPayload={(v, old) => { if (!old && !v.password) throw new Error("Set a local demo password for the new employee."); return ({ role: "employee", permissions: [], assignedFloorIds: [], assignedTableIds: [], ...v, ...(old ? {} : { permissions: v.permissions?.length ? v.permissions : ROLE_PRESETS[v.designation] || [] }) }); }}
    filterFields={[{ name: "status", label: "Status", options: ST }, { name: "designation", label: "Designation", options: DESIGNATIONS.map((d) => ({ value: d, label: d })) }]}
    cards={(s) => [{ label: "Total Employees", value: s.total ?? 0, icon: Users, tone: "blue" }, { label: "Active", value: s.active ?? 0, icon: UserCheck, tone: "green" }, { label: "On Leave", value: s.onLeave ?? 0, icon: Palmtree, tone: "orange" }, { label: "Inactive", value: s.inactive ?? 0, icon: UserX, tone: "red" }]} />;
}
