import { getDb } from "@/offline/db";
import { queueOperation } from "@/offline/outbox";
import { nowIso } from "@/offline/idManager";
import { err, stamp, need, nextNo } from "./common";
const OUT = ["use", "waste", "damaged", "expired"];
export async function stockOp(ctx, { itemId, op, qty, reason }) {
  const db = getDb();
  need(ctx, "inventory.update");
  qty = Number(qty);
  if (!["add", "use", "waste", "damaged", "expired", "adjust"].includes(op) || !(qty >= 0) || (op !== "adjust" && qty === 0)) throw err("Enter a valid quantity.", "VALIDATION_ERROR");
  if (op !== "add" && op !== "use" && !reason?.trim()) throw err("A reason is required.", "VALIDATION_ERROR");

  const result = await db.transaction("rw", [db.inventory, db.stockMovements], async () => {
    const it = await db.inventory.get(itemId); if (!it) throw err("Item not found.", "NOT_FOUND");
    let next = it.currentStock;
    if (op === "add") next += qty;
    else if (op === "adjust") next = qty;
    else next -= qty;
    if (next < 0) throw err(`Not enough stock. Current stock is ${it.currentStock} ${it.unit}.`, "VALIDATION_ERROR");
    await db.inventory.put({ ...it, currentStock: next, updatedAt: nowIso() });
    await db.stockMovements.add(stamp(ctx, {
      itemId,
      itemName: it.name,
      type: op,
      qty: op === "adjust" ? next - it.currentStock : OUT.includes(op) ? -qty : qty,
      unitCost: it.purchasePrice || 0,
      reason: reason || "",
      by: ctx.user?.name,
    }));
    return { stock: next };
  });

  await queueOperation(ctx.businessId, "inventory", "stockOp", itemId, {
    itemId,
    op,
    qty,
    reason,
  });

  return result;
}
// Receiving a purchase increases stock ONCE. Payment at purchase time is a stock purchase (not an operating expense).
export async function createPurchase(ctx, { supplierId, invoiceNo, date, lines, paid = 0, method = "cash", notes }) {
  const db = getDb(), bid = ctx.businessId;
  need(ctx, "purchases.create");
  if (!supplierId || !lines?.length) throw err("Select a supplier and add at least one item.", "VALIDATION_ERROR");
  const total = Math.round(lines.reduce((s, l) => s + l.qty * l.unitPrice, 0));
  paid = Math.round(paid);
  if (paid < 0 || paid > total) throw err("Paid amount cannot exceed the purchase total.", "VALIDATION_ERROR");

  const p = await db.transaction("rw", [db.purchases, db.inventory, db.stockMovements, db.expenses, db.financeCategories, db.suppliers, db.meta], async () => {
    const sup = await db.suppliers.get(supplierId); if (!sup) throw err("Supplier not found.");
    const p = stamp(ctx, {
      number: await nextNo(db, bid, "purchases", "PUR-", 1001),
      supplierId,
      invoiceNo: invoiceNo || "",
      date: date || nowIso(),
      lines,
      total,
      paid,
      method,
      notes: notes || "",
      payments: [],
    });
    for (const l of lines) {
      const it = await db.inventory.get(l.itemId); if (!it) throw err(`Inventory item missing: ${l.name}`);
      await db.inventory.put({ ...it, currentStock: it.currentStock + l.qty, purchasePrice: l.unitPrice, supplierId, updatedAt: nowIso() });
      await db.stockMovements.add(stamp(ctx, {
        itemId: it.id,
        itemName: it.name,
        type: "purchase",
        qty: l.qty,
        unitCost: l.unitPrice,
        reason: `Purchase ${p.number}`,
        by: ctx.user?.name,
      }));
    }
    if (paid > 0) {
      const cat = (await db.financeCategories.where("businessId").equals(bid).toArray()).find((c) => c.classification === "stock_purchase");
      const e = stamp(ctx, {
        number: await nextNo(db, bid, "expenses", "EXP-", 1001),
        categoryId: cat?.id,
        categoryName: cat?.name || "Stock Purchase",
        classification: "stock_purchase",
        date: p.date,
        amount: paid,
        method,
        description: `Purchase ${p.number} — ${sup.name}`,
        supplierId,
        supplierName: sup.name,
        paidBy: ctx.user?.name,
      });
      await db.expenses.add(e);
      p.payments.push({ expenseId: e.id, amount: paid, at: p.date });
    }
    await db.purchases.add(p);
    return p;
  });

  await queueOperation(bid, "purchases", "createPurchase", p.id, {
    supplierId,
    invoiceNo,
    date,
    lines,
    paid,
    method,
    notes,
  });

  return p;
}
// Paying an old supplier bill never creates another purchase; it only settles existing dues.
export async function paySupplier(ctx, { supplierId, amount, method, date, notes }) {
  const db = getDb(), bid = ctx.businessId;
  need(ctx, "suppliers.update");
  amount = Math.round(amount);

  const e = await db.transaction("rw", [db.purchases, db.expenses, db.financeCategories, db.suppliers, db.meta], async () => {
    const sup = await db.suppliers.get(supplierId); if (!sup) throw err("Supplier not found.");
    const dues = (await db.purchases.where("businessId").equals(bid).toArray())
      .filter((p) => p.supplierId === supplierId && p.total > p.paid)
      .sort((a, b) => a.date.localeCompare(b.date));
    const due = dues.reduce((s, p) => s + p.total - p.paid, 0);
    if (!(amount > 0) || amount > due) throw err(`Payment must be between 1 and the supplier's unpaid purchases (${due}).`, "VALIDATION_ERROR");
    const cat = (await db.financeCategories.where("businessId").equals(bid).toArray()).find((c) => c.classification === "supplier_settlement");
    const e = stamp(ctx, {
      number: await nextNo(db, bid, "expenses", "EXP-", 1001),
      categoryId: cat?.id,
      categoryName: cat?.name || "Supplier Payment",
      classification: "supplier_settlement",
      date: date || nowIso(),
      amount,
      method,
      description: `Supplier payment — ${sup.name}`,
      supplierId,
      supplierName: sup.name,
      paidBy: ctx.user?.name,
      notes: notes || "",
    });
    await db.expenses.add(e);
    let left = amount;
    for (const p of dues) {
      if (left <= 0) break;
      const x = Math.min(left, p.total - p.paid);
      await db.purchases.put({
        ...p,
        paid: p.paid + x,
        payments: [...(p.payments || []), { expenseId: e.id, amount: x, at: e.date }],
      });
      left -= x;
    }
    return e;
  });

  await queueOperation(bid, "suppliers", "paySupplier", supplierId, {
    supplierId,
    amount,
    method,
    date,
    notes,
  });

  return e;
}
