"use client";
import CrudPage from "@/features/crud/CrudPage";
import { StatusBadge } from "@/components/common";
import { toDateInput } from "@/utils/dates";
import { fmtTime } from "@/utils/dates";
import { UserCheck, UserX, Clock } from "lucide-react";
const STATUS = ["present", "absent", "leave", "late", "half_day"].map((v) => ({ value: v, label: v.replace("_", " ").replace(/^./, (c) => c.toUpperCase()) }));
const fields = [
  { name: "employeeId", label: "Employee", required: true, optionsFrom: { entity: "employees", filters: { status: "active" } } }, { name: "date", label: "Date", type: "date", required: true, default: toDateInput() },
  { name: "status", label: "Status", type: "select", options: STATUS, required: true, default: "present" }, { name: "overtimeHours", label: "Overtime hours", type: "number", min: 0, default: 0 },
  { name: "reason", label: "Reason (required when correcting)", type: "textarea" },
];
const columns = [{ accessorKey: "employeeName", header: "Employee" }, { accessorKey: "date", header: "Date" }, { accessorKey: "status", header: "Status", cell: ({ getValue }) => <StatusBadge status={getValue()} /> }, { accessorKey: "checkIn", header: "Check In", cell: ({ getValue }) => fmtTime(getValue()) }, { accessorKey: "checkOut", header: "Check Out", cell: ({ getValue }) => fmtTime(getValue()) }, { accessorKey: "overtimeHours", header: "Overtime (h)" }];
export default function Page() {
  return <CrudPage title="Attendance" subtitle="Check in/out, absences, leave and overtime. Approved attendance feeds salaries." entity="attendance" module="attendance" singular="attendance record" addLabel="Mark Attendance" fields={fields} columns={columns} searchFields={["employeeName", "date"]} defaultSort={{ key: "date", dir: "desc" }}
    filterFields={[{ name: "status", label: "Status", options: STATUS }]}
    cards={() => []} />;
}
