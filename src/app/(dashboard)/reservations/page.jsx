"use client";
import { useRouter } from "next/navigation";
import { useDispatch } from "react-redux";
import { PlayCircle, CalendarClock, CalendarDays, CalendarCheck, CheckCircle2, XCircle } from "lucide-react";
import CrudPage from "@/features/crud/CrudPage";
import { StatusBadge } from "@/components/common";
import { PAYMENT_METHODS } from "@/constants/paymentMethods";
import { formatMoney } from "@/utils/currency";
import { toDateInput } from "@/utils/dates";
import { setField, clearCart, setCustomer } from "@/redux/slices/posSlice";
const ST = ["pending", "confirmed", "arrived", "completed", "cancelled", "no_show"].map((v) => ({ value: v, label: v.replace("_", " ").replace(/^./, (c) => c.toUpperCase()) }));
const fields = [
  { name: "customerName", label: "Customer name", required: true }, { name: "customerPhone", label: "Mobile number", type: "tel", required: true },
  { name: "date", label: "Reservation date", type: "date", required: true, default: toDateInput() }, { name: "guests", label: "Number of guests", type: "number", min: 1, required: true, default: 2 },
  { name: "startTime", label: "Start time", type: "time", required: true }, { name: "endTime", label: "End time", type: "time", required: true },
  { name: "floorId", label: "Floor", optionsFrom: { entity: "floors" } }, { name: "tableId", label: "Table", required: true, optionsFrom: { entity: "tables", label: "name" } },
  { name: "advance", label: "Advance payment (Rs.)", type: "number", min: 0, default: 0 }, { name: "advanceMethod", label: "Payment method", type: "select", options: PAYMENT_METHODS, default: "cash" },
  { name: "status", label: "Status", type: "select", options: ST, default: "pending", required: true }, { name: "notes", label: "Notes", type: "textarea" },
];
export default function Page() {
  const d = useDispatch(); const router = useRouter();
  const columns = [{ accessorKey: "customerName", header: "Customer" }, { accessorKey: "customerPhone", header: "Mobile" }, { accessorKey: "date", header: "Date" }, { accessorKey: "startTime", header: "Time", cell: ({ row }) => `${row.original.startTime} – ${row.original.endTime}` }, { accessorKey: "tableName", header: "Table" }, { accessorKey: "guests", header: "Guests" }, { accessorKey: "advance", header: "Advance", cell: ({ getValue }) => (getValue() ? formatMoney(getValue()) : "—") }, { accessorKey: "status", header: "Status", cell: ({ getValue }) => <StatusBadge status={getValue()} /> }];
  return <CrudPage title="Reservations" subtitle="Book tables before customers arrive. Overlaps and capacity are checked." entity="reservations" module="reservations" singular="reservation" addLabel="New Reservation" fields={fields} columns={columns} searchFields={["customerName", "customerPhone", "tableName"]} defaultSort={{ key: "date", dir: "desc" }} dateField="date"
    filterFields={[{ name: "status", label: "Status", options: ST }]} deactivatePatch={{ status: "cancelled" }}
    rowActions={(r) => (["confirmed", "arrived", "pending"].includes(r.status) ? [{ label: "Start order", icon: PlayCircle, onClick: () => { d(clearCart()); d(setField({ type: "dine_in", floorId: r.floorId, tableId: r.tableId, guests: r.guests })); d(setCustomer({ name: r.customerName, phone: r.customerPhone })); router.push("/pos"); } }] : [])}
    cards={(s) => [{ label: "Total Reservations", value: s.total ?? 0, icon: CalendarClock, tone: "blue" }, { label: "Today's", value: s.today ?? 0, icon: CalendarDays, tone: "orange" }, { label: "Upcoming", value: s.upcoming ?? 0, icon: CalendarCheck, tone: "purple" }, { label: "Confirmed", value: s.confirmed ?? 0, icon: CheckCircle2, tone: "green" }, { label: "Cancelled", value: s.cancelled ?? 0, icon: XCircle, tone: "red" }]} />;
}
