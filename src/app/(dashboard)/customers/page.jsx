"use client";
import CrudPage from "@/features/crud/CrudPage";
import { StatusBadge } from "@/components/common";
import { Users, UserCheck, CreditCard, Wallet } from "lucide-react";
import { formatMoney } from "@/utils/currency";
const fields = [
  { name: "name", label: "Full name", required: true }, { name: "phone", label: "Mobile number", type: "tel", required: true, placeholder: "0300 1234567" },
  { name: "address", label: "Address", span: 2 }, { name: "area", label: "Area" }, { name: "creditLimit", label: "Credit limit (Rs.)", type: "number", min: 0, default: 0, hint: "0 = unlimited when credit sales are allowed" },
  { name: "notes", label: "Notes", type: "textarea" }, { name: "status", label: "Status", type: "select", options: [{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }], default: "active", required: true },
];
const columns = [
  { accessorKey: "name", header: "Customer Name" }, { accessorKey: "phone", header: "Mobile" }, { accessorKey: "totalOrders", header: "Orders" },
  { accessorKey: "totalPurchases", header: "Total Purchases", cell: ({ getValue }) => formatMoney(getValue()) }, { accessorKey: "totalPaid", header: "Total Paid", cell: ({ getValue }) => formatMoney(getValue()) },
  { accessorKey: "balance", header: "Balance", cell: ({ getValue }) => <span className={getValue() > 0 ? "font-semibold text-danger" : ""}>{formatMoney(getValue())}</span> },
  { accessorKey: "status", header: "Status", cell: ({ getValue }) => <StatusBadge status={getValue()} /> },
];
export default function Page() {
  return <CrudPage title="Customers" subtitle="Customer contacts, order history and credit balances." entity="customers" module="customers" singular="customer" addLabel="Add Customer" fields={fields} columns={columns} searchFields={["name", "phone"]} defaultSort={{ key: "name", dir: "asc" }} detailHref={(r) => `/customers/${r.id}`} deactivatePatch={{ status: "inactive" }}
    filterFields={[{ name: "status", label: "Status", options: [{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }] }]}
    cards={(s) => [{ label: "Total Customers", value: s.total ?? 0, icon: Users, tone: "blue" }, { label: "Active Customers", value: s.active ?? 0, icon: UserCheck, tone: "green" }, { label: "Credit Customers", value: s.credit ?? 0, icon: CreditCard, tone: "orange" }, { label: "Total Outstanding", value: formatMoney(s.outstanding), icon: Wallet, tone: "red" }]} />;
}
