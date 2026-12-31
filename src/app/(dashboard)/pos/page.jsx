"use client";
import { useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { toast } from "sonner";
import { Search, Plus, Minus, Trash2, ShoppingCart, Pause, Play, Printer, CreditCard, CheckCircle2, ChefHat, Save, Eraser, FilePlus2, StickyNote, X, ReceiptText, UtensilsCrossed } from "lucide-react";
import { dataApi, useListQuery, useRunOpMutation, useQueryOpQuery } from "@/redux/api/dataApi";
import { addItem, changeQty, removeItem, setNote, clearCart, loadOrder, setField, setCustomer, loadCart } from "@/redux/slices/posSlice";
import { PageHeader, Button, StatusBadge } from "@/components/common";
import AppModal from "@/components/modals/AppModal";
import PaymentModal from "@/components/modals/PaymentModal";
import PrintPreviewModal from "@/components/printing/PrintPreviewModal";
import { Field, NumberInput, SelectInput, TextInput } from "@/components/forms/fields";
import { ORDER_TYPES } from "@/constants/statuses";
import { calcOrderTotals, lineTotal } from "@/utils/calculations";
import { formatMoney } from "@/utils/currency";
import { usePermission } from "@/hooks/usePermission";
import { useDebounce } from "@/hooks/useDebounce";
import { errMsg } from "@/utils/apiError";
import { cn } from "@/utils/cn";
const CHIPS = ["Less spicy", "Extra spicy", "No onion", "Extra cheese", "No mayonnaise"];
const ACTIVE = ["draft", "new", "preparing", "ready", "served"];
export default function POSPage() {
  const d = useDispatch(); const cart = useSelector((s) => s.pos); const { can, user } = usePermission();
  const [cat, setCat] = useState("all"); const [q, setQ] = useState(""); const dq = useDebounce(q, 200);
  const [chooser, setChooser] = useState(null); const [payOpen, setPayOpen] = useState(false); const [print, setPrint] = useState(null); const [cartOpen, setCartOpen] = useState(false); const [noteFor, setNoteFor] = useState(null); const [heldOpen, setHeldOpen] = useState(false);
  const [run, { isLoading: busy }] = useRunOpMutation();
  const L = (entity, params, opts) => useListQuery({ entity, params }, opts);
  const cats = L("categories", { limit: 200, sort: "order", order: "asc", filters: { active: true } }).data?.data || [];
  const items = L("menuItems", { limit: 500, sort: "name", order: "asc", filters: { active: true } }).data?.data || [];
  const floors = L("floors", { limit: 100, sort: "order", order: "asc", filters: { active: true } }).data?.data || [];
  const tables = L("tables", { limit: 500, sort: "position", order: "asc" }).data?.data || [];
  const emps = L("employees", { limit: 500, filters: { status: "active" } }).data?.data || [];
  const custs = L("customers", { limit: 500, sort: "name", order: "asc" }, { skip: !can("customers.view") }).data?.data || [];
  const active = L("orders", { limit: 12, filters: { status: ACTIVE }, sort: "createdAt", order: "desc" }).data?.data || [];
  const held = L("heldCarts", { limit: 50 }).data?.data || [];
  const settings = useQueryOpQuery({ op: "getSettings", payload: {} }).data?.data || {};
  const waiters = emps.filter((e) => ["Waiter", "Manager", "Cashier"].includes(e.designation)); const riders = emps.filter((e) => e.designation === "Delivery Rider");
  const visible = useMemo(() => items.filter((i) => (cat === "all" || i.categoryId === cat) && (!dq || i.name.toLowerCase().includes(dq.toLowerCase()))), [items, cat, dq]);
  const totals = calcOrderTotals(cart.items, { discountType: cart.discountType, discountValue: cart.discountValue, taxEnabled: settings.taxEnabled, taxRate: settings.taxRate, serviceEnabled: settings.serviceEnabled, serviceAmount: settings.serviceAmount, delivery: cart.type === "delivery" ? +cart.deliveryCharge || 0 : 0 });
  const remaining = Math.max(0, totals.total - cart.paid);
  const floorTables = tables.filter((t) => !cart.floorId || t.floorId === cart.floorId);
  const fetchOrder = (id) => d(dataApi.endpoints.get.initiate({ entity: "orders", id }, { forceRefetch: true })).unwrap().then((r) => r.data);
  const fetchPayments = (orderId) => d(dataApi.endpoints.list.initiate({ entity: "payments", params: { filters: { orderId }, limit: 100 } }, { forceRefetch: true })).unwrap().then((r) => r.data.data);
  const persist = async (sendKot) => {
    const payload = { cart: { ...cart, items: cart.items.map(({ lineId, itemId, name, variant, qty, addons, note, sentQty }) => ({ lineId, itemId, name, variant, qty, addons, note, sentQty })) }, sendKot };
    const r = await run({ op: "saveOrder", payload }).unwrap(); d(loadOrder(r.data)); return r.data;
  };
  const act = (fn, ok) => async () => { try { const r = await fn(); if (ok) toast.success(ok); return r; } catch (e) { toast.error(errMsg(e)); } };
  const pickItem = (it) => {
    if (!it.available) return toast.error(`${it.name} is unavailable`);
    if (it.variants?.length || it.addons?.length) {
      setChooser({ item: it, variant: it.variants?.[0]?.name || null, addons: [] });
    } else {
      d(addItem({ item: it }));
    }
  };
  const confirmChooser = () => { const { item, variant, addons } = chooser; const v = item.variants?.find((x) => x.name === variant); d(addItem({ item: v ? { ...item, price: v.price } : item, variant, addons: addons.map((a) => ({ name: a.name, price: a.price })) })); setChooser(null); };
  const selectTable = async (tableId) => {
    const t = tables.find((x) => x.id === tableId);
    d(
      setField({
        tableId,
        waiterId: t?.waiterId || cart.waiterId || "",
        floorId: t?.floorId || cart.floorId,
      })
    );
    if (t?.currentOrderId && t.currentOrderId !== cart.orderId) {
      try {
        d(loadOrder(await fetchOrder(t.currentOrderId)));
        toast.info(`Opened existing order on table ${t.name}`);
      } catch (e) {
        toast.error(errMsg(e));
      }
    }
  };
  const openOrder = async (id) => { try { d(loadOrder(await fetchOrder(id))); setCartOpen(true); } catch (e) { toast.error(errMsg(e)); } };
  const place = act(async () => persist(false), "Order saved locally");
  const sendKitchen = act(async () => persist(true), "Sent to kitchen");
  const holdCart = async () => { if (!cart.items.length) return toast.error("Cart is empty"); try { await d(dataApi.endpoints.create.initiate({ entity: "heldCarts", data: { label: cart.type === "dine_in" ? `Table ${tables.find((t) => t.id === cart.tableId)?.name || "?"}` : cart.customer.name || "Walk-in", cart } })).unwrap(); d(clearCart()); toast.success("Order held — resume it any time"); } catch (e) { toast.error(errMsg(e)); } };
  const resume = async (h) => { d(loadCart(h.cart)); await d(dataApi.endpoints.remove.initiate({ entity: "heldCarts", id: h.id })); setHeldOpen(false); toast.success("Order resumed"); };
  const printSlip = (kind) => async () => { try { const o = cart.orderId ? await fetchOrder(cart.orderId) : await persist(false); setPrint({ order: o, kind, payments: [] }); } catch (e) { toast.error(errMsg(e)); } };
  const receive = async () => { try { const o = cart.orderId ? await persist(false) : await persist(false); if (remaining <= 0 && o.paid >= o.total) return toast.info("Nothing outstanding"); setPayOpen(true); } catch (e) { toast.error(errMsg(e)); } };
  const submitPay = async (payments, change) => {
    try {
      await run({
        op: "addPayment",
        payload: { orderId: cart.orderId, payments },
      }).unwrap();
      d(loadOrder(await fetchOrder(cart.orderId)));
      setPayOpen(false);
      toast.success(
        `Payment received successfully${change ? ` — return ${formatMoney(change)}` : ""
        }`
      );
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const complete = async () => { try { const o = await persist(true); await run({ op: "completeOrder", payload: { orderId: o.id } }).unwrap(); const done = await fetchOrder(o.id); setPrint({ order: done, kind: "bill", payments: await fetchPayments(o.id), completed: true }); toast.success("Order completed"); } catch (e) { toast.error(errMsg(e)); } };
  const empty = !cart.items.length;
  const panel = (
    <div className="min-h-0 flex-1 bg-white space-y-3 overflow-y-auto p-2 sm:p-3">
      <div className="flex items-center justify-between bg-sidebar px-4 py-3 text-white"><div className="font-semibold">Order {cart.orderNo ? `#${cart.orderNo}` : "(new)"}</div><button type="button" className="lg:hidden" aria-label="Close cart" onClick={() => setCartOpen(false)}><X size={20} /></button></div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
        <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
          {ORDER_TYPES.map((t) => (
            <button
              key={t.value}
              type="button"
              disabled={!!cart.orderId}
              onClick={() => d(setField({ type: t.value }))}
              className={cn(
                "rounded-md py-2 text-[12px] font-semibold sm:text-[13px]",
                cart.type === t.value ? "bg-primary" : "text-slate-600"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        {cart.type === "dine_in" && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Field label="Floor" className="min-w-0">
              <SelectInput
                placeholder="All floors"
                options={floors.map((f) => ({ value: f.id, label: f.name }))}
                value={cart.floorId || ""}
                onChange={(e) =>
                  d(setField({ floorId: e.target.value, tableId: "" }))
                }
                disabled={!!cart.orderId}
              />
            </Field>
            <Field label="Table" className="min-w-0">
              <SelectInput
                placeholder="Select…"
                options={floorTables.map((t) => ({
                  value: t.id,
                  label: `${t.name} · ${t.status === "occupied"
                    ? "occupied"
                    : t.status === "available"
                      ? `${t.seats} seats`
                      : t.status
                    }`,
                  disabled: t.status === "out_of_service",
                }))}
                value={cart.tableId || ""}
                onChange={(e) => selectTable(e.target.value)}
                disabled={!!cart.orderId && !!cart.tableId}
              />
            </Field>
            <Field label="Waiter" className="min-w-0">
              <SelectInput
                placeholder="Select…"
                options={waiters.map((w) => ({ value: w.id, label: w.name }))}
                value={cart.waiterId || ""}
                onChange={(e) => d(setField({ waiterId: e.target.value }))}
              />
            </Field>
            <Field label="Guests" className="min-w-0">
              <NumberInput
                value={cart.guests}
                min={1}
                onChange={(e) => d(setField({ guests: +e.target.value }))}
              />
            </Field>
          </div>
        )}
        {cart.type !== "dine_in" && <div className="grid grid-cols-2 gap-2">
          {custs.length > 0 && <Field label="Existing customer" className="col-span-2"><SelectInput placeholder="Select (optional)…" options={custs.map((c) => ({ value: c.id, label: `${c.name} · ${c.phone}` }))} value={cart.customer.id || ""} onChange={(e) => { const c = custs.find((x) => x.id === e.target.value); d(setCustomer(c ? { id: c.id, name: c.name, phone: c.phone, address: c.address, area: c.area } : { id: null })); }} /></Field>}
          <Field label={cart.type === "delivery" ? "Customer name *" : "Customer name"}><TextInput value={cart.customer.name} onChange={(e) => d(setCustomer({ name: e.target.value }))} /></Field>
          <Field label={cart.type === "delivery" ? "Mobile *" : "Mobile"}><TextInput inputMode="tel" value={cart.customer.phone} onChange={(e) => d(setCustomer({ phone: e.target.value }))} /></Field>
          {cart.type === "takeaway" && <Field label="Pickup time" className="col-span-2"><TextInput type="time" value={cart.pickupTime} onChange={(e) => d(setField({ pickupTime: e.target.value }))} /></Field>}
          {cart.type === "delivery" && <><Field label="Address *" className="col-span-2"><TextInput value={cart.customer.address} onChange={(e) => d(setCustomer({ address: e.target.value }))} /></Field><Field label="Area"><TextInput value={cart.customer.area} onChange={(e) => d(setCustomer({ area: e.target.value }))} /></Field><Field label="Landmark"><TextInput value={cart.customer.landmark} onChange={(e) => d(setCustomer({ landmark: e.target.value }))} /></Field><Field label="Rider"><SelectInput placeholder="Assign later" options={riders.map((r) => ({ value: r.id, label: r.name }))} value={cart.riderId} onChange={(e) => d(setField({ riderId: e.target.value }))} /></Field><Field label="Delivery charges"><NumberInput min={0} value={cart.deliveryCharge} onChange={(e) => d(setField({ deliveryCharge: +e.target.value }))} /></Field></>}</div>}
        {cart.type === "dine_in" && can("customers.view") && custs.length > 0 && <Field label="Customer (needed for credit)"><SelectInput placeholder="Walk-in" options={custs.map((c) => ({ value: c.id, label: `${c.name} · ${c.phone}` }))} value={cart.customer.id || ""} onChange={(e) => { const c = custs.find((x) => x.id === e.target.value); d(setCustomer(c ? { id: c.id, name: c.name, phone: c.phone } : { id: null, name: "", phone: "" })); }} /></Field>}
        <div className="flex items-center justify-between"><h3 className="font-semibold">Ordered items</h3><span className="text-[12px] text-muted">Total items: {totals.itemCount}</span></div>
        {empty ? (
          <div className="rounded-lg border border-dashed border-border p-6 text-center text-muted">
            <ShoppingCart className="mx-auto mb-1" />
            Tap a food item to add it
          </div>
        ) : (
          cart.items.map((l, idx) => (
            <div
              key={l.lineId || l._id || `${l.itemId || "item"}-${idx}`}
              className="rounded-lg border border-border p-2"
            >
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{l.name}</div>
                  {l.addons?.length > 0 && (
                    <div className="text-[12px] text-muted">
                      + {l.addons.map((a) => a.name).join(", ")}
                    </div>
                  )}
                  {l.note && (
                    <div className="text-[12px] text-orange-700">“{l.note}”</div>
                  )}
                  <div className="text-[12px] text-muted">
                    {formatMoney(l.price)} each
                    {l.sentQty > 0 && ` · ${l.sentQty} sent`}
                  </div>
                </div>
                <div className="text-right font-semibold">
                  {formatMoney(lineTotal(l))}
                </div>
              </div>
              <div className="mt-1.5 flex items-center justify-between">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Decrease"
                    className="grid h-8 w-8 place-items-center rounded-full border border-border"
                    onClick={() =>
                      d(changeQty({ lineId: l.lineId || l._id, delta: -1 }))
                    }
                  >
                    <Minus size={14} />
                  </button>
                  <span className="w-7 text-center font-semibold">{l.qty}</span>
                  <button
                    type="button"
                    aria-label="Increase"
                    className="grid h-8 w-8 place-items-center rounded-full border border-border"
                    onClick={() =>
                      d(changeQty({ lineId: l.lineId || l._id, delta: 1 }))
                    }
                  >
                    <Plus size={14} />
                  </button>
                </div>
                <div className="flex gap-1">
                  <button
                    type="button"
                    aria-label="Add note"
                    className="rounded-lg p-2 hover:bg-slate-100"
                    onClick={() =>
                      setNoteFor(
                        noteFor === (l.lineId || l._id)
                          ? null
                          : l.lineId || l._id
                      )
                    }
                  >
                    <StickyNote size={16} />
                  </button>
                  {(l.sentQty || 0) === 0 && (
                    <button
                      type="button"
                      aria-label="Remove"
                      className="rounded-lg p-2 text-danger hover:bg-red-50"
                      onClick={() => d(removeItem(l.lineId || l._id))}
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              </div>
              {noteFor === (l.lineId || l._id) && (
                <div className="mt-2">
                  <div className="mb-1 flex flex-wrap gap-1">
                    {CHIPS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        className="rounded-full border border-border px-2 py-0.5 text-[11px] hover:bg-primary-light"
                        onClick={() =>
                          d(
                            setNote({
                              lineId: l.lineId || l._id,
                              note: l.note ? `${l.note}, ${c}` : c,
                            })
                          )
                        }
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                  <TextInput
                    placeholder="Cooking instructions…"
                    value={l.note}
                    onChange={(e) =>
                      d(
                        setNote({
                          lineId: l.lineId || l._id,
                          note: e.target.value,
                        })
                      )
                    }
                  />
                </div>
              )}
            </div>
          ))
        )}
        {settings.discountsEnabled !== false && can("pos.discount") && !empty && <div className="grid grid-cols-[1fr_110px] gap-2"><Field label="Discount"><NumberInput min={0} value={cart.discountValue} onChange={(e) => d(setField({ discountValue: +e.target.value }))} /></Field><Field label="Type"><SelectInput options={[{ value: "amount", label: "Rs." }, { value: "percent", label: "%" }]} value={cart.discountType} onChange={(e) => d(setField({ discountType: e.target.value }))} /></Field></div>}
      </div>
      <div className="border-t border-border p-3">
        <div className="space-y-0.5 text-[13px]">{[["Subtotal", totals.subtotal], ["Discount", -totals.discount, totals.discount > 0], ["Tax", totals.tax, totals.tax > 0], ["Service charges", totals.service, totals.service > 0], ["Delivery charges", totals.delivery, totals.delivery > 0]].filter((r) => r[2] === undefined || r[2]).map(([k, v]) => <div key={k} className="flex justify-between"><span className="text-muted">{k}</span><span>{formatMoney(v)}</span></div>)}
          <div className="flex justify-between rounded-lg bg-primary px-3 py-2 text-[16px] font-bold"><span>Grand total</span><span>{formatMoney(totals.total)}</span></div>
          <div className="flex justify-between"><span className="text-muted">Paid</span><span>{formatMoney(cart.paid)}</span></div><div className="flex justify-between font-semibold"><span>Remaining</span><span className={remaining > 0 ? "text-danger" : "text-success"}>{formatMoney(remaining)}</span></div></div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button icon={Save} loading={busy} disabled={empty} onClick={place}>Place Order</Button>
          <Button variant="success" icon={ChefHat} disabled={empty || busy} onClick={sendKitchen}>Send to Kitchen</Button>
          <Button variant="outline" icon={CreditCard} disabled={empty || busy} onClick={receive}>Receive Payment</Button>
          {can("pos.completeOrder") ? <Button variant="outline" icon={CheckCircle2} disabled={empty || busy} onClick={complete}>Complete Order</Button> : <span />}
          <Button variant="outline" icon={Printer} disabled={empty} onClick={printSlip("kot")}>Print KOT</Button>
          <Button variant="outline" icon={ReceiptText} disabled={empty} onClick={printSlip("slip")}>Order Slip</Button>
          <Button variant="outline" icon={Printer} disabled={empty} onClick={printSlip("bill")}>Print Bill</Button>
          <Button variant="outline" icon={Pause} disabled={empty || !!cart.orderId} onClick={holdCart}>Hold Order</Button>
          <Button variant="outline" icon={Play} onClick={() => setHeldOpen(true)}>Resume ({held.length})</Button>
          <Button variant="outline" icon={Eraser} disabled={empty} onClick={() => d(clearCart())}>Clear Cart</Button>
          <Button variant="outline" icon={FilePlus2} className="col-span-2" onClick={() => d(clearCart())}>New Order</Button></div>
      </div>
    </div>
  );
  return (
    <div className="-m-3 flex h-[calc(100vh-4rem)] sm:-m-5">
      <div className="flex min-w-0 flex-1 flex-col p-3 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-2"><h1 className="text-[22px] font-bold">Take Order (POS)</h1>{cart.orderId && (
          <StatusBadge status="preparing" text={`Editing ${cart.orderNo}`} />
        )}</div>
        {active.length > 0 && <div className="mb-3 flex gap-2 overflow-x-auto pb-1">{active.map((o) => <button key={o.id} type="button" onClick={() => openOrder(o.id)} className={cn("min-w-[130px] shrink-0 rounded-lg border bg-white p-2 text-left text-[12px]", cart.orderId === o.id ? "border-primary ring-2 ring-primary/40" : "border-border")}><div className="font-semibold">{o.orderNo}</div><div className="text-muted">{o.type === "dine_in" ? `Table ${o.tableName}` : o.type === "delivery" ? "Delivery" : "Takeaway"}</div><StatusBadge status={o.status} /></button>)}</div>}
        <div className="mb-3 flex flex-wrap items-center gap-2"><div className="relative min-w-[180px] flex-1"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="input pl-9" placeholder="Search menu item…" value={q} onChange={(e) => setQ(e.target.value)} /></div></div>
        <div className="mb-3 flex gap-2 overflow-x-auto pb-1"><button type="button" onClick={() => setCat("all")} className={cn("shrink-0 rounded-xl border px-4 py-2 text-[13px] font-semibold", cat === "all" ? "border-primary bg-primary" : "border-border bg-white")}>All Items <span className="text-[11px] font-normal">({items.length})</span></button>{cats.map((c) => <button key={c.id} type="button" onClick={() => setCat(c.id)} className={cn("shrink-0 rounded-xl border px-4 py-2 text-[13px] font-semibold", cat === c.id ? "border-primary bg-primary" : "border-border bg-white")}>{c.name}</button>)}</div>
        <div className="min-h-0 flex-1 overflow-y-auto pb-20 lg:pb-2"><div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
          {visible.map((it) => {
            const price = it.variants?.length ? Math.min(...it.variants.map((v) => v.price)) : it.price; return (
              <button key={it.id} type="button" onClick={() => pickItem(it)} className={cn("card overflow-hidden text-left transition hover:shadow-md", !it.available && "opacity-50")}>
                <div className="relative h-24 w-full overflow-hidden bg-gradient-to-br from-primary-light to-amber-100">
                  {it.image ? (
                    <img
                      src={it.image}
                      alt=""
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                  ) : (
                    <div className="grid h-full w-full place-items-center">
                      <UtensilsCrossed className="text-amber-500" size={32} />
                    </div>
                  )}
                </div>
                <div className="p-2.5">
                  <div className="line-clamp-2 min-h-[2.4em] text-[13px] font-semibold leading-tight">
                    {it.name}
                  </div>
                  <div className="mt-1 flex items-center justify-between">
                    <span className="font-bold">
                      {it.variants?.length ? "from " : ""}
                      {formatMoney(price)}
                    </span>
                    {it.available ? (
                      <span className="grid h-7 w-7 place-items-center rounded-full bg-primary">
                        <Plus size={16} />
                      </span>
                    ) : (
                      <span className="text-[11px] text-danger">Unavailable</span>
                    )}
                  </div>
                </div>
              </button>);
          })}
          {!visible.length && <div className="col-span-full p-10 text-center text-muted">No items found</div>}</div></div>
      </div>
      <div className="hidden w-full max-w-[420px] shrink-0 border-l border-border lg:flex lg:w-[min(420px,40vw)]">
        {panel}
      </div>
      {cartOpen && <div className="fixed inset-0 z-40 bg-white lg:hidden">{panel}</div>}
      {!cartOpen && <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 bg-sidebar p-3 text-white lg:hidden"><div><div className="text-[12px] text-slate-300">{totals.itemCount} items</div><div className="text-[18px] font-bold">{formatMoney(totals.total)}</div></div><Button icon={ShoppingCart} onClick={() => setCartOpen(true)}>View Cart</Button></div>}
      <AppModal open={!!chooser} onClose={() => setChooser(null)} size="sm" title={chooser?.item.name} footer={<><Button variant="outline" onClick={() => setChooser(null)}>Cancel</Button><Button onClick={confirmChooser}>Add to order</Button></>}>
        {chooser && <div className="space-y-4">{chooser.item.variants?.length > 0 && <div><div className="label">Size / portion</div><div className="grid gap-2">{chooser.item.variants.map((v) => <button key={v.name} type="button" onClick={() => setChooser({ ...chooser, variant: v.name })} className={cn("flex justify-between rounded-lg border p-3", chooser.variant === v.name ? "border-primary bg-primary-light" : "border-border")}><span>{v.name}</span><b>{formatMoney(v.price)}</b></button>)}</div></div>}
          {chooser.item.addons?.length > 0 && <div><div className="label">Extras</div>{chooser.item.addons.map((a) => { const on = chooser.addons.some((x) => x.name === a.name); return <label key={a.name} className="flex items-center justify-between py-1"><span className="flex items-center gap-2"><input type="checkbox" className="accent-[#FFC400]" checked={on} onChange={() => setChooser({ ...chooser, addons: on ? chooser.addons.filter((x) => x.name !== a.name) : [...chooser.addons, a] })} />{a.name}</span><span>+{formatMoney(a.price)}</span></label>; })}</div>}</div>}
      </AppModal>
      <AppModal open={heldOpen} onClose={() => setHeldOpen(false)} size="sm" title="Held orders">{!held.length ? <p className="text-muted">No held orders.</p> : held.map((h) => <div key={h.id} className="mb-2 flex items-center justify-between rounded-lg border border-border p-3"><div><div className="font-semibold">{h.label}</div><div className="text-[12px] text-muted">{h.cart.items.length} items</div></div><Button onClick={() => resume(h)}>Resume</Button></div>)}</AppModal>
      <PaymentModal open={payOpen} onClose={() => setPayOpen(false)} total={totals.total} paid={cart.paid} onSubmit={submitPay} loading={busy} />
      <PrintPreviewModal open={!!print} onClose={() => setPrint(null)} order={print?.order} payments={print?.payments} settings={settings} kind={print?.kind} onNew={print?.completed ? () => { d(clearCart()); setPrint(null); setCartOpen(false); } : undefined} />
    </div>
  );
}
