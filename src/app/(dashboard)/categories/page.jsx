"use client";
import CrudPage from "@/features/crud/CrudPage";
import { StatusBadge, Avatar } from "@/components/common";
import { Tags } from "lucide-react";
const fields = [
  { name: "name", label: "Category name", required: true }, { name: "order", label: "Display order", type: "number", min: 1, default: 1, required: true },
  { name: "parentId", label: "Parent category (optional)", optionsFrom: { entity: "categories" } }, { name: "description", label: "Description", type: "textarea" },
  { name: "image", label: "Category image", type: "image" }, { name: "active", label: "Active", type: "checkbox", default: true },
];
const columns = [
  { accessorKey: "image", header: "Image", enableSorting: false, cell: ({ row }) => <Avatar name={row.original.name} src={row.original.image} /> }, { accessorKey: "name", header: "Category Name" }, { accessorKey: "itemCount", header: "Total Items" }, { accessorKey: "description", header: "Description" },
  { accessorKey: "active", header: "Status", cell: ({ getValue }) => <StatusBadge status={getValue() === false ? "inactive" : "active"} /> },
];
export default function Page() {
  return <CrudPage title="Categories" subtitle="Group food so cashiers find it easily. Inactive categories are hidden from new orders." entity="categories" module="categories" singular="category" addLabel="Add Category" fields={fields} columns={columns} defaultSort={{ key: "order", dir: "asc" }} deactivatePatch={{ active: false }}
    cards={(s) => []} extraHeader={null} />;
}
