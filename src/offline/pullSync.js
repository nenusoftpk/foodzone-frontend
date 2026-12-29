// src/offline/pullSync.js
import { getDb } from "./db";
import { ENV } from "@/config/env";

/**
 * Helper: call backend API
 */
async function apiGet(path, token) {
  const base = (ENV.apiUrl || "").replace(/\/$/, "");
  const res = await fetch(`${base}${path}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    credentials: "include",
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `Failed to fetch ${path}`);
  }

  const json = await res.json();
  // Support { data: [...] }, { data: { data: [...] } }, or direct array
  if (Array.isArray(json)) return json;
  if (Array.isArray(json?.data)) return json.data;
  if (Array.isArray(json?.data?.data)) return json.data.data;
  return json.data ?? json;
}

/**
 * Normalize backend document → IndexedDB shape used by the UI / engine.
 * Backend: _id, business, floor, waiter, …
 * Frontend: id, businessId, floorId, waiterId, …
 */
function normalize(row, businessId, store) {
  if (!row) return null;

  const id = String(row._id || row.id);
  const bid = String(
    row.business?._id || row.business || row.businessId || businessId || ""
  );

  const base = {
    ...row,
    id,
    _id: id,
    businessId: bid,
  };

  // Entity-specific field mapping (align with requestAdapter map*In)
  if (store === "diningTables" || store === "tables") {
    base.floorId = String(
      row.floor?._id || row.floor || row.floorId || ""
    ) || null;
    base.floorName = row.floor?.name || row.floorName || "";
    base.waiterId = String(
      row.waiter?._id || row.waiter || row.waiterId || ""
    ) || null;
    base.waiterName = row.waiter?.name || row.waiterName || "";
    base.seats = row.seats ?? 0;
    base.status = row.status || "available";
    base.currentOrderId =
      String(row.currentOrder?._id || row.currentOrder || row.currentOrderId || "") ||
      null;
  }

  if (store === "kitchenTickets") {
    base.orderId =
      String(row.order?._id || row.order || row.orderId || "") || null;
    // keep denormalized fields the UI already uses
    base.orderNo = row.orderNo || row.order?.orderNo || base.orderNo || "";
    base.tableName = row.tableName || row.table?.name || base.tableName || "";
    base.orderType = row.orderType || row.order?.type || base.orderType || "";
  }

  if (store === "floors") {
    base.order = row.order ?? 1;
    base.active = row.active !== false;
    base.tableCount = row.tableCount ?? row.tablesCount ?? 0;
    base.available = row.available ?? 0;
    base.occupied = row.occupied ?? 0;
    base.reserved = row.reserved ?? 0;
    base.seats = row.seats ?? 0;
  }

  if (store === "employees") {
    base.code = row.employeeCode || row.code || "";
    base.photo = row.avatar || row.photo || null;
    base.shiftId = String(row.shift?._id || row.shift || row.shiftId || "") || null;
    base.shiftName = row.shift?.name || row.shiftName || "";
    base.station = row.kitchenStation || row.station || "";
    base.assignedFloorIds = (row.assignedFloors || row.assignedFloorIds || []).map(
      (x) => String(x._id || x)
    );
    base.assignedTableIds = (row.assignedTables || row.assignedTableIds || []).map(
      (x) => String(x._id || x)
    );
  }

  if (store === "categories") {
    base.parentId =
      String(row.parent?._id || row.parent || row.parentId || "") || null;
    base.order = row.order ?? 1;
    base.active = row.active !== false;
    base.itemCount = row.itemCount ?? row.itemsCount ?? 0;
  }

  if (store === "inventory") {
    base.supplierId =
      String(row.supplier?._id || row.supplier || row.supplierId || "") || null;
    base.supplierName = row.supplier?.name || row.supplierName || "";
    base.stockStatus =
      row.stockStatus ??
      (row.currentStock <= 0
        ? "out"
        : row.currentStock <= (row.minStock ?? 0)
          ? "low"
          : "in_stock");
    base.expiring =
      row.expiring ??
      (!!row.expiry &&
        new Date(row.expiry).getTime() < Date.now() + 14 * 86400000);
  }

  if (store === "customers") {
    base.totalOrders = row.totalOrders ?? 0;
    base.totalPurchases = row.totalPurchases ?? 0;
    base.totalPaid = row.totalPaid ?? 0;
    base.balance = row.balance ?? 0;
  }

  if (store === "orders") {
    base.customerId =
      String(row.customer?._id || row.customer || row.customerId || "") || null;
    base.customerName = row.customerName || row.customer?.name || "";
    base.customerPhone = row.customerPhone || row.customer?.phone || "";
    base.floorId =
      String(row.floor?._id || row.floor || row.floorId || "") || null;
    base.floorName = row.floorName || row.floor?.name || "";
    base.tableId =
      String(row.table?._id || row.table || row.tableId || "") || null;
    base.tableName = row.tableName || row.table?.name || "";
    base.waiterId =
      String(row.waiter?._id || row.waiter || row.waiterId || "") || null;
    base.waiterName = row.waiterName || row.waiter?.name || "";
    base.riderId =
      String(row.rider?._id || row.rider || row.riderId || "") || null;
    base.riderName = row.riderName || row.rider?.name || "";
    const total = row.total ?? 0;
    const paid = row.paid ?? 0;
    base.remaining = row.remaining ?? Math.max(0, total - paid);
    base.items = Array.isArray(row.items)
      ? row.items.map((it) => {
        const lineId = String(it._id || it.lineId || it.id || "");
        return {
          ...it,
          lineId,
          _id: lineId,
          itemId: String(
            it.menuItem?._id || it.menuItem || it.itemId || ""
          ),
        };
      })
      : [];
  }

  if (store === "reservations") {
    base.tableId =
      String(row.table?._id || row.table || row.tableId || "") || null;
    base.tableName = row.table?.name || row.tableName || "";
    base.floorId =
      String(row.floor?._id || row.floor || row.floorId || "") || null;
  }

  return base;
}

/**
 * Keep local sequence counters at least as high as the highest
 * number already present on the server (so offline nextNo() does not collide).
 */
async function bumpCounter(db, businessId, name, prefix, rows, field = "orderNo") {
  if (!rows?.length) return;

  let max = 0;
  const re = new RegExp(`^${prefix}(\\d+)$`, "i");

  for (const r of rows) {
    const raw = r[field];
    if (!raw) continue;
    const m = String(raw).match(re);
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }

  if (max <= 0) return;

  const key = `counter:${businessId}:${name}`;
  const row = await db.meta.get(key);
  const current = row?.value || 0;

  if (max > current) {
    await db.meta.put({ key, value: max });
  }
}

/**
 * Outbox entity name aliases → Dexie store name
 */
function outboxEntityMatchesStore(outboxEntity, storeName) {
  if (!outboxEntity) return false;
  if (outboxEntity === storeName) return true;
  if (storeName === "diningTables" && (outboxEntity === "tables" || outboxEntity === "diningTables")) {
    return true;
  }
  if (storeName === "tables" && outboxEntity === "diningTables") return true;
  return false;
}

/**
 * Replace store data from server, but KEEP local rows that still have
 * a pending / failed outbox CREATE (so offline creates are not wiped).
 */
async function replaceStore(db, storeName, rows, businessId) {
  const tableName = storeName === "tables" ? "diningTables" : storeName;
  const table = db.table(tableName);
  const bid = String(businessId);

  // Protect local-only creates that have not been pushed yet
  const pendingCreates = await db.outbox
    .where("businessId")
    .equals(bid)
    .filter(
      (r) =>
        (r.status === "pending" || r.status === "failed") &&
        r.op === "create" &&
        outboxEntityMatchesStore(r.entity, tableName)
    )
    .toArray();

  const protectIds = new Set(
    pendingCreates.map((r) => String(r.recordId)).filter(Boolean)
  );

  const existing = await table.where("businessId").equals(bid).toArray();
  const toDelete = existing
    .filter((r) => !protectIds.has(String(r.id)))
    .map((r) => r.id);

  if (toDelete.length) {
    await table.bulkDelete(toDelete);
  }

  if (!rows?.length) {
    return 0;
  }

  const normalized = rows
    .map((r) => normalize(r, businessId, tableName))
    .filter(Boolean);

  // Do not overwrite a still-protected local create with a missing server row
  // (server won't have it until push succeeds)
  const toPut = normalized.filter((r) => !protectIds.has(String(r.id)));

  if (toPut.length) {
    await table.bulkPut(toPut);
  }

  return toPut.length;
}

/**
 * Main Pull — download from Mongo and upsert into IndexedDB.
 * Call AFTER pushPending so server already has offline creates when possible.
 */
export async function pullAll(ctx) {
  let token = ctx?.user?.token;
  const businessId = String(ctx?.user?.businessId || ctx?.businessId || "");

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
    throw new Error("No auth token or businessId – cannot pull");
  }

  const db = getDb();
  let total = 0;

  // ─────────────────────────────────────────────
  // 1. Settings
  // ─────────────────────────────────────────────
  try {
    const settings = await apiGet("/api/settings", token);
    if (settings && typeof settings === "object" && !Array.isArray(settings)) {
      const normalized = normalize(settings, businessId, "settings");
      await db.settings.put({
        ...normalized,
        id: normalized.id || `settings-${businessId}`,
        businessId,
      });
      total += 1;
    }
  } catch (e) {
    console.warn("Pull settings failed:", e.message);
  }

  // ─────────────────────────────────────────────
  // 2. Core entities
  // ─────────────────────────────────────────────
  const entities = [
    { path: "/api/floors", store: "floors" },
    { path: "/api/tables", store: "diningTables" },
    { path: "/api/categories", store: "categories" },
    { path: "/api/menu-items", store: "menuItems" },
    { path: "/api/employees", store: "employees" },
    { path: "/api/customers", store: "customers" },
    { path: "/api/shifts", store: "shifts" },
    { path: "/api/inventory", store: "inventory" },
    { path: "/api/suppliers", store: "suppliers" },
    { path: "/api/finance/categories", store: "financeCategories" },
    { path: "/api/reservations", store: "reservations" },
  ];

  for (const { path, store } of entities) {
    try {
      const rows = await apiGet(path, token);
      const list = Array.isArray(rows) ? rows : [];
      const count = await replaceStore(db, store, list, businessId);
      total += count;
    } catch (e) {
      console.warn(`Pull ${store} failed:`, e.message);
    }
  }

  // ─────────────────────────────────────────────
  // 3. Recent / active orders
  // ─────────────────────────────────────────────
  try {
    const orders = await apiGet("/api/orders?limit=300&sort=-createdAt", token);
    const list = Array.isArray(orders) ? orders : [];
    const count = await replaceStore(db, "orders", list, businessId);
    total += count;
  } catch (e) {
    console.warn("Pull orders failed:", e.message);
  }

  // ─────────────────────────────────────────────
  // 4. Kitchen tickets
  // ─────────────────────────────────────────────
  try {
    const tickets = await apiGet("/api/kitchen/tickets", token);
    const list = Array.isArray(tickets) ? tickets : [];
    const count = await replaceStore(db, "kitchenTickets", list, businessId);
    total += count;
  } catch (e) {
    console.warn("Pull kitchenTickets failed:", e.message);
  }

  // ─────────────────────────────────────────────
  // 3. Recent / active orders
  // ─────────────────────────────────────────────
  try {
    const orders = await apiGet("/api/orders?limit=300&sort=-createdAt", token);
    const list = Array.isArray(orders) ? orders : [];
    const count = await replaceStore(db, "orders", list, businessId);
    total += count;

    // ★ keep offline order numbers in sync with server
    await bumpCounter(db, businessId, "orders", "ORD-", list, "orderNo");
  } catch (e) {
    console.warn("Pull orders failed:", e.message);
  }

  // ─────────────────────────────────────────────
  // 4. Kitchen tickets
  // ─────────────────────────────────────────────
  try {
    const tickets = await apiGet("/api/kitchen/tickets", token);
    const list = Array.isArray(tickets) ? tickets : [];
    const count = await replaceStore(db, "kitchenTickets", list, businessId);
    total += count;

    // ★ keep offline KOT numbers in sync with server
    await bumpCounter(db, businessId, "kot", "KOT-", list, "kotNo");
  } catch (e) {
    console.warn("Pull kitchenTickets failed:", e.message);
  }

  await db.meta.put({
    key: `lastPull:${businessId}`,
    value: new Date().toISOString(),
  });

  return { pulled: total };
}