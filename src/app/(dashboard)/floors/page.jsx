"use client";
import CrudPage from "@/features/crud/CrudPage";
import { StatusBadge } from "@/components/common";
import { Layers, CheckCircle2, Armchair, LayoutGrid } from "lucide-react";
const fields = [
  { name: "name", label: "Floor name", required: true }, { name: "code", label: "Floor code", required: true },
  { name: "order", label: "Display order", type: "number", min: 1, required: true, default: 1 }, { name: "description", label: "Description", type: "textarea" },
  { name: "active", label: "Active", type: "checkbox", default: true },
];
const columns = [
  { accessorKey: "name", header: "Floor Name" }, { accessorKey: "tableCount", header: "Tables" }, { accessorKey: "available", header: "Available" }, { accessorKey: "occupied", header: "Occupied" }, { accessorKey: "reserved", header: "Reserved" }, { accessorKey: "seats", header: "Seats" },
  { accessorKey: "active", header: "Status", cell: ({ getValue }) => <StatusBadge status={getValue() === false ? "inactive" : "active"} /> },
];
export default function Page() {
  return <CrudPage title="Floors" subtitle="Organize tables by restaurant area." entity="floors" module="floors" singular="floor" addLabel="Add Floor" fields={fields} columns={columns} defaultSort={{ key: "order", dir: "asc" }} searchFields={["name", "code"]} deactivatePatch={{ active: false }}
    filterFields={[{ name: "active", label: "Status", options: [{ value: "true", label: "Active" }, { value: "false", label: "Inactive" }] }]}
    cards={(s) => [{ label: "Total Floors", value: s.total ?? 0, icon: Layers, tone: "blue" }, { label: "Active Floors", value: s.active ?? 0, icon: CheckCircle2, tone: "green" }, { label: "Total Tables", value: s.tables ?? 0, icon: Armchair, tone: "orange" }, { label: "Available Tables", value: s.available ?? 0, icon: LayoutGrid, tone: "teal" }]} />;
}
