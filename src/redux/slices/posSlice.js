import { createSlice } from "@reduxjs/toolkit";
import { uid } from "@/offline/idManager";
export const emptyCart = () => ({ orderId: null, orderNo: null, type: "dine_in", floorId: "", tableId: "", waiterId: "", guests: 2, customer: { id: null, name: "", phone: "", address: "", area: "", landmark: "" }, riderId: "", deliveryCharge: 0, discountType: "amount", discountValue: 0, pickupTime: "", notes: "", items: [], paid: 0 });
const slice = createSlice({ name: "pos", initialState: emptyCart(), reducers: {
  setField: (s, a) => { Object.assign(s, a.payload); },
  setCustomer: (s, a) => { s.customer = { ...s.customer, ...a.payload }; },
  addItem: (s, a) => {
    const { item, variant, addons = [] } = a.payload; const key = item.id + (variant || "") + addons.map((x) => x.name).join("|");
    const ex = s.items.find((l) => l.key === key && !l.note && l.sentQty === 0);
    if (ex) ex.qty += 1; else s.items.push({ lineId: uid(), key, itemId: item.id, name: item.name + (variant ? ` (${variant})` : ""), variant: variant || null, qty: 1, price: item.price, addons, note: "", sentQty: 0 });
  },
  changeQty: (s, a) => { const l = s.items.find((x) => x.lineId === a.payload.lineId); if (l) l.qty = Math.max(l.sentQty || 1, l.qty + a.payload.delta); },
  removeItem: (s, a) => { s.items = s.items.filter((l) => l.lineId !== a.payload || l.sentQty > 0); },
  setNote: (s, a) => { const l = s.items.find((x) => x.lineId === a.payload.lineId); if (l) l.note = a.payload.note; },
  clearCart: () => emptyCart(),
  loadOrder: (s, a) => { const o = a.payload; return { ...emptyCart(), orderId: o.id, orderNo: o.orderNo, type: o.type, floorId: o.floorId || "", tableId: o.tableId || "", waiterId: o.waiterId || "", guests: o.guests || 2, customer: { id: o.customerId, name: o.customerName || "", phone: o.customerPhone || "", address: o.address || "", area: o.area || "", landmark: o.landmark || "" }, riderId: o.riderId || "", deliveryCharge: o.delivery || 0, discountType: o.discountType, discountValue: o.discountValue, notes: o.notes || "", paid: o.paid, items: o.items.map((l) => ({ ...l, key: l.lineId })) }; },
  loadCart: (s, a) => ({ ...emptyCart(), ...a.payload }),
} });
export const { setField, setCustomer, addItem, changeQty, removeItem, setNote, clearCart, loadOrder, loadCart } = slice.actions; export default slice.reducer;
