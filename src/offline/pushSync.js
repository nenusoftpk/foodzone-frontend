// src/offline/pushSync.js
import { getDb } from "./db";
import { ENV } from "@/config/env";
import { nowIso } from "./idManager";

const API = () => (ENV.apiUrl || "").replace(/\/$/, "");

async function api(path, { method = "GET", body, token } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API()}${path}`, {
    method,
    credentials: "include",
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || res.statusText || "Request failed");
    err.status = res.status;
    err.code = data.code || "ERROR";
    err.errors = data.errors || [];
    throw err;
  }
  return data;
}

/** Match requestAdapter ENTITY_PATH (+ diningTables alias) */
const ENTITY_PATH = {
  employees: "/api/employees",
  customers: "/api/customers",
  floors: "/api/floors",
  tables: "/api/tables",
  diningTables: "/api/tables",
  categories: "/api/categories",
  menuItems: "/api/menu-items",
  shifts: "/api/shifts",
  attendance: "/api/attendance",
  orders: "/api/orders",
  inventory: "/api/inventory",
  suppliers: "/api/suppliers",
  purchases: "/api/purchases",
  heldCarts: "/api/held-orders",
  financeCategories: "/api/finance/categories",
  expenses: "/api/finance/expenses",
  income: "/api/finance/income",
  cashCollections: "/api/cash/collections",
  cashMovements: "/api/cash/movements",
  reservations: "/api/reservations",
  notifications: "/api/notifications",
  kitchenTickets: "/api/kitchen/tickets",
  payments: "/api/payments",
  salaries: "/api/salaries",
  advances: "/api/advances",
  settings: "/api/settings",
  stockMovements: "/api/stock-movements",
};

/** Local / UI-only fields never sent to the API */
function stripLocal(rec) {
  if (!rec || typeof rec !== "object") return rec;
  const {
    _pending,
    _localOnly,
    _syncStatus,
    version,
    tableCount,
    available,
    occupied,
    reserved,
    seats,
    floorName,
    waiterName,
    // orderNo,
    orderAmount,
    currentOrderId,
    orderStartedAt,
    itemCount,
    stockStatus,
    expiring,
    supplierName,
    shiftName,
    remaining,
    totalOrders,
    totalPurchases,
    totalPaid,
    balance,
    ...rest
  } = rec;
  return rest;
}

/**
 * Map frontend field names → backend field names.
 * Must stay aligned with requestAdapter map*Out helpers.
 */
function mapEntityOut(entity, data) {
  if (!data || typeof data !== "object") return data;
  const d = stripLocal({ ...data });

  // Never send client id as Mongo _id on create (server assigns _id)
  // Keep id out of body; path uses recordId for update/remove.
  delete d.id;
  delete d._id;
  delete d.businessId;
  delete d.business;
  delete d.createdAt;
  delete d.updatedAt;
  delete d.createdBy;

  switch (entity) {
    case "tables":
    case "diningTables": {
      if (d.floorId !== undefined) {
        d.floor = d.floorId || null;
        delete d.floorId;
      }
      if (d.waiterId !== undefined) {
        d.waiter = d.waiterId || null;
        delete d.waiterId;
      }
      if (d.seats !== undefined && d.seats !== "") d.seats = Number(d.seats);
      break;
    }
    case "floors": {
      if (d.active !== undefined) d.active = !!d.active;
      if (d.order !== undefined && d.order !== "") d.order = Number(d.order);
      break;
    }
    case "employees": {
      if (d.code !== undefined) {
        d.employeeCode = d.code;
        delete d.code;
      }
      if (d.photo !== undefined) {
        d.avatar = d.photo;
        delete d.photo;
      }
      if (d.shiftId !== undefined) {
        d.shift = d.shiftId || null;
        delete d.shiftId;
      }
      if (d.station !== undefined) {
        d.kitchenStation = d.station || "";
        delete d.station;
      }
      if (d.assignedFloorIds !== undefined) {
        d.assignedFloors = d.assignedFloorIds;
        delete d.assignedFloorIds;
      }
      if (d.assignedTableIds !== undefined) {
        d.assignedTables = d.assignedTableIds;
        delete d.assignedTableIds;
      }
      if (d.password === "" || d.password == null) delete d.password;
      if (d.email) d.email = String(d.email).trim().toLowerCase();
      break;
    }
    case "categories": {
      if (d.parentId !== undefined) {
        d.parent = d.parentId || null;
        delete d.parentId;
      }
      if (d.active !== undefined) d.active = !!d.active;
      if (d.order !== undefined && d.order !== "") d.order = Number(d.order);
      break;
    }
    case "inventory": {
      if (d.supplierId !== undefined) {
        d.supplier = d.supplierId || null;
        delete d.supplierId;
      }
      ["openingStock", "currentStock", "minStock", "purchasePrice"].forEach((k) => {
        if (d[k] !== undefined && d[k] !== "") d[k] = Number(d[k]);
      });
      break;
    }
    case "attendance": {
      if (d.employeeId !== undefined) {
        d.employee = d.employeeId || null;
        delete d.employeeId;
      }
      if (d.date && typeof d.date === "string" && d.date.includes("T")) {
        d.date = d.date.slice(0, 10);
      }
      break;
    }
    case "reservations": {
      if (d.tableId !== undefined) {
        d.table = d.tableId || null;
        // keep tableId if backend accepts both; prefer ObjectId ref name
      }
      if (d.floorId !== undefined) {
        d.floor = d.floorId || null;
      }
      break;
    }
    case "customers":
    case "suppliers":
    case "shifts":
    case "menuItems":
    default:
      break;
  }

  return d;
}

/**
 * After a successful create, rewrite local Dexie id → server _id
 * and cascade to dependent records + pending outbox payloads.
 */
async function reconcileCreate(entry, serverRes) {
  const serverRow = serverRes?.data ?? serverRes;
  const serverId = String(serverRow?._id || serverRow?.id || "");
  if (!serverId || !entry.recordId || serverId === entry.recordId) return;

  const db = getDb();
  const oldId = String(entry.recordId);

  // ── 1. Rewrite the primary record ──────────────────────────────
  const storeName =
    entry.entity === "tables" || entry.entity === "diningTables"
      ? "diningTables"
      : entry.entity === "orders" || entry.op === "saveOrder"
        ? "orders"
        : entry.entity;

  try {
    const table = db.table(storeName);
    const local = await table.get(oldId);
    if (local) {
      const next = {
        ...local,
        id: serverId,
        _id: serverId,
        // keep the server-assigned orderNo / kotNo if present
        ...(serverRow.orderNo ? { orderNo: serverRow.orderNo } : {}),
        ...(serverRow.kotNo ? { kotNo: serverRow.kotNo } : {}),
        updatedAt: nowIso(),
      };
      await table.delete(oldId);
      await table.put(next);
    }
  } catch (e) {
    console.warn("[pushSync] reconcileCreate primary failed", entry.entity, e.message);
  }

  // ── 2. Cascade only for orders ─────────────────────────────────
  if (entry.entity !== "orders" && entry.op !== "saveOrder") return;

  try {
    // 2a. kitchenTickets that pointed at the old orderId
    const tickets = await db.kitchenTickets
      .where("orderId")
      .equals(oldId)
      .toArray();

    // Keep a copy of the local ticket ids before we delete them
    const localTicketIds = new Set(tickets.map((t) => String(t.id)));

    // First rewrite orderId (so any code that still looks at them is correct)
    for (const t of tickets) {
      await db.kitchenTickets.put({
        ...t,
        orderId: serverId,
        updatedAt: nowIso(),
      });
    }

    // Then drop the local-only tickets – server created its own during saveOrder.
    // The next pull will bring the real server tickets.
    for (const t of tickets) {
      await db.kitchenTickets.delete(t.id);
    }

    // 2b. payments that pointed at the old orderId
    const pays = await db.payments
      .where("orderId")
      .equals(oldId)
      .toArray();

    for (const p of pays) {
      await db.payments.put({
        ...p,
        orderId: serverId,
        updatedAt: nowIso(),
      });
    }

    // 2c. Load pending / failed outbox once
    const pending = await db.outbox
      .where("businessId")
      .equals(String(entry.businessId))
      .filter((r) => r.status === "pending" || r.status === "failed")
      .toArray();

    // Mark updateKot entries that targeted the deleted local tickets as failed
    for (const r of pending) {
      if (
        r.op === "updateKot" &&
        (localTicketIds.has(String(r.recordId)) ||
          localTicketIds.has(String(r.payload?.ticketId)))
      ) {
        await db.outbox.put({
          ...r,
          status: "failed",
          lastError: "Local ticket replaced by server ticket after order push",
          updatedAt: nowIso(),
        });
      }
    }

    // Rewrite any still-pending outbox payloads that reference the old order id
    for (const r of pending) {
      // skip the ones we just marked failed
      if (
        r.op === "updateKot" &&
        (localTicketIds.has(String(r.recordId)) ||
          localTicketIds.has(String(r.payload?.ticketId)))
      ) {
        continue;
      }

      let changed = false;
      const payload = r.payload ? { ...r.payload } : {};

      if (payload.orderId && String(payload.orderId) === oldId) {
        payload.orderId = serverId;
        changed = true;
      }
      if (payload.id && String(payload.id) === oldId) {
        payload.id = serverId;
        changed = true;
      }
      // cart used by saveOrder (already pushed, but harmless)
      if (payload.cart?.orderId && String(payload.cart.orderId) === oldId) {
        payload.cart = { ...payload.cart, orderId: serverId };
        changed = true;
      }

      if (changed) {
        await db.outbox.put({
          ...r,
          recordId: String(r.recordId) === oldId ? serverId : r.recordId,
          payload,
          updatedAt: nowIso(),
        });
      }
    }
  } catch (e) {
    console.warn("[pushSync] reconcileCreate cascade failed", e.message);
  }
}

/**
 * Special ops — paths & bodies MUST match requestAdapter REMOTE_OPS.
 */
const SPECIAL = {
  // ── Orders ─────────────────────────────────────
  saveOrder: (p, token) => {
    const cart = p.cart || p;
    const sendKot = p.sendKot === true;
    const isObjectId = (v) => /^[0-9a-f]{24}$/i.test(String(v || ""));

    const items = (cart.items || []).map((l) => {
      const raw = l.lineId || l._id;
      const row = {
        menuItem: l.itemId || l.menuItem || l._id,
        variant: l.variant || null,
        qty: Number(l.qty) || 1,
        addons: (l.addons || []).map((a) =>
          typeof a === "string" ? { name: a } : { name: a.name }
        ),
        note: l.note || "",
      };
      if (isObjectId(raw)) row.lineId = raw;
      return row;
    });

    const customer = cart.customer || {};
    const body = {
      orderNo: cart.orderNo || undefined,
      type: cart.type || "dine_in",
      table: cart.tableId || cart.table || undefined,
      guests: cart.guests != null ? Number(cart.guests) : undefined,
      customer: {
        _id: customer.id || customer._id || undefined,
        name: customer.name || "",
        phone: customer.phone || "",
        address: customer.address || "",
        area: customer.area || "",
        landmark: customer.landmark || "",
      },
      waiter: cart.waiterId || cart.waiter || undefined,
      rider: cart.riderId || cart.rider || undefined,
      items,
      discountType: cart.discountType || "amount",
      discountValue: Number(cart.discountValue) || 0,
      deliveryCharge:
        cart.type === "delivery"
          ? Number(cart.deliveryCharge) || 0
          : undefined,
      pickupTime: cart.pickupTime || undefined,
      notes: cart.notes || undefined,
      sendKot,
      reservation: cart.reservationId || cart.reservation || undefined,
    };

    if (!body.table) delete body.table;
    if (!body.waiter) delete body.waiter;
    if (!body.rider) delete body.rider;
    if (body.deliveryCharge === undefined) delete body.deliveryCharge;
    if (!body.pickupTime) delete body.pickupTime;
    if (!body.notes) delete body.notes;
    if (!body.reservation) delete body.reservation;
    if (!body.customer._id) delete body.customer._id;

    const existingId = cart.orderId || cart.id || cart._id || p.id || p._id;
    if (existingId) {
      return api(`/api/orders/${existingId}`, {
        method: "PATCH",
        body,
        token,
      });
    }
    return api("/api/orders", { method: "POST", body, token });
  },

  addPayment: (p, token) => {
    const orderId = p.orderId || p.id;
    return api(`/api/orders/${orderId}/payments`, {
      method: "POST",
      body: {
        payments: (p.payments || []).map((x) => ({
          method: x.method,
          amount: Number(x.amount) || 0,
          reference: x.reference || "",
        })),
        byRider: !!p.byRider,
      },
      token,
    });
  },

  completeOrder: (p, token) => {
    const orderId = p.orderId || p.id;
    return api(`/api/orders/${orderId}/complete`, {
      method: "POST",
      body: {},
      token,
    });
  },

  cancelOrder: (p, token) => {
    const orderId = p.orderId || p.id;
    return api(`/api/orders/${orderId}/cancel`, {
      method: "POST",
      body: { reason: p.reason || "" },
      token,
    });
  },

  refundOrder: (p, token) => {
    const { orderId, id, ...rest } = p || {};
    const oid = orderId || id;
    return api(`/api/orders/${oid}/refund`, {
      method: "POST",
      body: rest,
      token,
    });
  },

  reprintKot: (p, token) => {
    const orderId =
      typeof p === "string" ? p : p?.orderId || p?.id;
    return api(`/api/orders/${orderId}/reprint-kot`, {
      method: "POST",
      body: {},
      token,
    });
  },

  // ── Tables ─────────────────────────────────────
  tableAction: (p, token) => {
    const tableId = p.tableId || p.id;
    const action = p.action;
    if (!tableId || !action) {
      return Promise.reject(
        Object.assign(new Error("tableId and action required"), { status: 400 })
      );
    }

    switch (action) {
      case "set_status":
        return api(`/api/tables/${tableId}/status`, {
          method: "PATCH",
          body: { status: p.status },
          token,
        });
      case "assign":
        return api(`/api/tables/${tableId}/assign-waiter`, {
          method: "PATCH",
          body: { waiter: p.waiterId || null },
          token,
        });
      case "move":
        return api(`/api/tables/${tableId}/move-order`, {
          method: "POST",
          body: { toTable: p.toTableId },
          token,
        });
      case "merge":
        return api(`/api/tables/${tableId}/merge`, {
          method: "POST",
          body: { withTable: p.withTableId },
          token,
        });
      default:
        return Promise.reject(
          Object.assign(new Error(`Unknown table action: ${action}`), {
            status: 400,
          })
        );
    }
  },

  // ── Kitchen ────────────────────────────────────
  updateKot: (p, token) => {
    const ticketId = p.ticketId || p.id;
    return api(`/api/kitchen/tickets/${ticketId}`, {
      method: "PATCH",
      body: {
        status: p.status,
        indexes: p.indexes === "all" ? "all" : p.indexes,
      },
      token,
    });
  },

  // ── Delivery ───────────────────────────────────
  updateDelivery: (p, token) => {
    const orderId = p.orderId || p.id;
    const body = {};
    if (p.riderId !== undefined) body.riderId = p.riderId || null;
    if (p.status !== undefined) body.status = p.status;
    if (p.reason !== undefined) body.reason = p.reason;
    if (p.deliveryCharge !== undefined) body.deliveryCharge = p.deliveryCharge;
    return api(`/api/delivery/${orderId}`, {
      method: "PATCH",
      body,
      token,
    });
  },

  riderHandover: (p, token) => {
    const orderId = p.orderId || p.id;
    return api(`/api/delivery/${orderId}/handover`, {
      method: "POST",
      body: { amount: Math.round(Number(p.amount) || 0) },
      token,
    });
  },

  // ── Cash / stock / finance (same as adapter) ───
  cashMovement: (p, token) =>
    api("/api/cash/movements", {
      method: "POST",
      body: {
        type: p.type === "remove" ? "remove" : "add",
        amount: Number(p.amount || p.mvAmount) || 0,
        note: p.note || p.mvNote || "",
      },
      token,
    }),

  stockOp: (p, token) => {
    const itemId = p.itemId || p.id;
    return api(`/api/inventory/${itemId}/stock`, {
      method: "POST",
      body: {
        op: p.op,
        qty: Number(p.qty),
        reason: p.reason || "",
      },
      token,
    });
  },

  createPurchase: (p, token) => {
    const body = {
      supplier: p.supplierId || p.supplier || null,
      invoiceNo: p.invoiceNo || "",
      date: p.date,
      lines: (p.lines || []).map((l) => ({
        item: l.itemId || l.item,
        name: l.name || "",
        qty: Number(l.qty) || 0,
        unitPrice: Number(l.unitPrice) || 0,
      })),
      paid: Number(p.paid) || 0,
      method: p.method || "cash",
      notes: p.notes || "",
    };
    return api("/api/purchases", { method: "POST", body, token });
  },

  paySupplier: (p, token) => {
    const sid = p.supplierId || p.id;
    return api(`/api/suppliers/${sid}/pay`, {
      method: "POST",
      body: p,
      token,
    });
  },

  createExpense: (p, token) =>
    api("/api/finance/expenses", {
      method: "POST",
      body: mapEntityOut("expenses", p),
      token,
    }),

  createIncome: (p, token) =>
    api("/api/finance/income", {
      method: "POST",
      body: mapEntityOut("income", p),
      token,
    }),

  createCollection: (p, token) =>
    api("/api/cash/collections", {
      method: "POST",
      body: {
        shift: p.shift || "",
        countedCash: Number(p.countedCash),
        amountToCollect: Number(p.amountToCollect ?? p.collected ?? 0),
        collectedBy: p.collectedBy || "",
        handedOverBy: p.handedOverBy || "",
        differenceReason: p.differenceReason || "",
        notes: p.notes || "",
        confirm: !!p.confirm,
      },
      token,
    }),

  reverseCollection: (p, token) =>
    api(`/api/cash/collections/${p.id}/reverse`, {
      method: "POST",
      body: { reason: p.reason || "" },
      token,
    }),

  generateSalary: (p, token) =>
    api("/api/salaries/generate", {
      method: "POST",
      body: {
        employee: p.employeeId || p.employee || null,
        month: p.month,
        bonus: Number(p.bonus) || 0,
        deductions: Number(p.deductions) || 0,
        advanceAdj: Number(p.advanceAdj) || 0,
      },
      token,
    }),

  paySalary: (p, token) => {
    const body = {
      employee: p.employeeId || p.employee || undefined,
      month: p.month || undefined,
      amount: Number(p.amount) || 0,
      method: p.method || "cash",
    };
    const salaryId = p.id || p.salaryId;
    const path = salaryId
      ? `/api/salaries/${salaryId}/pay`
      : "/api/salaries/pay";
    return api(path, { method: "POST", body, token });
  },

  giveAdvance: (p, token) =>
    api("/api/advances", {
      method: "POST",
      body: {
        employee: p.employeeId || p.employee || null,
        amount: Number(p.amount) || 0,
        method: p.method || "cash",
        notes: p.notes || "",
      },
      token,
    }),

  saveSettings: (p, token) =>
    api("/api/settings", { method: "PUT", body: p, token }),

  markNotifications: (p, token) => {
    if (p.all === true) {
      return api("/api/notifications/mark-all", {
        method: "POST",
        body: {},
        token,
      });
    }
    if (p.remove) {
      return api(`/api/notifications/${p.id}`, {
        method: "DELETE",
        token,
      });
    }
    return api(`/api/notifications/${p.id}/read`, {
      method: "PATCH",
      body: { read: true },
      token,
    });
  },

  receiveCustomerPayment: (p, token) => {
    const customerId = p.customerId || p.id;
    return api(`/api/customers/${customerId}/payments`, {
      method: "POST",
      body: p,
      token,
    });
  },
};

async function pushOne(entry, token) {
  if (SPECIAL[entry.op]) {
    return SPECIAL[entry.op](stripLocal(entry.payload), token);
  }

  const pathBase = ENTITY_PATH[entry.entity];
  if (!pathBase) {
    throw Object.assign(new Error(`No path for entity: ${entry.entity}`), {
      status: 400,
    });
  }

  const id = entry.recordId;
  const body = mapEntityOut(entry.entity, entry.payload);

  if (entry.op === "create") {
    return api(pathBase, { method: "POST", body, token });
  }
  if (entry.op === "update") {
    return api(`${pathBase}/${id}`, { method: "PATCH", body, token });
  }
  if (entry.op === "remove") {
    return api(`${pathBase}/${id}`, { method: "DELETE", token });
  }

  throw Object.assign(new Error(`Unknown outbox op: ${entry.op}`), {
    status: 400,
  });
}

/**
 * Push pending outbox items (oldest first).
 * Network / 5xx → stop so the same item retries next sync.
 * Permanent 4xx → mark failed and continue.
 */
export async function pushPending(ctx) {
  let token = ctx?.user?.token;
  const businessId = String(ctx?.user?.businessId || ctx?.businessId || "");

  // Fallback: remote session stored after online login
  if (!token && typeof window !== "undefined") {
    try {
      const raw = localStorage.getItem("pos_session");
      const s = raw ? JSON.parse(raw) : null;
      token = s?.token || s?.user?.token || null;
    } catch {
      /* ignore */
    }
  }

  if (!token || !businessId) {
    return {
      pushed: 0,
      remaining: 0,
      reason: "No auth token or businessId",
      errors: [],
    };
  }

  const db = getDb();
  const pending = await db.outbox
    .where("businessId")
    .equals(businessId)
    .filter((r) => r.status === "pending" || r.status === "failed")
    .sortBy("createdAt");

  let pushed = 0;
  const errors = [];

  for (const entry of pending) {
    try {
      const serverRes = await pushOne(entry, token);

      if (entry.op === "create" || entry.op === "saveOrder") {
        await reconcileCreate(entry, serverRes);
      }

      await db.outbox.put({
        ...entry,
        status: "synced",
        attempts: (entry.attempts || 0) + 1,
        lastError: null,
        conflict: false,
        updatedAt: nowIso(),
      });
      pushed++;
    } catch (err) {
      const status = err.status || 0;
      const isConflict = status === 409;
      const isClientError =
        status >= 400 && status < 500 && status !== 408 && status !== 429;

      await db.outbox.put({
        ...entry,
        status: isConflict ? "conflict" : isClientError ? "failed" : "pending",
        attempts: (entry.attempts || 0) + 1,
        lastError: err.message,
        conflict: isConflict,
        updatedAt: nowIso(),
      });

      errors.push({
        id: entry.id,
        op: entry.op,
        entity: entry.entity,
        message: err.message,
        status,
      });

      // Network / 5xx → stop; preserve order for next sync
      if (!isClientError && !isConflict) break;
    }
  }

  // Prune synced rows older than 7 days
  const cutoff = Date.now() - 7 * 86400000;
  const old = await db.outbox
    .where("businessId")
    .equals(businessId)
    .filter(
      (r) =>
        r.status === "synced" &&
        new Date(r.updatedAt || r.createdAt).getTime() < cutoff
    )
    .toArray();
  if (old.length) {
    await db.outbox.bulkDelete(old.map((r) => r.id));
  }

  const stillPending = await db.outbox
    .where("businessId")
    .equals(businessId)
    .filter((r) => r.status === "pending" || r.status === "failed")
    .count();

  return {
    pushed,
    remaining: stillPending,
    errors,
  };
}