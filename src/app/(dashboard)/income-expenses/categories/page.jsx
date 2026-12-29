"use client";
import CrudPage from "@/features/crud/CrudPage";
import { StatusBadge } from "@/components/common";
import { label } from "@/constants/statuses";
const CLASS = ["sales_revenue", "other_income", "operating_expense", "stock_purchase", "salary_payment", "employee_advance", "supplier_settlement", "internal_transfer"].map((v) => ({ value: v, label: label(v) }));
const fields = [
  { name: "name", label: "Name", required: true }, { name: "type", label: "Type", type: "select", required: true, options: [{ value: "income", label: "Income" }, { value: "expense", label: "Expense" }] },
  { name: "classification", label: "Financial classification", type: "select", required: true, options: CLASS, default: "operating_expense" }, { name: "description", label: "Description", type: "textarea" }, { name: "active", label: "Active", type: "checkbox", default: true },
];
const columns = [{ accessorKey: "name", header: "Category" }, { accessorKey: "type", header: "Type", cell: ({ getValue }) => <StatusBadge status={getValue() === "income" ? "paid" : "unpaid"} text={label(getValue())} /> }, { accessorKey: "classification", header: "Classification", cell: ({ getValue }) => label(getValue()) }, { accessorKey: "system", header: "System", cell: ({ getValue }) => (getValue() ? "Protected" : "Custom") }, { accessorKey: "active", header: "Status", cell: ({ getValue }) => <StatusBadge status={getValue() === false ? "inactive" : "active"} /> }];
export default function Page() { return <CrudPage title="Finance Categories" subtitle="Income and expense categories. Used categories are deactivated, never deleted." entity="financeCategories" module="finance" singular="category" addLabel="Add Category" fields={fields} columns={columns} defaultSort={{ key: "name", dir: "asc" }} deactivatePatch={{ active: false }} filterFields={[{ name: "type", label: "Type", options: [{ value: "income", label: "Income" }, { value: "expense", label: "Expense" }] }]} />; }
