"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useDispatch } from "react-redux";
import { toast } from "sonner";
import { Plus, LayoutGrid, List, Search, Armchair, Users, Clock, Pencil } from "lucide-react";
import { dataApi, useListQuery, useRunOpMutation, useCreateMutation, useUpdateMutation } from "@/redux/api/dataApi";
import { loadOrder, clearCart, setField } from "@/redux/slices/posSlice";
import { PageHeader, Button, EmptyState } from "@/components/common";
import StatCard from "@/components/cards/StatCard";
import AppModal from "@/components/modals/AppModal";
import { Field, NumberInput, SelectInput, TextInput } from "@/components/forms/fields";
import { TABLE_STATUS } from "@/constants/statuses";
import { usePermission } from "@/hooks/usePermission";
import { formatMoney } from "@/utils/currency";
import { minutesSince } from "@/utils/dates";
import { errMsg } from "@/utils/apiError";
import { cn } from "@/utils/cn";

const SHAPE = ["round", "square", "rectangle"].map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) }));
const TABLE_IMAGES = {
  round: "/images/auth/round_table.png",
  square: "/images/auth/squre_table.png",
  rectangle: "/images/auth/rectangle_table.png",
};

export default function TablesPage() {
  const { can } = usePermission();
  const d = useDispatch();
  const router = useRouter();
  const { data: fl } = useListQuery({ entity: "floors", params: { limit: 100, sort: "order", order: "asc", filters: { active: true } } });
  const { data: tb } = useListQuery({ entity: "tables", params: { limit: 500, sort: "position", order: "asc" } });
  const { data: em } = useListQuery({ entity: "employees", params: { limit: 500, filters: { status: "active" } } });
  const [floor, setFloor] = useState(null);
  const [q, setQ] = useState("");
  const [view, setView] = useState("grid");
  const [sel, setSel] = useState(null);
  const [mode, setMode] = useState(null);
  const [arg, setArg] = useState("");
  const [form, setForm] = useState(null);
  const [run, { isLoading }] = useRunOpMutation();
  const [create] = useCreateMutation();
  const [update] = useUpdateMutation();

  const floors = fl?.data || [];
  const all = tb?.data || [];
  const waiters = (em?.data || []).filter((e) => ["Waiter", "Manager", "Cashier"].includes(e.designation));
  const s = tb?.summary || {};
  const cur = floor || floors[0]?.id;
  const tables = all.filter((t) => t.floorId === cur && (!q || t.name.toLowerCase().includes(q.toLowerCase())));

  const doAct = async (payload, msg) => {
    try {
      await run({ op: "tableAction", payload: { tableId: sel.id, ...payload } }).unwrap();
      toast.success(msg);
      setSel(null);
      setMode(null);
      setArg("");
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const startOrder = () => {
    d(clearCart());
    d(setField({ type: "dine_in", floorId: sel.floorId, tableId: sel.id, waiterId: sel.waiterId || "" }));
    router.push("/pos");
  };

  const openOrder = async () => {
    try {
      const r = await d(dataApi.endpoints.get.initiate({ entity: "orders", id: sel.currentOrderId }, { forceRefetch: true })).unwrap();
      d(loadOrder(r.data));
      router.push("/pos");
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const saveForm = async () => {
    try {
      const data = {
        name: form.name,
        floorId: form.floorId,
        seats: +form.seats,
        shape: form.shape,
        waiterId: form.waiterId || null,
        position: +form.position || all.length + 1,
        ...(form.id ? {} : { status: "available" }),
      };
      if (!data.name || !data.floorId || !(data.seats > 0)) throw new Error("Table number, floor and seats are required.");
      form.id
        ? await update({ entity: "tables", id: form.id, data: { ...data, ...(form.status ? { status: form.status } : {}) } }).unwrap()
        : await create({ entity: "tables", data }).unwrap();
      toast.success("Table saved locally");
      setForm(null);
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const free = all.filter((t) => t.status === "available" && t.id !== sel?.id);
  const occ = all.filter((t) => t.status === "occupied" && t.id !== sel?.id);

  const card = (t) => {
    const st = TABLE_STATUS[t.status];
    const img = TABLE_IMAGES[t.shape] || TABLE_IMAGES.round;

    return (
      <button
        key={t.id}
        type="button"
        onClick={() => {
          setSel(t);
          setMode(null);
        }}
        className={cn(
          "group relative overflow-hidden rounded-2xl border-2 text-left transition-all duration-200 hover:shadow-lg hover:-translate-y-0.5 aspect-square",
          st.box,
          t.shape === "round" && "rounded-[2rem]"
        )}
      >
        {/* Full-cover table image */}
        <img
          src={img}
          alt={`${t.shape} table`}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
        />

        {/* Strong bottom-focused gradient → perfect text readability */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-black/10" />

        {/* Content layer */}
        <div className="relative z-10 flex h-full flex-col justify-between p-3.5 text-white">
          {/* Top row */}
          <div className="flex items-start justify-between">
            <span className="text-[19px] font-extrabold tracking-tight drop-shadow-md">
              {t.name}
            </span>
            <span className="flex items-center gap-1 rounded-full bg-black/45 px-2 py-0.5 text-[12px] font-medium backdrop-blur-sm">
              <Users size={12} />
              {t.seats}
            </span>
          </div>

          {/* Bottom content */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className={cn("h-2.5 w-2.5 rounded-full ring-2 ring-white/50", st.dot)} />
              <span className="text-[13px] font-semibold tracking-wide drop-shadow">
                {st.label}
              </span>
            </div>

            {t.status === "occupied" && (
              <div className="space-y-0.5 text-[12.5px] font-medium drop-shadow">
                <div className="text-[14px] font-bold">{formatMoney(t.orderAmount)}</div>
                <div className="flex items-center gap-1 opacity-90">
                  <Clock size={12} />
                  {minutesSince(t.orderStartedAt)} min
                </div>
              </div>
            )}

            <div className="truncate text-[11.5px] font-medium opacity-90 drop-shadow">
              {t.waiterName || "No waiter assigned"}
            </div>
          </div>
        </div>
      </button>
    );
  };

  return (
    <div>
      <PageHeader
        title="Tables"
        subtitle="See which tables are free, take orders and assign waiters."
        actions={
          can("tables.create") && (
            <Button icon={Plus} onClick={() => setForm({ name: "", floorId: cur || "", seats: 4, shape: "round", waiterId: "" })}>
              Add Table
            </Button>
          )
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Total Tables" value={s.total ?? 0} icon={Armchair} tone="slate" />
        {Object.entries(TABLE_STATUS).map(([k, v]) => (
          <StatCard
            key={k}
            label={v.label}
            value={s[k] ?? 0}
            tone={{ available: "green", occupied: "red", reserved: "purple", cleaning: "yellow", out_of_service: "slate" }[k]}
          />
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
        <div className="card p-2">
          <div className="px-2 py-1 font-semibold">Restaurant Floors</div>
          {floors.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFloor(f.id)}
              className={cn(
                "mb-1 flex w-full items-center justify-between rounded-lg px-3 py-2 text-left",
                cur === f.id ? "bg-primary-light font-semibold" : "hover:bg-slate-50"
              )}
            >
              <span>{f.name}</span>
              <span className="text-[12px] text-muted">{all.filter((t) => t.floorId === f.id).length}</span>
            </button>
          ))}
        </div>

        <div className="card p-3">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h2 className="font-semibold">
              {floors.find((f) => f.id === cur)?.name}{" "}
              <span className="text-muted">({tables.length} tables)</span>
            </h2>
            <div className="relative ml-auto min-w-[160px]">
              <Search size={15} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                className="input pl-8"
                placeholder="Search table…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            <div className="flex rounded-lg border border-border">
              {[["grid", LayoutGrid], ["list", List]].map(([v, I]) => (
                <button
                  key={v}
                  type="button"
                  aria-label={v}
                  onClick={() => setView(v)}
                  className={cn("p-2", view === v && "bg-primary")}
                >
                  <I size={17} />
                </button>
              ))}
            </div>
          </div>

          {!tables.length ? (
            <EmptyState title="No tables on this floor" />
          ) : view === "grid" ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {tables.map(card)}
            </div>
          ) : (
            <div className="divide-y divide-border">
              {tables.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setSel(t);
                    setMode(null);
                  }}
                  className="flex w-full items-center justify-between py-2 text-left hover:bg-slate-50"
                >
                  <span className="font-semibold">
                    {t.name}{" "}
                    <span className="text-[12px] font-normal text-muted">
                      {t.seats} seats · {t.waiterName || "no waiter"}
                    </span>
                  </span>
                  <span className={cn("rounded-full border px-2 py-0.5 text-[12px]", TABLE_STATUS[t.status].box)}>
                    {TABLE_STATUS[t.status].label}
                  </span>
                </button>
              ))}
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-3 border-t border-border pt-3 text-[12px]">
            {Object.values(TABLE_STATUS).map((v) => (
              <span key={v.label} className="flex items-center gap-1.5">
                <span className={cn("h-3 w-3 rounded-full", v.dot)} />
                {v.label}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Action Modal */}
      <AppModal
        open={!!sel}
        onClose={() => {
          setSel(null);
          setMode(null);
        }}
        size="sm"
        title={sel ? `Table ${sel.name} — ${TABLE_STATUS[sel.status].label}` : ""}
      >
        {sel && !mode && (
          <div className="grid gap-2">
            {sel.status === "available" && can("pos.create") && (
              <Button onClick={startOrder}>Start Order</Button>
            )}
            {sel.status === "occupied" && (
              <Button onClick={openOrder}>Open Order ({sel.orderNo})</Button>
            )}
            {can("tables.assign") && (
              <Button variant="outline" onClick={() => setMode("assign")}>
                Assign / Transfer Waiter
              </Button>
            )}
            {sel.status === "occupied" && can("tables.transfer") && (
              <Button variant="outline" onClick={() => setMode("move")}>
                Move Order to Another Table
              </Button>
            )}
            {sel.status === "occupied" && can("tables.merge") && (
              <Button variant="outline" onClick={() => setMode("merge")}>
                Merge Tables
              </Button>
            )}
            {can("tables.update") && !sel.currentOrderId && (
              <>
                {sel.status !== "reserved" && (
                  <Button variant="outline" onClick={() => doAct({ action: "set_status", status: "reserved" }, "Table reserved")}>
                    Reserve Table
                  </Button>
                )}
                {sel.status !== "cleaning" && (
                  <Button variant="outline" onClick={() => doAct({ action: "set_status", status: "cleaning" }, "Marked cleaning")}>
                    Mark Cleaning
                  </Button>
                )}
                {sel.status !== "available" && (
                  <Button variant="outline" onClick={() => doAct({ action: "set_status", status: "available" }, "Marked available")}>
                    Mark Available
                  </Button>
                )}
                {sel.status !== "out_of_service" && (
                  <Button variant="outline" onClick={() => doAct({ action: "set_status", status: "out_of_service" }, "Marked out of service")}>
                    Mark Out of Service
                  </Button>
                )}
              </>
            )}
            {can("tables.update") && (
              <Button
                variant="outline"
                icon={Pencil}
                onClick={() => {
                  setForm({
                    id: sel.id,
                    name: sel.name,
                    floorId: sel.floorId,
                    seats: sel.seats,
                    shape: sel.shape,
                    waiterId: sel.waiterId || "",
                    position: sel.position,
                    status: sel.status,
                  });
                  setSel(null);
                }}
              >
                Edit Table
              </Button>
            )}
          </div>
        )}

        {sel && mode && (
          <div className="space-y-3">
            <Field
              label={
                { assign: "Waiter", move: "Move order to free table", merge: "Merge with occupied table" }[mode]
              }
            >
              <SelectInput
                placeholder="Select…"
                value={arg}
                onChange={(e) => setArg(e.target.value)}
                options={
                  mode === "assign"
                    ? waiters.map((w) => ({ value: w.id, label: w.name }))
                    : (mode === "move" ? free : occ).map((t) => ({ value: t.id, label: t.name }))
                }
              />
            </Field>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setMode(null)}>
                Back
              </Button>
              <Button
                loading={isLoading}
                disabled={!arg}
                onClick={() =>
                  doAct(
                    mode === "assign"
                      ? { action: "assign", waiterId: arg }
                      : mode === "move"
                      ? { action: "move", toTableId: arg }
                      : { action: "merge", withTableId: arg },
                    "Done"
                  )
                }
              >
                Confirm
              </Button>
            </div>
          </div>
        )}
      </AppModal>

      {/* Add / Edit Modal */}
      <AppModal
        open={!!form}
        onClose={() => setForm(null)}
        size="sm"
        title={form?.id ? "Edit table" : "Add table"}
        footer={
          <>
            <Button variant="outline" onClick={() => setForm(null)}>
              Cancel
            </Button>
            <Button onClick={saveForm}>Save</Button>
          </>
        }
      >
        {form && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Table number" required>
              <TextInput value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <Field label="Floor" required>
              <SelectInput
                placeholder="Select…"
                options={floors.map((f) => ({ value: f.id, label: f.name }))}
                value={form.floorId}
                onChange={(e) => setForm({ ...form, floorId: e.target.value })}
              />
            </Field>
            <Field label="Seating capacity" required>
              <NumberInput min={1} value={form.seats} onChange={(e) => setForm({ ...form, seats: e.target.value })} />
            </Field>
            <Field label="Shape">
              <SelectInput
                options={SHAPE}
                value={form.shape}
                onChange={(e) => setForm({ ...form, shape: e.target.value })}
              />
            </Field>
            <Field label="Display position">
              <NumberInput value={form.position ?? ""} onChange={(e) => setForm({ ...form, position: e.target.value })} />
            </Field>
            <Field label="Assigned employee">
              <SelectInput
                placeholder="None"
                options={waiters.map((w) => ({ value: w.id, label: w.name }))}
                value={form.waiterId}
                onChange={(e) => setForm({ ...form, waiterId: e.target.value })}
              />
            </Field>
          </div>
        )}
      </AppModal>
    </div>
  );
}