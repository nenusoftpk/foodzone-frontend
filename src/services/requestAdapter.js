import { ENV } from "@/config/env";
import { handleLocal } from "./local/handlers";
import { superAdminOps } from "./superAdminOps";

const e = (m, code, extra = {}) => Object.assign(new Error(m), { code, ...extra });
// ─────────────────────────────────────────────────
// Offline / network detection
// ─────────────────────────────────────────────────
function isNetworkError(err) {
  if (!err) return false;
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  if (err.name === "TypeError" && /fetch|network|Failed to fetch/i.test(err.message || "")) return true;
  if (err.name === "AbortError") return true;
  if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|network|offline|timed out|abort/i.test(err.message || "")) return true;
  if (err.status >= 500 || err.status === 0) return true;
  return false;
}

function shouldFallbackToLocal(err) {
  // Only fall back on real network / server problems
  // Business errors (400, 401, 403, 404, validation) must still throw
  return isNetworkError(err);
}


// ─────────────────────────────────────────────────
const AUTH_OPS = new Set([
  "login",
  "signup",
  "logout",
  "forgotPassword",
  "resetPassword",
  "auth.login",
  "auth.signup",
  "auth.logout",
  "auth.forgotPassword",
  "auth.resetPassword",
  "auth.me",
  "auth.updateProfile",
  "auth.changePassword",
  "changePassword",
  "updateProfile",
  "demoLogin",
  "restoreSession",
]);

function authSpec(op, payload = {}) {
  switch (op) {
    case "login":
    case "auth.login":
      return { method: "POST", path: "/api/auth/login", body: payload };
    case "signup":
    case "auth.signup":
      return { method: "POST", path: "/api/auth/signup", body: payload };
    case "logout":
    case "auth.logout":
      return { method: "POST", path: "/api/auth/logout", body: {} };
    case "forgotPassword":
    case "auth.forgotPassword":
      return { method: "POST", path: "/api/auth/forgot-password", body: payload };
    case "resetPassword":
    case "auth.resetPassword": {
      const { token, ...rest } = payload;
      return {
        method: "POST",
        path: `/api/auth/reset-password/${token}`,
        body: rest,
      };
    }
    case "auth.me":
    case "restoreSession":
      return { method: "GET", path: "/api/auth/me", body: undefined };
    case "changePassword":
    case "auth.changePassword":
      return { method: "PATCH", path: "/api/auth/change-password", body: payload };
    case "updateProfile":
    case "auth.updateProfile":
      return { method: "PATCH", path: "/api/auth/profile", body: payload };
    default:
      return null;
  }
}

// ─────────────────────────────────────────────────
// Token from localStorage (needed on refresh)
// ─────────────────────────────────────────────────
function getStoredToken() {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem("pos_session");
    if (!raw) return null;
    return JSON.parse(raw)?.token || null;
  } catch {
    return null;
  }
}

// ─────────────────────────────────────────────────
// HTTP helper
// ─────────────────────────────────────────────────
async function apiFetch(path, { method = "GET", body, ctx, timeout } = {}) {
  // 1. Immediate offline short-circuit
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    throw e("You are offline", "NETWORK_ERROR", { status: 0 });
  }

  if (!ENV.apiUrl) {
    throw e("NEXT_PUBLIC_API_URL is not set. Check .env.local", "CONFIG_ERROR");
  }

  const headers = {};
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;

  if (body !== undefined && !isForm) {
    headers["Content-Type"] = "application/json";
  }

  const token = ctx?.user?.token || getStoredToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  // Longer timeout for image uploads (FormData), shorter for normal JSON
  const ms = timeout ?? (isForm ? 30000 : 10000);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);

  try {
    const res = await fetch(`${ENV.apiUrl.replace(/\/$/, "")}${path}`, {
      method,
      credentials: "include",
      headers,
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
      signal: controller.signal,
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      throw e(
        data.message || res.statusText || "Request failed",
        data.code || "ERROR",
        { status: res.status, errors: data.errors || [] }
      );
    }

    return data;
  } catch (err) {
    if (err.name === "AbortError") {
      throw e("Request timed out", "NETWORK_ERROR", { status: 0 });
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

// ─────────────────────────────────────────────────
// Remote auth
// ─────────────────────────────────────────────────
async function handleRemoteAuth(op, payload, ctx) {
  if (op === "demoLogin") {
    return handleLocal({ op: "demoLogin", payload: payload || {} }, ctx);
  }

  const spec = authSpec(op, payload);
  if (!spec || !spec.path) {
    throw e(`No auth route mapped for op: ${op}`, "NOT_IMPLEMENTED");
  }

  let body = spec.body;

  // Profile update: backend expects multipart with field "avatar"
  // Frontend sends { name, mobile, photo, userId?, removeImage? }
  if (op === "updateProfile" || op === "auth.updateProfile") {
    const p = payload || {};
    const {
      photo,
      avatar,
      userId,
      id,
      removeImage,
      ...rest
    } = p;
    const imageVal = photo !== undefined ? photo : avatar;

    const fields = { ...rest };
    delete fields.userId;
    delete fields.id;

    if (imageVal === null || imageVal === "" || removeImage) {
      fields.removeImage = "true";
      body = buildFormData(fields, {});
    } else if (isFileLike(imageVal) || isDataUrl(imageVal)) {
      body = buildFormData(fields, { avatar: imageVal });
    } else {
      // unchanged remote URL — send JSON only (no new file)
      body = fields;
    }
  }

  // changePassword: UI sends { current, next } → backend expects { currentPassword, newPassword }
  if (op === "changePassword" || op === "auth.changePassword") {
    const p = payload || {};
    body = {
      currentPassword: p.currentPassword ?? p.current ?? "",
      newPassword: p.newPassword ?? p.next ?? p.password ?? "",
    };
  }

  const res = await apiFetch(spec.path, {
    method: spec.method,
    body,
    ctx,
  });

  const rawUser = res.user ?? res.data?.user ?? null;
  const user = rawUser
    ? {
      ...rawUser,
      id: String(rawUser._id || rawUser.id || ""),
      photo: normalizeImageUrl(rawUser.avatar || rawUser.photo),
      avatar: normalizeImageUrl(rawUser.avatar || rawUser.photo),
      mobile: rawUser.mobile || rawUser.phone || "",
      businessName:
        rawUser.businessName ||
        rawUser.business?.name ||
        "",
      designation: rawUser.designation || rawUser.jobTitle || "",
    }
    : rawUser;

  return {
    data: {
      user,
      permissions: res.permissions ?? res.data?.permissions,
      business: res.business ?? res.data?.business,
      subscription: res.subscription ?? res.data?.subscription,
      message: res.message ?? res.data?.message,
      token: res.token ?? res.data?.token ?? res.accessToken,
      ...res,
      user,
    },
  };
}

// ─────────────────────────────────────────────────
// Entity → backend path
// ─────────────────────────────────────────────────
const ENTITY_PATH = {
  employees: "/api/employees",
  customers: "/api/customers",
  floors: "/api/floors",
  tables: "/api/tables",
  categories: "/api/categories",
  menuItems: "/api/menu-items",
  shifts: "/api/shifts",
  attendance: "/api/attendance",
  orders: "/api/orders",
  inventory: "/api/inventory",
  suppliers: "/api/suppliers",   // ← add
  purchases: "/api/purchases",   // ← add
  heldCarts: "/api/held-orders",
  // Finance / Cash
  financeCategories: "/api/finance/categories",
  expenses: "/api/finance/expenses",
  income: "/api/finance/income",
  cashCollections: "/api/cash/collections",
  cashMovements: "/api/cash/movements",
  reservations: "/api/reservations",
  notifications: "/api/notifications",
};

// ─────────────────────────────────────────────────
// Employees field mapping
// ─────────────────────────────────────────────────
function mapEmployeeOut(data) {
  if (!data || typeof data !== "object") return data;

  const {
    code,
    photo,
    shiftId,
    station,
    assignedFloorIds,
    assignedTableIds,
    ...rest
  } = data;

  const out = { ...rest };

  if (code !== undefined) out.employeeCode = code;
  if (photo !== undefined) out.avatar = photo;
  if (shiftId !== undefined) out.shift = shiftId || null;
  if (station !== undefined) out.kitchenStation = station || "";
  if (assignedFloorIds !== undefined) out.assignedFloors = assignedFloorIds;
  if (assignedTableIds !== undefined) out.assignedTables = assignedTableIds;

  if (out.password === "" || out.password == null) delete out.password;

  return out;
}

function mapEmployeeIn(row) {
  if (!row || typeof row !== "object") return row;

  return {
    ...row,
    id: String(row._id || row.id),
    _id: String(row._id || row.id),
    code: row.employeeCode || row.code || "",
    photo: row.avatar || row.photo || null,
    shiftId: row.shift?._id || row.shift || row.shiftId || null,
    shiftName: row.shift?.name || row.shiftName || "",
    station: row.kitchenStation || row.station || "",
    assignedFloorIds: (row.assignedFloors || row.assignedFloorIds || []).map(
      (x) => String(x._id || x)
    ),
    assignedTableIds: (row.assignedTables || row.assignedTableIds || []).map(
      (x) => String(x._id || x)
    ),
    businessId: String(
      row.business?._id || row.business || row.businessId || ""
    ),
  };
}

// ─────────────────────────────────────────────────
// Customers field mapping (mostly 1:1)
// ─────────────────────────────────────────────────
function mapCustomerOut(data) {
  if (!data || typeof data !== "object") return data;
  // Frontend already uses: name, phone, address, area, creditLimit, notes, status
  return { ...data };
}

function mapCustomerIn(row) {
  if (!row || typeof row !== "object") return row;

  return {
    ...row,
    id: String(row._id || row.id),
    _id: String(row._id || row.id),
    // Keep computed fields if backend sends them; otherwise UI shows 0
    totalOrders: row.totalOrders ?? 0,
    totalPurchases: row.totalPurchases ?? 0,
    totalPaid: row.totalPaid ?? 0,
    balance: row.balance ?? 0,
    businessId: String(
      row.business?._id || row.business || row.businessId || ""
    ),
  };
}

// ─────────────────────────────────────────────────
// Attendance field mapping
// Frontend: employeeId, employeeName, date, status, overtimeHours, reason, checkIn, checkOut
// Backend:  employee,   employeeName, date, status, overtimeHours, reason, checkIn, checkOut
// ─────────────────────────────────────────────────
function mapAttendanceOut(data) {
  if (!data || typeof data !== "object") return data;

  const { employeeId, ...rest } = data;
  const out = { ...rest };

  // Frontend form sends employeeId → backend expects employee (ObjectId)
  if (employeeId !== undefined) {
    out.employee = employeeId || null;
  }

  // Ensure date is YYYY-MM-DD string
  if (out.date && typeof out.date === "string" && out.date.includes("T")) {
    out.date = out.date.slice(0, 10);
  }

  return out;
}

function mapAttendanceIn(row) {
  if (!row || typeof row !== "object") return row;

  const employeeId = String(
    row.employee?._id || row.employee || row.employeeId || ""
  );

  return {
    ...row,
    id: String(row._id || row.id),
    _id: String(row._id || row.id),
    employeeId,
    employeeName:
      row.employeeName ||
      row.employee?.name ||
      "",
    // keep dates/times as backend sends them (ISO or null)
    checkIn: row.checkIn || null,
    checkOut: row.checkOut || null,
    overtimeHours: row.overtimeHours ?? 0,
    status: row.status || "present",
    reason: row.reason || "",
    businessId: String(
      row.business?._id || row.business || row.businessId || ""
    ),
  };
}
// ─────────────────────────────────────────────────
// Categories field mapping
// Frontend: name, order, parentId, description, image, active, itemCount
// Backend:  typically same; parent may be ObjectId ref
// ─────────────────────────────────────────────────
function mapCategoryOut(data) {
  if (!data || typeof data !== "object") return data;

  const { parentId, ...rest } = data;
  const out = { ...rest };

  // parent category (optional)
  if (parentId !== undefined) {
    out.parent = parentId || null;
    // some backends use parentId — keep both if needed:
    // out.parentId = parentId || null;
  }

  // ensure active is boolean
  if (out.active !== undefined) {
    out.active = !!out.active;
  }

  // order as number
  if (out.order !== undefined && out.order !== "") {
    out.order = Number(out.order);
  }

  return out;
}

function mapCategoryIn(row) {
  if (!row || typeof row !== "object") return row;

  // imageSchema → { url, publicId }; Avatar needs a string
  const image =
    typeof row.image === "string"
      ? row.image
      : row.image?.url || row.image?.secure_url || null;

  return {
    ...row,
    id: String(row._id || row.id),
    _id: String(row._id || row.id),
    parentId:
      String(row.parent?._id || row.parent || row.parentId || "") || null,
    image, // ← string URL
    order: row.order ?? 1,
    active: row.active !== false,
    itemCount: row.itemCount ?? row.itemsCount ?? 0,
    businessId: String(
      row.business?._id || row.business || row.businessId || ""
    ),
  };
}
function mapOrderIn(row) {
  if (!row || typeof row !== "object") return row;

  const total = row.total ?? 0;
  const paid = row.paid ?? 0;
  const refunded = row.refunded ?? 0;

  const items = (Array.isArray(row.items) ? row.items : []).map((it) => {
    const lineId = String(it._id || it.lineId || it.id || "");
    return {
      ...it,
      // POS cart + React keys
      lineId,
      _id: lineId,
      // menu item ref used when saving again
      itemId: String(it.menuItem?._id || it.menuItem || it.itemId || ""),
      menuItem: String(it.menuItem?._id || it.menuItem || it.itemId || ""),
      name: it.name || "",
      variant: it.variant || null,
      qty: it.qty ?? 1,
      price: it.price ?? 0,
      cost: it.cost ?? 0,
      addons: Array.isArray(it.addons) ? it.addons : [],
      note: it.note || "",
      sentQty: it.sentQty ?? 0,
      station: it.station || "",
    };
  });

  return {
    ...row,
    id: String(row._id || row.id),
    _id: String(row._id || row.id),
    orderNo: row.orderNo || "",
    type: row.type || "dine_in",
    status: row.status || "new",
    paymentStatus: row.paymentStatus || "unpaid",
    customerId:
      String(row.customer?._id || row.customer || row.customerId || "") || null,
    customerName: row.customerName || row.customer?.name || "",
    customerPhone: row.customerPhone || row.customer?.phone || "",
    floorId: String(row.floor?._id || row.floor || row.floorId || "") || null,
    floorName: row.floorName || row.floor?.name || "",
    tableId: String(row.table?._id || row.table || row.tableId || "") || null,
    tableName: row.tableName || row.table?.name || "",
    waiterId: String(row.waiter?._id || row.waiter || row.waiterId || "") || null,
    waiterName: row.waiterName || row.waiter?.name || "",
    cashierName: row.cashierName || row.cashier?.name || "",
    riderId: String(row.rider?._id || row.rider || row.riderId || "") || null,
    riderName: row.riderName || row.rider?.name || "",
    address: row.address || "",
    area: row.area || "",
    deliveryStatus: row.deliveryStatus || "",
    subtotal: row.subtotal ?? 0,
    discount: row.discount ?? 0,
    tax: row.tax ?? 0,
    service: row.service ?? 0,
    delivery: row.delivery ?? row.deliveryCharge ?? 0,
    total,
    paid,
    refunded,
    remaining: row.remaining ?? Math.max(0, total - paid),
    items, // ← mapped lines with lineId
    statusHistory: Array.isArray(row.statusHistory) ? row.statusHistory : [],
    refunds: Array.isArray(row.refunds) ? row.refunds : [],
    cancelReason: row.cancelReason || "",
    createdAt: row.createdAt,
    businessId: String(
      row.business?._id || row.business || row.businessId || ""
    ),
  };
}

function mapOrderOut(data) {
  if (!data || typeof data !== "object") return data;
  // most order writes go through saveOrder special op
  return data;
}

// ─────────────────────────────────────────────────
// Delivery mapping (used by Delivery page)
// ─────────────────────────────────────────────────
function mapDeliveryIn(row) {
  if (!row || typeof row !== "object") return row;

  // Re-use the normal order mapper first
  const base = mapOrderIn(row);

  const riderCollected = Number(row.riderCollected ?? row.collectedByRider ?? 0);
  const riderHandedOver = Number(row.riderHandedOver ?? row.handedOver ?? 0);

  return {
    ...base,

    // Delivery specific
    deliveryStatus: row.deliveryStatus || row.status || "new",
    delivery: row.delivery ?? row.deliveryCharge ?? 0,

    // Rider cash
    riderCollected,
    riderHandedOver,
    riderHeld: Math.max(0, riderCollected - riderHandedOver),

    // Timestamps
    dispatchedAt: row.dispatchedAt || row.assignedAt || null,
    deliveredAt: row.deliveredAt || null,

    // Address extras
    landmark: row.landmark || row.customer?.landmark || "",
    address: row.address || row.customer?.address || base.address || "",
    area: row.area || row.customer?.area || base.area || "",

    // Rider
    riderId: String(row.rider?._id || row.rider || row.riderId || "") || null,
    riderName: row.riderName || row.rider?.name || "",
  };
}

function mapDeliveryOut(data) {
  if (!data || typeof data !== "object") return data;
  return { ...data };
}

// ─────────────────────────────────────────────────
// Floors field mapping
// Frontend: name, code, order, description, active, tableCount, available, occupied, reserved, seats
// Backend:  usually same; counts may be computed on list
// ─────────────────────────────────────────────────
function mapFloorOut(data) {
  if (!data || typeof data !== "object") return data;

  const out = { ...data };

  if (out.active !== undefined) {
    out.active = !!out.active;
  }

  if (out.order !== undefined && out.order !== "") {
    out.order = Number(out.order);
  }

  // do not send UI-only computed fields to backend
  delete out.tableCount;
  delete out.available;
  delete out.occupied;
  delete out.reserved;
  delete out.seats;

  return out;
}

function mapFloorIn(row) {
  if (!row || typeof row !== "object") return row;

  return {
    ...row,
    id: String(row._id || row.id),
    _id: String(row._id || row.id),
    code: row.code || "",
    order: row.order ?? 1,
    active: row.active !== false,
    tableCount: row.tableCount ?? row.tablesCount ?? 0,
    available: row.available ?? 0,
    occupied: row.occupied ?? 0,
    reserved: row.reserved ?? 0,
    seats: row.seats ?? 0,
    businessId: String(
      row.business?._id || row.business || row.businessId || ""
    ),
  };
}


// ─────────────────────────────────────────────────
// Inventory field mapping
// Frontend: name, category, unit, openingStock, currentStock, minStock,
//           purchasePrice, supplierId, expiry, notes
// Backend:  same + supplier (ObjectId), virtuals stockStatus / expiring
// ─────────────────────────────────────────────────
function mapInventoryOut(data) {
  if (!data || typeof data !== "object") return data;

  const { supplierId, ...rest } = data;
  const out = { ...rest };

  // Frontend form sends supplierId → backend expects supplier
  if (supplierId !== undefined) {
    out.supplier = supplierId || null;
  }

  // numbers
  ["openingStock", "currentStock", "minStock", "purchasePrice"].forEach((k) => {
    if (out[k] !== undefined && out[k] !== "") {
      out[k] = Number(out[k]);
    }
  });

  // do not send UI-only / virtual fields
  delete out.stockStatus;
  delete out.expiring;
  delete out.supplierName;

  return out;
}

function mapInventoryIn(row) {
  if (!row || typeof row !== "object") return row;

  const supplierId = String(
    row.supplier?._id || row.supplier || row.supplierId || ""
  ) || null;

  return {
    ...row,
    id: String(row._id || row.id),
    _id: String(row._id || row.id),
    supplierId,
    supplierName: row.supplier?.name || row.supplierName || "",
    // keep virtuals if backend already sent them
    stockStatus:
      row.stockStatus ??
      (row.currentStock <= 0
        ? "out"
        : row.currentStock <= (row.minStock ?? 0)
          ? "low"
          : "in_stock"),
    expiring:
      row.expiring ??
      (!!row.expiry &&
        new Date(row.expiry).getTime() < Date.now() + 14 * 86400000),
    businessId: String(
      row.business?._id || row.business || row.businessId || ""
    ),
  };
}

// ─────────────────────────────────────────────────
// Tables field mapping
// Frontend: name, floorId, seats, shape, waiterId, position, status
// Backend:  name, floor, seats, shape, waiter (or assignedWaiter), position, status
// Extra UI fields: waiterName, floorName, orderAmount, orderStartedAt, currentOrderId, orderNo
// ─────────────────────────────────────────────────
function mapTableOut(data) {
  if (!data || typeof data !== "object") return data;

  const { floorId, waiterId, ...rest } = data;
  const out = { ...rest };

  // Frontend → backend field names
  if (floorId !== undefined) {
    out.floor = floorId || null;
  }
  if (waiterId !== undefined) {
    out.waiter = waiterId || null;          // or out.assignedWaiter if your backend uses that
  }

  // numbers
  if (out.seats !== undefined && out.seats !== "") {
    out.seats = Number(out.seats);
  }
  if (out.position !== undefined && out.position !== "") {
    out.position = Number(out.position);
  }

  // do not send UI-only / computed fields
  delete out.waiterName;
  delete out.floorName;
  delete out.orderAmount;
  delete out.orderStartedAt;
  delete out.currentOrderId;
  delete out.orderNo;
  delete out.floorId;   // already mapped
  delete out.waiterId;

  return out;
}

function mapTableIn(row) {
  if (!row || typeof row !== "object") return row;

  const floorId = String(
    row.floor?._id || row.floor || row.floorId || ""
  ) || null;

  const waiterId = String(
    row.waiter?._id || row.waiter || row.assignedWaiter?._id || row.assignedWaiter || row.waiterId || ""
  ) || null;

  return {
    ...row,
    id: String(row._id || row.id),
    _id: String(row._id || row.id),
    floorId,
    floorName: row.floor?.name || row.floorName || "",
    waiterId,
    waiterName: row.waiter?.name || row.assignedWaiter?.name || row.waiterName || "",
    seats: row.seats ?? 0,
    shape: row.shape || "round",
    position: row.position ?? 0,
    status: row.status || "available",
    // order-related (if backend populates them)
    currentOrderId: row.currentOrder?._id || row.currentOrderId || null,
    orderNo: row.orderNo || row.currentOrder?.orderNo || "",
    orderAmount: row.orderAmount ?? row.currentOrder?.total ?? 0,
    orderStartedAt: row.orderStartedAt || row.currentOrder?.createdAt || null,
    businessId: String(
      row.business?._id || row.business || row.businessId || ""
    ),
  };
}

// ─────────────────────────────────────────────────
// Kitchen Ticket mapping
// ─────────────────────────────────────────────────
function mapKitchenTicketIn(row) {
  if (!row || typeof row !== "object") return row;

  return {
    ...row,
    id: String(row._id || row.id),
    _id: String(row._id || row.id),
    kotNo: row.kotNo || row.number || "",
    orderNo: row.orderNo || row.order?.orderNo || "",
    orderId: String(row.order?._id || row.order || row.orderId || "") || null,
    tableName: row.tableName || row.table?.name || "",
    orderType: row.orderType || row.order?.type || "dine_in",
    station: row.station || "Main",
    status: row.status || "pending",
    isAddition: !!row.isAddition,
    createdAt: row.createdAt,
    items: (row.items || []).map((item) => ({
      ...item,
      status: item.status || "pending",
      qty: item.qty ?? item.quantity ?? 1,
      name: item.name || item.itemName || "",
      note: item.note || item.specialNote || "",
    })),
    businessId: String(
      row.business?._id || row.business || row.businessId || ""
    ),
  };
}

// ─────────────────────────────────────────────────
// Menu Items field mapping
// Frontend: name, code, categoryId, unit, portion, station,
//           cost, price, prepTime, description, image,
//           variants[], addons[], available, active
// Backend:  category (ObjectId), same other fields
// Extra UI: categoryName, profit, margin
// ─────────────────────────────────────────────────
function mapMenuItemOut(data) {
  if (!data || typeof data !== "object") return data;

  const { categoryId, ...rest } = data;
  const out = { ...rest };

  // Frontend form sends categoryId → backend expects category
  if (categoryId !== undefined) {
    out.category = categoryId || null;
  }

  // numbers
  ["cost", "price", "prepTime"].forEach((k) => {
    if (out[k] !== undefined && out[k] !== "") {
      out[k] = Number(out[k]);
    }
  });

  // booleans
  if (out.available !== undefined) out.available = !!out.available;
  if (out.active !== undefined) out.active = !!out.active;

  // clean empty variants / addons
  if (Array.isArray(out.variants)) {
    out.variants = out.variants
      .filter((v) => v && v.name)
      .map((v) => ({
        name: v.name,
        cost: Number(v.cost) || 0,
        price: Number(v.price) || 0,
      }));
  }
  if (Array.isArray(out.addons)) {
    out.addons = out.addons
      .filter((a) => a && a.name)
      .map((a) => ({
        name: a.name,
        cost: Number(a.cost) || 0,
        price: Number(a.price) || 0,
      }));
  }

  // do not send UI-only fields
  delete out.categoryName;
  delete out.profit;
  delete out.margin;
  delete out.categoryId;

  return out;
}

function mapMenuItemIn(row) {
  if (!row || typeof row !== "object") return row;

  const categoryId = String(
    row.category?._id || row.category || row.categoryId || ""
  ) || null;

  const cost = row.cost ?? 0;
  const price = row.price ?? 0;
  const profit = price - cost;
  const margin = price > 0 ? Math.round((profit / price) * 100) : 0;

  // imageSchema stores { url, publicId } — Avatar needs a string
  const image =
    typeof row.image === "string"
      ? row.image
      : row.image?.url || row.image?.secure_url || null;

  return {
    ...row,
    id: String(row._id || row.id),
    _id: String(row._id || row.id),
    categoryId,
    categoryName: row.category?.name || row.categoryName || "",
    image,   // ← string URL
    unit: row.unit || "plate",
    portion: row.portion || "Regular",
    station: row.station || "Fast Food",
    cost,
    price,
    prepTime: row.prepTime ?? 10,
    available: row.available !== false,
    active: row.active !== false,
    variants: Array.isArray(row.variants) ? row.variants : [],
    addons: Array.isArray(row.addons) ? row.addons : [],
    ingredients: Array.isArray(row.ingredients) ? row.ingredients : [],
    profit,
    margin,
    businessId: String(
      row.business?._id || row.business || row.businessId || ""
    ),
  };
}

// ─────────────────────────────────────────────────
// Suppliers field mapping
// ─────────────────────────────────────────────────
function mapSupplierOut(data) {
  if (!data || typeof data !== "object") return data;
  return { ...data };
}

function mapSupplierIn(row) {
  if (!row || typeof row !== "object") return row;
  return {
    ...row,
    id: String(row._id || row.id),
    _id: String(row._id || row.id),
    name: row.name || "",
    phone: row.phone || "",
    address: row.address || "",
    balance: row.balance ?? 0,
    businessId: String(
      row.business?._id || row.business || row.businessId || ""
    ),
  };
}

// ─────────────────────────────────────────────────
// Purchases field mapping
// Frontend list: number, date, supplierName, invoiceNo, total, paid, remaining
// Create payload: supplierId, invoiceNo, date, lines[{itemId,name,qty,unitPrice}], paid, method, notes
// ─────────────────────────────────────────────────
function mapPurchaseIn(row) {
  if (!row || typeof row !== "object") return row;

  const total = row.total ?? 0;
  const paid = row.paid ?? 0;

  return {
    ...row,
    id: String(row._id || row.id),
    _id: String(row._id || row.id),
    number: row.number || row.purchaseNo || "",
    invoiceNo: row.invoiceNo || "",
    date: row.date || row.createdAt,
    supplierId: String(
      row.supplier?._id || row.supplier || row.supplierId || ""
    ) || null,
    supplierName: row.supplierName || row.supplier?.name || "",
    total,
    paid,
    remaining: row.remaining ?? Math.max(0, total - paid),
    method: row.method || "cash",
    notes: row.notes || "",
    lines: Array.isArray(row.lines) ? row.lines : [],
    businessId: String(
      row.business?._id || row.business || row.businessId || ""
    ),
  };
}

// ─────────────────────────────────────────────────
// Held carts (POS Hold / Resume)
// Frontend: { id, label, cart }
// Backend:  HeldCart { label, cart }
// ─────────────────────────────────────────────────
function mapHeldCartIn(row) {
  if (!row || typeof row !== "object") return row;
  return {
    ...row,
    id: String(row._id || row.id),
    _id: String(row._id || row.id),
    label: row.label || "",
    cart: row.cart || {},
    createdAt: row.createdAt,
    businessId: String(row.business?._id || row.business || row.businessId || ""),
  };
}

function mapHeldCartOut(data) {
  if (!data || typeof data !== "object") return data;
  return {
    label: data.label || "",
    cart: data.cart || {},
  };
}

// ─────────────────────────────────────────────────
// Finance categories
// Frontend: name, type, classification, description, active, system
// Backend:  same
// ─────────────────────────────────────────────────
function mapFinanceCategoryOut(data) {
  if (!data || typeof data !== "object") return data;
  const out = { ...data };
  if (out.active !== undefined) out.active = !!out.active;
  // never send system flag from UI create
  delete out.system;
  return out;
}

function mapFinanceCategoryIn(row) {
  if (!row || typeof row !== "object") return row;
  return {
    ...row,
    id: String(row._id || row.id),
    _id: String(row._id || row.id),
    type: row.type || "expense",
    classification: row.classification || "operating_expense",
    active: row.active !== false,
    system: !!row.system,
    businessId: String(row.business?._id || row.business || row.businessId || ""),
  };
}

// ─────────────────────────────────────────────────
// Expenses
// Frontend list filters: categoryId, method
// Create payload: categoryId, date, amount, method, description,
//                 employeeId, supplierId, month, notes
// Backend: category, employee, supplier, …
// ─────────────────────────────────────────────────
function mapExpenseOut(data) {
  if (!data || typeof data !== "object") return data;
  const {
    categoryId,
    employeeId,
    supplierId,
    ...rest
  } = data;
  const out = { ...rest };

  if (categoryId !== undefined) out.category = categoryId || null;
  if (employeeId !== undefined) out.employee = employeeId || null;
  if (supplierId !== undefined) out.supplier = supplierId || null;

  if (out.amount !== undefined && out.amount !== "") out.amount = Number(out.amount);

  // UI-only
  delete out.categoryName;
  delete out.employeeName;
  delete out.supplierName;
  delete out.categoryId;
  delete out.employeeId;
  delete out.supplierId;

  return out;
}

function mapExpenseIn(row) {
  if (!row || typeof row !== "object") return row;
  return {
    ...row,
    id: String(row._id || row.id),
    _id: String(row._id || row.id),
    number: row.number || "",
    categoryId: String(row.category?._id || row.category || row.categoryId || "") || null,
    categoryName: row.categoryName || row.category?.name || "",
    classification: row.classification || "operating_expense",
    employeeId: String(row.employee?._id || row.employee || row.employeeId || "") || null,
    employeeName: row.employeeName || row.employee?.name || "",
    supplierId: String(row.supplier?._id || row.supplier || row.supplierId || "") || null,
    supplierName: row.supplierName || row.supplier?.name || "",
    amount: row.amount ?? 0,
    method: row.method || "cash",
    description: row.description || "",
    paidBy: row.paidBy || "",
    notes: row.notes || "",
    reversed: !!row.reversed,
    date: row.date || row.createdAt,
    businessId: String(row.business?._id || row.business || row.businessId || ""),
  };
}

// ─────────────────────────────────────────────────
// Other income
// Create: categoryId, date, amount, source, method, customerId, description, notes
// ─────────────────────────────────────────────────
function mapIncomeOut(data) {
  if (!data || typeof data !== "object") return data;
  const { categoryId, customerId, ...rest } = data;
  const out = { ...rest };
  if (categoryId !== undefined) out.category = categoryId || null;
  if (customerId !== undefined) out.customer = customerId || null;
  if (out.amount !== undefined && out.amount !== "") out.amount = Number(out.amount);
  delete out.categoryName;
  delete out.customerName;
  delete out.categoryId;
  delete out.customerId;
  return out;
}

function mapIncomeIn(row) {
  if (!row || typeof row !== "object") return row;
  return {
    ...row,
    id: String(row._id || row.id),
    _id: String(row._id || row.id),
    number: row.number || "",
    categoryId: String(row.category?._id || row.category || row.categoryId || "") || null,
    categoryName: row.categoryName || row.category?.name || "",
    customerId: String(row.customer?._id || row.customer || row.customerId || "") || null,
    customerName: row.customerName || row.customer?.name || "",
    amount: row.amount ?? 0,
    method: row.method || "cash",
    source: row.source || "",
    description: row.description || "",
    notes: row.notes || "",
    receivedBy: row.receivedBy || "",
    reversed: !!row.reversed,
    date: row.date || row.createdAt,
    businessId: String(row.business?._id || row.business || row.businessId || ""),
  };
}

// ─────────────────────────────────────────────────
// Cash collections
// ─────────────────────────────────────────────────
function mapCashCollectionIn(row) {
  if (!row || typeof row !== "object") return row;
  return {
    ...row,
    id: String(row._id || row.id),
    _id: String(row._id || row.id),
    number: row.number || "",
    shift: row.shift || "",
    status: row.status || "finalized",
    openingCash: row.openingCash ?? 0,
    totalSales: row.totalSales ?? 0,
    foodSales: row.foodSales ?? 0,
    estimatedItemCost: row.estimatedItemCost ?? null,
    discounts: row.discounts ?? 0,
    refunds: row.refunds ?? 0,
    deliveryIncome: row.deliveryIncome ?? 0,
    otherIncome: row.otherIncome ?? 0,
    cashReceived: row.cashReceived ?? 0,
    onlinePayments: row.onlinePayments || {},
    onlineTotal: row.onlineTotal ?? 0,
    prevBalancesReceived: row.prevBalancesReceived ?? 0,
    periodUnpaidSales: row.periodUnpaidSales ?? 0,
    outstandingTotal: row.outstandingTotal ?? 0,
    cashExpenses: row.cashExpenses ?? 0,
    onlineExpenses: row.onlineExpenses ?? 0,
    operatingExpenses: row.operatingExpenses ?? 0,
    estimatedGrossProfit: row.estimatedGrossProfit ?? null,
    estimatedNetProfit: row.estimatedNetProfit ?? null,
    cashWithRiders: row.cashWithRiders ?? 0,
    expectedCash: row.expectedCash ?? 0,
    countedCash: row.countedCash ?? 0,
    difference: row.difference ?? 0,
    collected: row.collected ?? 0,
    remainingCash: row.remainingCash ?? 0,
    collectedBy: row.collectedBy || "",
    handedOverBy: row.handedOverBy || "",
    differenceReason: row.differenceReason || "",
    notes: row.notes || "",
    periodStart: row.periodStart,
    periodEnd: row.periodEnd,
    createdAt: row.createdAt,
    refs: row.refs || {},
    reversal: row.reversal || null,
    businessId: String(row.business?._id || row.business || row.businessId || ""),
  };
}

// ─────────────────────────────────────────────────
// Cash movements (add / remove cash)
// ─────────────────────────────────────────────────
function mapCashMovementIn(row) {
  if (!row || typeof row !== "object") return row;
  return {
    ...row,
    id: String(row._id || row.id),
    _id: String(row._id || row.id),
    type: row.type || "add",
    amount: row.amount ?? 0,
    note: row.note || row.reason || "",
    createdAt: row.createdAt,
    businessId: String(row.business?._id || row.business || row.businessId || ""),
  };
}


// ─────────────────────────────────────────────────
// Shifts
// Frontend: name, start, end, breakMinutes, active
// Backend:  same
// ─────────────────────────────────────────────────
function mapShiftOut(data) {
  if (!data || typeof data !== "object") return data;
  const out = { ...data };
  if (out.active !== undefined) out.active = !!out.active;
  if (out.breakMinutes !== undefined && out.breakMinutes !== "") {
    out.breakMinutes = Number(out.breakMinutes) || 0;
  }
  // do not send UI-only fields
  delete out.employees;
  return out;
}

function mapShiftIn(row) {
  if (!row || typeof row !== "object") return row;
  return {
    ...row,
    id: String(row._id || row.id),
    _id: String(row._id || row.id),
    name: row.name || "",
    start: row.start || "",
    end: row.end || "",
    breakMinutes: row.breakMinutes ?? 30,
    active: row.active !== false,
    employees: Array.isArray(row.employees) ? row.employees : [],
    businessId: String(row.business?._id || row.business || row.businessId || ""),
  };
}

// ─────────────────────────────────────────────────
// Reservations field mapping
// Frontend: floorId, tableId, customerName, customerPhone, date, startTime, endTime,
//           guests, advance, advanceMethod, status, notes
// Backend:  floor, table, ...
// ─────────────────────────────────────────────────
function mapReservationOut(data) {
  if (!data || typeof data !== "object") return data;

  const { floorId, tableId, ...rest } = data;
  const out = { ...rest };

  if (floorId !== undefined) out.floor = floorId || null;
  if (tableId !== undefined) out.table = tableId || null;

  if (out.guests !== undefined && out.guests !== "") out.guests = Number(out.guests);
  if (out.advance !== undefined && out.advance !== "") out.advance = Number(out.advance);

  // remove UI-only fields
  delete out.floorName;
  delete out.tableName;
  delete out.floorId;
  delete out.tableId;

  return out;
}

function mapReservationIn(row) {
  if (!row || typeof row !== "object") return row;

  return {
    ...row,
    id: String(row._id || row.id),
    _id: String(row._id || row.id),
    floorId: String(row.floor?._id || row.floor || row.floorId || "") || null,
    floorName: row.floor?.name || row.floorName || "",
    tableId: String(row.table?._id || row.table || row.tableId || "") || null,
    tableName: row.table?.name || row.tableName || "",
    customerName: row.customerName || "",
    customerPhone: row.customerPhone || "",
    guests: row.guests ?? 2,
    advance: row.advance?.amount ?? row.advance ?? 0,
    advanceMethod: row.advance?.method || row.advanceMethod || "cash",
    status: row.status || "pending",
    notes: row.notes || "",
    date: row.date || "",
    startTime: row.startTime || "",
    endTime: row.endTime || "",
    businessId: String(row.business?._id || row.business || row.businessId || ""),
  };
}

// ─────────────────────────────────────────────────
// Notifications field mapping
// ─────────────────────────────────────────────────
function mapNotificationIn(row) {
  if (!row || typeof row !== "object") return row;

  return {
    ...row,
    id: String(row._id || row.id),
    _id: String(row._id || row.id),
    title: row.title || "",
    message: row.message || "",
    kind: row.kind || "info",          // info | warning | danger | success
    href: row.href || "",
    read: !!(row.read === true || row.read === 1),
    createdAt: row.createdAt,
    businessId: String(row.business?._id || row.business || row.businessId || ""),
  };
}

function mapNotificationOut(data) {
  if (!data || typeof data !== "object") return data;
  return data; // usually no create/update from UI
}

// ─────────────────────────────────────────────────
// Dashboard mapping
// Frontend (page.jsx) expects:
//   counts, fin, salesSeries, incomeExpense, types, top, floorStatus, recent
// Backend usually returns:
//   counts, finance, salesSeries, incomeExpense, orderTypes, topItems, floorStatus, recentOrders
// ─────────────────────────────────────────────────
function mapDashboardIn(row) {
  if (!row || typeof row !== "object") return row;

  const counts = row.counts || {};
  const finance = row.finance || row.fin || null;

  return {
    // keep original payload too (useful for future fields)
    ...row,

    counts: {
      orders: counts.orders ?? 0,
      dineIn: counts.dineIn ?? 0,
      takeaway: counts.takeaway ?? 0,
      delivery: counts.delivery ?? 0,
      activeTables: counts.activeTables ?? 0,
      totalTables: counts.totalTables ?? 0,
      employees: counts.employees ?? 0,
      onDuty: counts.onDuty ?? 0,
      kitchen: counts.kitchen ?? 0,
      deliveries: counts.deliveries ?? 0,
      reservations: counts.reservations ?? 0,
      todayExpenses: counts.todayExpenses ?? null,
    },

    // page.jsx reads x.fin
    fin: finance
      ? {
        totalSales: finance.totalSales ?? 0,
        totalReceived: finance.totalReceived ?? 0,
        outstanding: finance.outstanding ?? 0,
        expenses: finance.expenses ?? 0,
        netProfit: finance.netProfit ?? null,
      }
      : null,

    salesSeries: Array.isArray(row.salesSeries) ? row.salesSeries : [],

    incomeExpense: Array.isArray(row.incomeExpense) ? row.incomeExpense : [],

    // page.jsx reads x.types
    types: Array.isArray(row.orderTypes)
      ? row.orderTypes.map((t) => ({
        name: t.name || t.type || "",
        value: t.value ?? 0,
      }))
      : Array.isArray(row.types)
        ? row.types
        : [],

    // page.jsx reads x.top
    top: Array.isArray(row.topItems)
      ? row.topItems.map((t) => ({
        itemId: String(t.menuItem || t.itemId || t._id || ""),
        name: t.name || "",
        qty: t.qty ?? 0,
        amount: t.amount ?? 0,
      }))
      : Array.isArray(row.top)
        ? row.top
        : [],

    floorStatus: Array.isArray(row.floorStatus)
      ? row.floorStatus.map((f) => ({
        id: String(f.id || f._id || ""),
        name: f.name || "",
        image: f.image || null,
        total: f.total ?? 0,
        available: f.available ?? 0,
        occupied: f.occupied ?? 0,
        reserved: f.reserved ?? 0,
      }))
      : [],

    // page.jsx reads x.recent
    recent: Array.isArray(row.recentOrders)
      ? row.recentOrders.map((o) => ({
        id: String(o.id || o._id || ""),
        orderNo: o.orderNo || "",
        type: o.type || "dine_in",
        table: o.table || o.tableName || "",
        customer: o.customer || o.customerName || "",
        total: o.total ?? 0,
        status: o.status || "",
      }))
      : Array.isArray(row.recent)
        ? row.recent
        : [],
  };
}

// Dashboard is read-only – no real “out” mapping needed
function mapDashboardOut(data) {
  return data;
}

// ─────────────────────────────────────────────────
// Reports mapping
// Frontend expects: { columns: [{key, header, money?}], rows: [...] }
// ─────────────────────────────────────────────────
function mapReportIn(raw) {
  if (!raw || typeof raw !== "object") return raw;

  const columns = Array.isArray(raw.columns)
    ? raw.columns.map((c) => ({
      key: c.key || c.field || c.accessor || "",
      header: c.header || c.label || c.title || c.key || "",
      money: !!c.money || !!c.isMoney || c.type === "money" || c.type === "currency",
    }))
    : [];

  const rows = Array.isArray(raw.rows)
    ? raw.rows
    : Array.isArray(raw.data)
      ? raw.data
      : [];

  return {
    ...raw,
    columns,
    rows,
    // optional extras some backends send
    title: raw.title || raw.name || "",
    summary: raw.summary || {},
    totals: raw.totals || {},
  };
}

function mapReportOut(data) {
  // reports are read-only
  return data;
}

// ─────────────────────────────────────────────────
// Salaries mapping
// Frontend expects:
//   employeeId, employeeName, month, basic, attendanceDays,
//   overtime, bonus, deductions, advanceAdj, payable, paid, remaining, status
// ─────────────────────────────────────────────────
function mapSalaryIn(row) {
  if (!row || typeof row !== "object") return row;

  const basic = Number(row.basic ?? 0);
  const overtime = Number(row.overtime ?? row.overtimeAmount ?? 0);
  const bonus = Number(row.bonus ?? 0);
  const deductions = Number(row.deductions ?? 0);
  const advanceAdj = Number(row.advanceAdj ?? row.advanceRecovery ?? 0);
  const payable = Number(row.payable ?? (basic + overtime + bonus - deductions - advanceAdj));
  const paid = Number(row.paid ?? 0);
  const remaining = Number(row.remaining ?? Math.max(0, payable - paid));

  return {
    ...row,
    id: String(row._id || row.id),
    _id: String(row._id || row.id),
    employeeId: String(row.employee?._id || row.employee || row.employeeId || "") || null,
    employeeName: row.employeeName || row.employee?.name || "",
    month: row.month || "",
    basic,
    attendanceDays: row.attendanceDays ?? row.days ?? 0,
    overtime,
    bonus,
    deductions,
    advanceAdj,
    payable,
    paid,
    remaining,
    status: row.status || (remaining <= 0 ? "paid" : paid > 0 ? "partial" : "unpaid"),
    businessId: String(row.business?._id || row.business || row.businessId || ""),
  };
}

function mapSalaryOut(data) {
  if (!data || typeof data !== "object") return data;
  // most salary writes go through special ops
  return { ...data };
}

// Optional – if you also list advances
function mapAdvanceIn(row) {
  if (!row || typeof row !== "object") return row;
  return {
    ...row,
    id: String(row._id || row.id),
    _id: String(row._id || row.id),
    employeeId: String(row.employee?._id || row.employee || row.employeeId || "") || null,
    employeeName: row.employeeName || row.employee?.name || "",
    amount: Number(row.amount ?? 0),
    method: row.method || "cash",
    date: row.date || row.createdAt,
    notes: row.notes || "",
    businessId: String(row.business?._id || row.business || row.businessId || ""),
  };
}


// ─────────────────────────────────────────────────
// Image / FormData helpers (multer expects real files)
// ─────────────────────────────────────────────────
function isFileLike(v) {
  if (v == null) return false;
  if (typeof File !== "undefined" && v instanceof File) return true;
  if (typeof Blob !== "undefined" && v instanceof Blob) return true;
  return false;
}

function isDataUrl(v) {
  return typeof v === "string" && /^data:[^;]+;base64,/.test(v);
}

function isRemoteUrl(v) {
  return typeof v === "string" && /^(https?:)?\/\//.test(v);
}

/** Convert data URL → Blob (for FormData append) */
function dataUrlToBlob(dataUrl) {
  const m = String(dataUrl).match(/^data:([^;]+);base64,(.+)$/);
  if (!m) return null;
  const mime = m[1] || "image/png";
  const b64 = m[2];
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

/**
 * Build FormData from a plain object.
 * - fileFields: { formFieldName: value } where value is File|Blob|dataURL
 * - other keys are appended as strings
 */
function buildFormData(fields, fileFields = {}) {
  const fd = new FormData();

  Object.entries(fileFields).forEach(([key, val]) => {
    if (val == null || val === "") return;
    if (isFileLike(val)) {
      const name = val.name || `${key}.png`;
      fd.append(key, val, name);
    } else if (isDataUrl(val)) {
      const blob = dataUrlToBlob(val);
      if (blob) fd.append(key, blob, `${key}.png`);
    }
  });

  Object.entries(fields || {}).forEach(([key, val]) => {
    if (val === undefined || val === null) return;
    if (isFileLike(val) || isDataUrl(val)) return;
    if (typeof val === "boolean" || typeof val === "number") {
      fd.append(key, String(val));
    } else if (typeof val === "object") {
      fd.append(key, JSON.stringify(val));
    } else {
      fd.append(key, String(val));
    }
  });

  return fd;
}

function normalizeImageUrl(v) {
  if (v == null || v === "") return null;
  if (typeof v === "string") return v;
  if (typeof v === "object") return v.url || v.secure_url || v.path || null;
  return null;
}

// ─────────────────────────────────────────────────
// Settings mapping
// ─────────────────────────────────────────────────
function mapSettingsIn(row) {
  if (!row || typeof row !== "object") return row;

  return {
    ...row,
    id: String(row._id || row.id || "settings"),
    // Business
    name: row.name || row.businessName || "",
    logo: normalizeImageUrl(row.logo),
    address: row.address || "",
    phone: row.phone || row.mobile || "",
    email: row.email || "",
    hours: row.hours || row.businessHours || "",
    currency: row.currency || "PKR",
    timezone: row.timezone || "Asia/Karachi",
    dateFormat: row.dateFormat || "DD/MM/YYYY",
    cutoff: row.cutoff || row.businessDayCutoff || "00:00",

    // POS
    defaultOrderType: row.defaultOrderType || "dine_in",
    discountsEnabled: row.discountsEnabled !== false,
    taxEnabled: !!row.taxEnabled,
    taxRate: Number(row.taxRate ?? 0),
    serviceEnabled: !!row.serviceEnabled,
    serviceAmount: Number(row.serviceAmount ?? 0),
    allowCredit: !!row.allowCredit,
    requireCustomerForUnpaid: !!row.requireCustomerForUnpaid,

    // Delivery
    deliveryEnabled: row.deliveryEnabled !== false,
    freeDelivery: !!row.freeDelivery,
    defaultDeliveryCharge: Number(row.defaultDeliveryCharge ?? 0),

    // Printing
    receiptWidth: row.receiptWidth || "80mm",
    headerMessage: row.headerMessage || "",
    footerMessage: row.footerMessage || "",
    showCustomer: row.showCustomer !== false,
    showTax: row.showTax !== false,
    showPayments: row.showPayments !== false,

    // Finance
    openingCash: Number(row.openingCash ?? 0),

    // Flags
    demo: !!row.demo,
  };
}

function mapSettingsOut(data) {
  if (!data || typeof data !== "object") return data;

  // Remove UI-only / read-only fields before sending to backend
  const {
    id,
    _id,
    businessId,
    createdAt,
    updatedAt,
    demo,
    ...rest
  } = data;

  return rest;
}

function mapEntityIn(entity, row) {
  if (entity === "employees") return mapEmployeeIn(row);
  if (entity === "customers") return mapCustomerIn(row);
  if (entity === "attendance") return mapAttendanceIn(row);
  if (entity === "categories") return mapCategoryIn(row);
  if (entity === "orders") return mapOrderIn(row);
  if (entity === "floors") return mapFloorIn(row);
  if (entity === "inventory") return mapInventoryIn(row);
  if (entity === "tables") return mapTableIn(row);
  if (entity === "menuItems") return mapMenuItemIn(row);
  if (entity === "suppliers") return mapSupplierIn(row);   // ← add
  if (entity === "purchases") return mapPurchaseIn(row);
  if (entity === "heldCarts") return mapHeldCartIn(row);
  if (entity === "heldCarts") return mapHeldCartIn(row);
  if (entity === "financeCategories") return mapFinanceCategoryIn(row);
  if (entity === "expenses") return mapExpenseIn(row);
  if (entity === "income") return mapIncomeIn(row);
  if (entity === "cashCollections") return mapCashCollectionIn(row);
  if (entity === "cashMovements") return mapCashMovementIn(row);
  if (entity === "shifts") return mapShiftIn(row);
  if (entity === "reservations") return mapReservationIn(row);
  if (entity === "notifications") return mapNotificationIn(row);
  if (entity === "dashboard") return mapDashboardIn(row);
  if (entity === "salaries") return mapSalaryIn(row);
  if (entity === "advances") return mapAdvanceIn(row);


  if (!row) return row;
  return {
    ...row,
    id: String(row._id || row.id),
    _id: String(row._id || row.id),
  };
}

function mapEntityOut(entity, data) {
  if (entity === "employees") return mapEmployeeOut(data);
  if (entity === "customers") return mapCustomerOut(data);
  if (entity === "attendance") return mapAttendanceOut(data);
  if (entity === "categories") return mapCategoryOut(data);
  if (entity === "orders") return mapOrderOut(data);
  if (entity === "floors") return mapFloorOut(data);
  if (entity === "inventory") return mapInventoryOut(data);
  if (entity === "tables") return mapTableOut(data);
  if (entity === "menuItems") return mapMenuItemOut(data);
  if (entity === "suppliers") return mapSupplierOut(data);
  if (entity === "heldCarts") return mapHeldCartOut(data);
  if (entity === "heldCarts") return mapHeldCartOut(data);
  if (entity === "financeCategories") return mapFinanceCategoryOut(data);
  if (entity === "expenses") return mapExpenseOut(data);
  if (entity === "income") return mapIncomeOut(data);
  if (entity === "shifts") return mapShiftOut(data);
  if (entity === "reservations") return mapReservationOut(data);
  if (entity === "notifications") return mapNotificationOut(data);
  if (entity === "dashboard") return mapDashboardOut(data);
  if (entity === "salaries") return mapSalaryOut(data);
  return data;
}

// ─────────────────────────────────────────────────
// Remote entity CRUD
// ─────────────────────────────────────────────────
async function handleRemoteEntity(args, ctx) {
  const { op, entity, id, data, params } = args;

  // ── Special: kitchenTickets (not in ENTITY_PATH) ──
  if (op === "list" && entity === "kitchenTickets") {
    const qs = new URLSearchParams();
    if (params?.page) qs.set("page", String(params.page));
    if (params?.limit) qs.set("limit", String(params.limit));
    if (params?.search) qs.set("search", params.search);
    if (params?.sort) qs.set("sort", params.sort);
    if (params?.order) qs.set("order", params.order);

    // status can be an array: ["pending","preparing","ready"]
    if (params?.filters) {
      Object.entries(params.filters).forEach(([k, v]) => {
        if (v == null || v === "" || v === "all") return;
        if (Array.isArray(v)) {
          v.forEach((val) => qs.append(k, String(val)));
        } else {
          qs.set(k, String(v));
        }
      });
    }

    if (params?.from) qs.set("from", params.from);
    if (params?.to) qs.set("to", params.to);

    const path = qs.toString()
      ? `/api/kitchen/tickets?${qs}`
      : "/api/kitchen/tickets";

    const res = await apiFetch(path, { method: "GET", ctx });

    const rawRows = Array.isArray(res.data)
      ? res.data
      : Array.isArray(res)
        ? res
        : [];

    const rows = rawRows.map((r) => mapKitchenTicketIn(r));

    return {
      success: true,
      data: rows,
      pagination: res.pagination || {
        page: Number(params?.page) || 1,
        limit: Number(params?.limit) || 20,
        total: res.total ?? rows.length,
        totalPages: res.totalPages ?? 1,
      },
      summary: res.summary || {},
    };
  }

  const base = ENTITY_PATH[entity];

  // Not wired yet → local Dexie
  if (!base) {
    return handleLocal(args, ctx);
  }

  if (op === "list") {
    // Delivery list → dedicated backend route
    // Delivery list → dedicated backend route
    if (entity === "orders" && params?.filters?.type === "delivery") {
      const qs = new URLSearchParams();
      if (params?.page) qs.set("page", String(params.page));
      if (params?.limit) qs.set("limit", String(params.limit));
      if (params?.search) qs.set("search", params.search);
      if (params?.sort) qs.set("sort", params.sort);
      if (params?.order) qs.set("order", params.order);

      if (params?.filters) {
        Object.entries(params.filters).forEach(([k, v]) => {
          if (v == null || v === "" || v === "all") return;
          const key =
            k === "riderId" ? "rider" :
              k === "customerId" ? "customer" :
                k;
          qs.set(key, String(v));
        });
      }

      if (params?.from) qs.set("from", params.from);
      if (params?.to) qs.set("to", params.to);

      const path = qs.toString() ? `/api/delivery?${qs}` : "/api/delivery";
      const res = await apiFetch(path, { method: "GET", ctx });

      const rawRows = Array.isArray(res.data)
        ? res.data
        : Array.isArray(res)
          ? res
          : [];

      const rows = rawRows.map((r) => mapDeliveryIn(r));

      return {
        success: true,
        data: rows,
        pagination: res.pagination || {
          page: Number(params?.page) || 1,
          limit: Number(params?.limit) || 20,
          total: res.total ?? rows.length,
          totalPages: res.totalPages ?? 1,
        },
        summary: res.summary || {},
      };
    }

    // Normal entity list
    const qs = new URLSearchParams();
    if (params?.page) qs.set("page", String(params.page));
    if (params?.limit) qs.set("limit", String(params.limit));
    if (params?.search) qs.set("search", params.search);
    if (params?.sort) qs.set("sort", params.sort);
    if (params?.order) qs.set("order", params.order);

    if (params?.filters) {
      Object.entries(params.filters).forEach(([k, v]) => {
        if (v != null && v !== "" && v !== "all") qs.set(k, String(v));
      });
    }

    if (params?.from) qs.set("from", params.from);
    if (params?.to) qs.set("to", params.to);

    const path = qs.toString() ? `${base}?${qs}` : base;
    const res = await apiFetch(path, { method: "GET", ctx });

    const rawRows = Array.isArray(res.data)
      ? res.data
      : Array.isArray(res)
        ? res
        : [];
    const rows = rawRows.map((r) => mapEntityIn(entity, r));

    return {
      success: true,
      data: rows,
      pagination: res.pagination || {
        page: Number(params?.page) || 1,
        limit: Number(params?.limit) || 20,
        total: res.total ?? rows.length,
        totalPages: res.totalPages ?? 1,
      },
      summary: res.summary || {},
    };
  }

  if (op === "get") {
    const res = await apiFetch(`${base}/${id}`, { method: "GET", ctx });
    const row = res.data ?? res;
    return { success: true, data: mapEntityIn(entity, row) };
  }

  if (op === "create") {
    // FormData (image upload) must go to the server as-is
    const body =
      typeof FormData !== "undefined" && data instanceof FormData
        ? data
        : mapEntityOut(entity, data);

    const res = await apiFetch(base, { method: "POST", body, ctx });
    const row = res.data ?? res;
    return { success: true, data: mapEntityIn(entity, row) };
  }

  if (op === "update") {
    const body =
      typeof FormData !== "undefined" && data instanceof FormData
        ? data
        : mapEntityOut(entity, data);

    const res = await apiFetch(`${base}/${id}`, {
      method: "PATCH",
      body,
      ctx,
    });
    const row = res.data ?? res;
    return { success: true, data: mapEntityIn(entity, row) };
  }

  if (op === "remove") {
    await apiFetch(`${base}/${id}`, { method: "DELETE", ctx });
    return { success: true, data: { id } };
  }

  throw e(
    `Unsupported remote op: ${op} for entity ${entity}`,
    "NOT_IMPLEMENTED"
  );
}


// ─────────────────────────────────────────────────
// Special remote ops (delivery / payments)
// ─────────────────────────────────────────────────
const REMOTE_OPS = {
  updateDelivery: async (payload, ctx) => {
    const { orderId, id, riderId, status, reason, deliveryCharge } = payload || {};
    const oid = orderId || id;
    if (!oid) throw e("orderId is required", "VALIDATION_ERROR");

    const body = {};
    if (riderId !== undefined) body.riderId = riderId || null;
    if (status !== undefined) body.status = status;
    if (reason !== undefined) body.reason = reason;
    if (deliveryCharge !== undefined) body.deliveryCharge = deliveryCharge;

    const res = await apiFetch(`/api/delivery/${oid}`, {
      method: "PATCH",
      body,
      ctx,
    });

    return {
      success: true,
      data: mapDeliveryIn(res.data ?? res),
    };
  },

  getSettings: async (_payload, ctx) => {
    const res = await apiFetch(`/api/settings`, { method: "GET", ctx });
    return { success: true, data: res.data ?? res };
  },

  riderHandover: async (payload, ctx) => {
    const { orderId, id, amount } = payload || {};
    const oid = orderId || id;
    if (!oid) throw e("orderId is required", "VALIDATION_ERROR");

    const res = await apiFetch(`/api/delivery/${oid}/handover`, {
      method: "POST",
      body: { amount: Math.round(Number(amount) || 0) },
      ctx,
    });

    return {
      success: true,
      data: mapDeliveryIn(res.data ?? res),
    };
  },

  addPayment: async (payload, ctx) => {
    const { orderId, id, payments, byRider } = payload || {};
    const oid = orderId || id;
    if (!oid) throw e("orderId is required", "VALIDATION_ERROR");

    const res = await apiFetch(`/api/orders/${oid}/payments`, {
      method: "POST",
      body: {
        payments: (payments || []).map((p) => ({
          method: p.method,
          amount: Number(p.amount) || 0,
          reference: p.reference || "",
        })),
        byRider: !!byRider,
      },
      ctx,
    });
    return { success: true, data: mapOrderIn(res.data ?? res) };
  },

  completeOrder: async (payload, ctx) => {
    const orderId = payload?.orderId || payload?.id;
    if (!orderId) throw e("orderId is required", "VALIDATION_ERROR");

    const res = await apiFetch(`/api/orders/${orderId}/complete`, {
      method: "POST",
      body: {},
      ctx,
    });
    return { success: true, data: mapOrderIn(res.data ?? res) };
  },

  cancelOrder: async (payload, ctx) => {
    const { orderId, id, reason } = payload || {};
    const oid = orderId || id;
    if (!oid) throw e("orderId is required", "VALIDATION_ERROR");

    const res = await apiFetch(`/api/orders/${oid}/cancel`, {
      method: "POST",
      body: { reason: reason || "" },
      ctx,
    });
    return { success: true, data: mapOrderIn(res.data ?? res) };
  },

  refundOrder: async (payload, ctx) => {
    const { orderId, id, ...rest } = payload || {};
    const oid = orderId || id;
    if (!oid) throw e("orderId is required", "VALIDATION_ERROR");

    const res = await apiFetch(`/api/orders/${oid}/refund`, {
      method: "POST",
      body: rest,
      ctx,
    });
    return { success: true, data: mapOrderIn(res.data ?? res) };
  },

  reprintKot: async (payload, ctx) => {
    const orderId =
      typeof payload === "string"
        ? payload
        : payload?.orderId || payload?.id;
    if (!orderId) throw e("orderId is required", "VALIDATION_ERROR");

    const res = await apiFetch(`/api/orders/${orderId}/reprint-kot`, {
      method: "POST",
      body: {},
      ctx,
    });
    return { success: true, data: res.data ?? res };
  },

  getBill: async (payload, ctx) => {
    const orderId =
      typeof payload === "string"
        ? payload
        : payload?.orderId || payload?.id;
    if (!orderId) throw e("orderId is required", "VALIDATION_ERROR");

    const res = await apiFetch(`/api/orders/${orderId}/bill`, {
      method: "GET",
      ctx,
    });
    return { success: true, data: res.data ?? res };
  },
  // ── Inventory stock operation ──
  stockOp: async (payload, ctx) => {
    const { itemId, id, op, qty, reason } = payload || {};
    const iid = itemId || id;
    if (!iid) throw e("itemId is required", "VALIDATION_ERROR");

    const res = await apiFetch(`/api/inventory/${iid}/stock`, {
      method: "POST",
      body: {
        op,
        qty: Number(qty),
        reason: reason || "",
      },
      ctx,
    });
    return { success: true, data: res.data ?? res };
  },

  // ── Tables actions ──
  tableAction: async (payload, ctx) => {
    const { tableId, id, action, status, waiterId, toTableId, withTableId } =
      payload || {};
    const tid = tableId || id;
    if (!tid) throw e("tableId is required", "VALIDATION_ERROR");
    if (!action) throw e("action is required", "VALIDATION_ERROR");

    let path, method, body;

    switch (action) {
      case "set_status":
        path = `/api/tables/${tid}/status`;
        method = "PATCH";
        body = { status };
        break;
      case "assign":
        path = `/api/tables/${tid}/assign-waiter`;
        method = "PATCH";
        body = { waiter: waiterId || null };
        break;
      case "move":
        path = `/api/tables/${tid}/move-order`;
        method = "POST";
        body = { toTable: toTableId };
        break;
      case "merge":
        path = `/api/tables/${tid}/merge`;
        method = "POST";
        body = { withTable: withTableId };
        break;
      default:
        throw e(`Unknown table action: ${action}`, "VALIDATION_ERROR");
    }

    const res = await apiFetch(path, { method, body, ctx });
    return { success: true, data: res.data ?? res };
  },

  // ── Kitchen update ──
  updateKot: async (payload, ctx) => {
    const { ticketId, id, indexes, status } = payload || {};
    const tid = ticketId || id;
    if (!tid) throw e("ticketId is required", "VALIDATION_ERROR");
    if (!status) throw e("status is required", "VALIDATION_ERROR");

    const res = await apiFetch(`/api/kitchen/tickets/${tid}`, {
      method: "PATCH",
      body: {
        status,
        indexes: indexes === "all" ? "all" : indexes,
      },
      ctx,
    });
    return { success: true, data: res.data ?? res };
  },

  // ── Orders (POS create / update) ──
  saveOrder: async (payload, ctx) => {
    const p = payload || {};
    // POS sends: { cart, sendKot } — some callers may send a flat order body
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
      // only send lineId when it is a real Mongo subdoc id (updates)
      // UUID cart ids from frontend must NOT be sent (Joi objectId fails)
      if (isObjectId(raw)) row.lineId = raw;
      return row;
    });

    const customer = cart.customer || {};
    const body = {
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

    // drop empty optionals so validation stays clean
    if (!body.table) delete body.table;
    if (!body.waiter) delete body.waiter;
    if (!body.rider) delete body.rider;
    if (body.deliveryCharge === undefined) delete body.deliveryCharge;
    if (!body.pickupTime) delete body.pickupTime;
    if (!body.notes) delete body.notes;
    if (!body.reservation) delete body.reservation;
    if (!body.customer._id) delete body.customer._id;
    // walk-in: empty customer object is still allowed by backend

    const existingId = cart.orderId || cart.id || cart._id || p.id || p._id;

    if (existingId) {
      const res = await apiFetch(`/api/orders/${existingId}`, {
        method: "PATCH",
        body,
        ctx,
      });
      return { success: true, data: mapOrderIn(res.data ?? res) };
    }

    const res = await apiFetch(`/api/orders`, {
      method: "POST",
      body,
      ctx,
    });
    return { success: true, data: mapOrderIn(res.data ?? res) };
  },

  completeOrder: async (payload, ctx) => {
    const orderId = payload?.orderId || payload?.id;
    if (!orderId) throw e("orderId is required", "VALIDATION_ERROR");

    const res = await apiFetch(`/api/orders/${orderId}/complete`, {
      method: "POST",
      body: {},
      ctx,
    });
    return { success: true, data: res.data ?? res };
  },

  cancelOrder: async (payload, ctx) => {
    const { orderId, id, reason } = payload || {};
    const oid = orderId || id;
    if (!oid) throw e("orderId is required", "VALIDATION_ERROR");

    const res = await apiFetch(`/api/orders/${oid}/cancel`, {
      method: "POST",
      body: { reason: reason || "" },
      ctx,
    });
    return { success: true, data: res.data ?? res };
  },

  refundOrder: async (payload, ctx) => {
    const { orderId, id, ...rest } = payload || {};
    const oid = orderId || id;
    if (!oid) throw e("orderId is required", "VALIDATION_ERROR");

    const res = await apiFetch(`/api/orders/${oid}/refund`, {
      method: "POST",
      body: rest,
      ctx,
    });
    return { success: true, data: res.data ?? res };
  },

  reprintKot: async (payload, ctx) => {
    const orderId = typeof payload === "string" ? payload : payload?.orderId || payload?.id;
    if (!orderId) throw e("orderId is required", "VALIDATION_ERROR");

    const res = await apiFetch(`/api/orders/${orderId}/reprint-kot`, {
      method: "POST",
      body: {},
      ctx,
    });
    return { success: true, data: res.data ?? res };
  },

  getBill: async (payload, ctx) => {
    const orderId = typeof payload === "string" ? payload : payload?.orderId || payload?.id;
    if (!orderId) throw e("orderId is required", "VALIDATION_ERROR");

    const res = await apiFetch(`/api/orders/${orderId}/bill`, {
      method: "GET",
      ctx,
    });
    return { success: true, data: res.data ?? res };
  },

  // ── Purchases ──
  createPurchase: async (payload, ctx) => {
    const body = payload || {};
    // backend expects: supplier, invoiceNo, date, lines, paid, method, notes
    const out = {
      supplier: body.supplierId || body.supplier || null,
      invoiceNo: body.invoiceNo || "",
      date: body.date,
      lines: (body.lines || []).map((l) => ({
        item: l.itemId || l.item,
        name: l.name || "",
        qty: Number(l.qty) || 0,
        unitPrice: Number(l.unitPrice) || 0,
      })),
      paid: Number(body.paid) || 0,
      method: body.method || "cash",
      notes: body.notes || "",
    };

    const res = await apiFetch(`/api/purchases`, {
      method: "POST",
      body: out,
      ctx,
    });
    return { success: true, data: mapPurchaseIn(res.data ?? res) };
  },

  returnPurchase: async (payload, ctx) => {
    const { id, ...rest } = payload || {};
    if (!id) throw e("purchase id is required", "VALIDATION_ERROR");

    const res = await apiFetch(`/api/purchases/${id}/return`, {
      method: "POST",
      body: rest,
      ctx,
    });
    return { success: true, data: res.data ?? res };
  },

  paySupplier: async (payload, ctx) => {
    const { id, supplierId, ...rest } = payload || {};
    const sid = id || supplierId;
    if (!sid) throw e("supplier id is required", "VALIDATION_ERROR");

    const res = await apiFetch(`/api/suppliers/${sid}/pay`, {
      method: "POST",
      body: rest,
      ctx,
    });
    return { success: true, data: res.data ?? res };
  },

  // finance (income,expens)
  // ── Finance summary + tables (Income & Expenses overview) ──
  financeSummary: async (payload, ctx) => {
    const p = payload || {};
    const qs = new URLSearchParams();
    if (p.from) qs.set("from", p.from);
    if (p.to) qs.set("to", p.to);
    if (p.customerId || p.customer) qs.set("customer", String(p.customerId || p.customer));
    const path = qs.toString()
      ? `/api/finance/summary?${qs}`
      : "/api/finance/summary";
    const res = await apiFetch(path, { method: "GET", ctx });
    return { success: true, data: res.data ?? res };
  },

  financeTables: async (payload, ctx) => {
    const p = payload || {};
    const qs = new URLSearchParams();
    if (p.from) qs.set("from", p.from);
    if (p.to) qs.set("to", p.to);
    if (p.customerId || p.customer) qs.set("customer", String(p.customerId || p.customer));
    const path = qs.toString()
      ? `/api/finance/tables?${qs}`
      : "/api/finance/tables";
    const res = await apiFetch(path, { method: "GET", ctx });
    // backend: { incomeRows, transactions }
    return { success: true, data: res.data ?? res };
  },

  // ── Create expense (handles salary / advance / supplier via category classification) ──
  createExpense: async (payload, ctx) => {
    const body = mapExpenseOut(payload || {});
    // backend createExpense reads: category, amount, method, date, description,
    // employee, supplier, month, notes
    const res = await apiFetch("/api/finance/expenses", {
      method: "POST",
      body,
      ctx,
    });
    return { success: true, data: mapExpenseIn(res.data ?? res) };
  },

  // ── Create other income ──
  createIncome: async (payload, ctx) => {
    const body = mapIncomeOut(payload || {});
    const res = await apiFetch("/api/finance/income", {
      method: "POST",
      body,
      ctx,
    });
    return { success: true, data: mapIncomeIn(res.data ?? res) };
  },

  reverseExpense: async (payload, ctx) => {
    const { id, reason } = payload || {};
    if (!id) throw e("expense id is required", "VALIDATION_ERROR");
    const res = await apiFetch(`/api/finance/expenses/${id}/reverse`, {
      method: "POST",
      body: { reason: reason || "" },
      ctx,
    });
    return { success: true, data: mapExpenseIn(res.data ?? res) };
  },

  reverseIncome: async (payload, ctx) => {
    const { id, reason } = payload || {};
    if (!id) throw e("income id is required", "VALIDATION_ERROR");
    const res = await apiFetch(`/api/finance/income/${id}/reverse`, {
      method: "POST",
      body: { reason: reason || "" },
      ctx,
    });
    return { success: true, data: mapIncomeIn(res.data ?? res) };
  },

  // ── Cash position (live calculator on cash-collection page) ──
  cashPosition: async (payload, ctx) => {
    const p = payload || {};
    const qs = new URLSearchParams();
    if (p.from) qs.set("from", p.from);
    if (p.to) qs.set("to", p.to);
    const path = qs.toString()
      ? `/api/cash/position?${qs}`
      : "/api/cash/position";
    const res = await apiFetch(path, { method: "GET", ctx });
    const d = res.data ?? res;
    // normalize a few UI-friendly aliases if backend uses different names
    return {
      success: true,
      data: {
        ...d,
        periodStart: d.periodStart,
        lastCollectionNo: d.lastCollectionNo || d.lastCollection?.number || "",
        onlinePayments: d.onlinePayments || {},
        onlineExpenseBreakdown: d.onlineExpenseBreakdown || d.onlineExpensesByMethod || {},
        outstandingByCustomer: (d.outstandingByCustomer || []).map((c) => ({
          customerId: String(c.customer || c.customerId || c._id || ""),
          name: c.name || "",
          balance: c.balance ?? 0,
        })),
        expectedCash: d.expectedCash ?? 0,
        openingCash: d.openingCash ?? 0,
        totalSales: d.totalSales ?? 0,
        cashReceived: d.cashReceived ?? 0,
        onlineTotal: d.onlineTotal ?? 0,
        prevBalancesReceived: d.prevBalancesReceived ?? 0,
        otherCashReceipts: d.otherCashReceipts ?? 0,
        riderHandovers: d.riderHandovers ?? 0,
        cashAdded: d.cashAdded ?? 0,
        cashExpenses: d.cashExpenses ?? 0,
        cashRefunds: d.cashRefunds ?? 0,
        cashRemoved: d.cashRemoved ?? 0,
        cashWithRiders: d.cashWithRiders ?? 0,
        outstandingTotal: d.outstandingTotal ?? 0,
        periodUnpaidSales: d.periodUnpaidSales ?? 0,
        previousOutstanding: d.previousOutstanding ?? 0,
        estimatedGrossProfit: d.estimatedGrossProfit ?? null,
        estimatedNetProfit: d.estimatedNetProfit ?? null,
      },
    };
  },

  // ── Finalize cash collection ──
  createCollection: async (payload, ctx) => {
    const p = payload || {};
    const body = {
      shift: p.shift || "",
      countedCash: Number(p.countedCash),
      amountToCollect: Number(p.amountToCollect ?? p.collected ?? 0),
      collectedBy: p.collectedBy || "",
      handedOverBy: p.handedOverBy || "",
      differenceReason: p.differenceReason || "",
      notes: p.notes || "",
      confirm: !!p.confirm,
    };
    const res = await apiFetch("/api/cash/collections", {
      method: "POST",
      body,
      ctx,
    });
    return { success: true, data: mapCashCollectionIn(res.data ?? res) };
  },

  reverseCollection: async (payload, ctx) => {
    const { id, reason } = payload || {};
    if (!id) throw e("collection id is required", "VALIDATION_ERROR");
    const res = await apiFetch(`/api/cash/collections/${id}/reverse`, {
      method: "POST",
      body: { reason: reason || "" },
      ctx,
    });
    return { success: true, data: mapCashCollectionIn(res.data ?? res) };
  },

  // ── Add / remove physical cash (not income/expense) ──
  cashMovement: async (payload, ctx) => {
    const p = payload || {};
    const type = p.type === "remove" ? "remove" : "add";
    const body = {
      type,
      amount: Number(p.amount || p.mvAmount) || 0,
      note: p.note || p.mvNote || "",
    };
    const res = await apiFetch("/api/cash/movements", {
      method: "POST",
      body,
      ctx,
    });
    return { success: true, data: mapCashMovementIn(res.data ?? res) };
  },

  // ── Dashboard ──
  // ── Dashboard ──
  dashboard: async (payload, ctx) => {
    const p = payload || {};
    const qs = new URLSearchParams();
    if (p.from) qs.set("from", p.from);
    if (p.to) qs.set("to", p.to);

    const path = qs.toString()
      ? `/api/dashboard?${qs}`
      : "/api/dashboard";

    const res = await apiFetch(path, { method: "GET", ctx });
    const raw = res.data ?? res;

    return {
      success: true,
      data: mapDashboardIn(raw),
    };
  },
  startOrderFromReservation: async (payload, ctx) => {
    const id =
      typeof payload === "string"
        ? payload
        : payload?.id || payload?.reservationId;

    if (!id) throw e("reservation id is required", "VALIDATION_ERROR");

    const res = await apiFetch(`/api/reservations/${id}/start-order`, {
      method: "POST",
      body: {},
      ctx,
    });

    return { success: true, data: mapOrderIn(res.data ?? res) };
  },

  // ── Notifications ──
  markNotifications: async (payload, ctx) => {
    const p = payload || {};

    // Mark ALL as read
    if (p.all === true) {
      const res = await apiFetch("/api/notifications/mark-all", {
        method: "POST",
        body: {},
        ctx,
      });
      return { success: true, data: res.data ?? res };
    }

    // Delete one notification
    if (p.remove === true || p.remove === 1) {
      const id = p.id;
      if (!id) throw e("notification id is required", "VALIDATION_ERROR");

      const res = await apiFetch(`/api/notifications/${id}`, {
        method: "DELETE",
        ctx,
      });
      return { success: true, data: res.data ?? res };
    }

    // Mark one as read
    const id = p.id;
    if (!id) throw e("notification id is required", "VALIDATION_ERROR");

    const res = await apiFetch(`/api/notifications/${id}/read`, {
      method: "PATCH",
      body: { read: true },
      ctx,
    });
    return { success: true, data: mapNotificationIn(res.data ?? res) };
  },

  refreshNotifications: async (_payload, ctx) => {
    // Optional – just forces a refresh / returns latest
    const res = await apiFetch("/api/notifications?limit=50&sort=-createdAt", {
      method: "GET",
      ctx,
    });
    const rows = Array.isArray(res.data) ? res.data : [];
    return {
      success: true,
      data: rows.map(mapNotificationIn),
    };
  },

  // ── Reports ──
  listReports: async (_payload, ctx) => {
    const res = await apiFetch("/api/reports", { method: "GET", ctx });
    // backend usually returns [{ type, name/label }, ...] or { data: [...] }
    const list = Array.isArray(res.data) ? res.data : Array.isArray(res) ? res : [];
    return {
      success: true,
      data: list.map((r) => ({
        type: r.type || r.key || r.id || "",
        name: r.name || r.label || r.title || r.type || "",
      })),
    };
  },

  report: async (payload, ctx) => {
    const p = payload || {};
    const type = p.type;
    if (!type) throw e("report type is required", "VALIDATION_ERROR");

    const qs = new URLSearchParams();
    if (p.from) qs.set("from", p.from);
    if (p.to) qs.set("to", p.to);
    // allow any extra filters the backend supports
    Object.entries(p).forEach(([k, v]) => {
      if (["type", "from", "to"].includes(k) || v == null || v === "") return;
      qs.set(k, String(v));
    });

    const path = qs.toString()
      ? `/api/reports/${type}?${qs}`
      : `/api/reports/${type}`;

    const res = await apiFetch(path, { method: "GET", ctx });
    const raw = res.data ?? res;

    return {
      success: true,
      data: mapReportIn(raw),
    };
  },

  // ── Salaries ──
  generateSalary: async (payload, ctx) => {
    const p = payload || {};
    const body = {
      employee: p.employeeId || p.employee || null,
      month: p.month,
      bonus: Number(p.bonus) || 0,
      deductions: Number(p.deductions) || 0,
      advanceAdj: Number(p.advanceAdj) || 0,
    };

    const res = await apiFetch("/api/salaries/generate", {
      method: "POST",
      body,
      ctx,
    });

    return {
      success: true,
      data: mapSalaryIn(res.data ?? res),
    };
  },

  paySalary: async (payload, ctx) => {
    const p = payload || {};
    // page sometimes sends employeeId + month, sometimes id of salary record
    const body = {
      employee: p.employeeId || p.employee || undefined,
      month: p.month || undefined,
      amount: Number(p.amount) || 0,
      method: p.method || "cash",
    };

    // Prefer salary id if available
    const salaryId = p.id || p.salaryId;
    const path = salaryId
      ? `/api/salaries/${salaryId}/pay`
      : "/api/salaries/pay";

    const res = await apiFetch(path, {
      method: "POST",
      body,
      ctx,
    });

    return {
      success: true,
      data: mapSalaryIn(res.data ?? res),
    };
  },

  giveAdvance: async (payload, ctx) => {
    const p = payload || {};
    const body = {
      employee: p.employeeId || p.employee || null,
      amount: Number(p.amount) || 0,
      method: p.method || "cash",
      notes: p.notes || "",
    };

    const res = await apiFetch("/api/advances", {
      method: "POST",
      body,
      ctx,
    });

    return {
      success: true,
      data: mapAdvanceIn(res.data ?? res),
    };
  },

  // ── Settings ──
  getSettings: async (_payload, ctx) => {
    const res = await apiFetch("/api/settings", {
      method: "GET",
      ctx,
    });
    return {
      success: true,
      data: mapSettingsIn(res.data ?? res),
    };
  },

  saveSettings: async (payload, ctx) => {
    const raw = mapSettingsOut(payload || {});
    const { logo, ...rest } = raw || {};

    // Backend: PATCH /api/settings + multer field "logo"
    let body;
    if (isFileLike(logo) || isDataUrl(logo)) {
      body = buildFormData(rest, { logo });
    } else {
      body = { ...rest };
      if (logo === null || logo === "") {
        body.removeLogo = true;
        body.logo = null;
      }
      // if logo is already a remote URL, omit it so backend keeps existing logo
    }

    const res = await apiFetch("/api/settings", {
      method: "PATCH",   // ← must be PATCH (backend has no PUT)
      body,
      ctx,
    });

    return {
      success: true,
      data: mapSettingsIn(res.data ?? res),
    };
  },

  exportBackup: async (_payload, ctx) => {
    const res = await apiFetch("/api/backup/export", {
      method: "GET",
      ctx,
    });
    // backend should return the full JSON backup
    return {
      success: true,
      data: res.data ?? res,
    };
  },

  importBackup: async (payload, ctx) => {
    const backup = payload?.backup ?? payload;
    if (!backup) throw e("backup data is required", "VALIDATION_ERROR");

    const res = await apiFetch("/api/backup/import", {
      method: "POST",
      body: { backup },
      ctx,
    });

    return {
      success: true,
      data: res.data ?? res,
    };
  },

  resetDemo: async (_payload, ctx) => {
    const res = await apiFetch("/api/demo/reset", {
      method: "POST",
      body: {},
      ctx,
    });
    return {
      success: true,
      data: res.data ?? res,
    };
  },

  // Optional – mostly used offline, but keep remote stub
  dbInfo: async (_payload, ctx) => {
    // Prefer local Dexie info; remote can return empty or server stats
    try {
      const res = await apiFetch("/api/system/db-info", {
        method: "GET",
        ctx,
      });
      return { success: true, data: res.data ?? res };
    } catch {
      // fallback so Settings page still works
      return {
        success: true,
        data: {
          lastSave: null,
          counts: {},
          pending: 0,
        },
      };
    }
  },
};


Object.assign(REMOTE_OPS, superAdminOps(apiFetch));
// ─────────────────────────────────────────────────
// Main adapter
// ─────────────────────────────────────────────────
// ─────────────────────────────────────────────────
// Main adapter – remote first, automatic IndexedDB fallback
// ─────────────────────────────────────────────────
export async function requestAdapter(args, ctx) {
  const op = args?.op;

  // Demo always local
  if (op === "demoLogin") {
    return handleLocal({ op: "demoLogin", payload: args.payload || {} }, ctx);
  }

  // Pure local mode (ENV.mode === "local")
  if (ENV.mode === "local") {
    if (op && AUTH_OPS.has(op)) {
      const localOp = op.startsWith("auth.") ? op.slice(5) : op;
      return handleLocal({ op: localOp, payload: args.payload || {} }, ctx);
    }
    return handleLocal(args, ctx);
  }

  // ── Fast path: already offline → go straight to IndexedDB (no remote attempt) ──
  if (
    ENV.mode === "remote" &&
    typeof navigator !== "undefined" &&
    !navigator.onLine
  ) {
    console.warn("[requestAdapter] Offline detected → using IndexedDB directly");

    // Auth restore while offline → use cached pos_session
    if (op === "restoreSession" || op === "auth.me") {
      try {
        const raw = localStorage.getItem("pos_session");
        const cached = raw ? JSON.parse(raw) : null;
        if (cached?.user) {
          return {
            data: {
              user: cached.user,
              token: cached.token || cached.user.token,
              permissions: cached.user.permissions || [],
            },
          };
        }
      } catch (_) { }
    }

    return handleLocal(args, ctx);
  }

  // ── From here we are in remote mode ──

  // Auth ops: try remote, fall back to local only for restoreSession / me
  // Auth ops: try remote, fall back to cached pos_session (then local)
  if (op && AUTH_OPS.has(op)) {
    try {
      return await handleRemoteAuth(op, args.payload, ctx);
    } catch (err) {
      if (
        (op === "restoreSession" || op === "auth.me") &&
        shouldFallbackToLocal(err)
      ) {
        console.warn("[requestAdapter] Auth remote failed → cached session", op);
        try {
          const raw = localStorage.getItem("pos_session");
          const cached = raw ? JSON.parse(raw) : null;
          if (cached?.user) {
            return {
              data: {
                user: cached.user,
                token: cached.token || cached.user.token,
                permissions: cached.user.permissions || [],
              },
            };
          }
        } catch (_) { }
        // last resort – pure local Dexie auth
        const localOp = op.startsWith("auth.") ? op.slice(5) : op;
        return handleLocal({ op: localOp, payload: args.payload || {} }, ctx);
      }
      throw err;
    }
  }

  // Special remote ops (saveOrder, dashboard, cashPosition, etc.)
  if (op && REMOTE_OPS[op]) {
    try {
      return await REMOTE_OPS[op](args.payload || {}, ctx);
    } catch (err) {
      if (shouldFallbackToLocal(err)) {
        console.warn("[requestAdapter] Remote op failed → local fallback", op);
        return handleLocal(args, ctx);
      }
      throw err;
    }
  }

  // Entity CRUD (list / get / create / update / remove)
  if (["list", "get", "create", "update", "remove"].includes(op)) {
    try {
      return await handleRemoteEntity(args, ctx);
    } catch (err) {
      if (shouldFallbackToLocal(err)) {
        console.warn(
          "[requestAdapter] Entity remote failed → local fallback",
          op,
          args.entity,
          err.message || err
        );
        return handleLocal(args, ctx);
      }
      throw err;
    }
  }

  // Anything else → local
  return handleLocal(args, ctx);
}