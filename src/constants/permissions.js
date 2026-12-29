const mod = (m, extra = []) => [`${m}.view`, `${m}.create`, `${m}.update`, ...extra.map((e) => `${m}.${e}`)];
export const PERMISSION_GROUPS = {
  Dashboard: ["dashboard.view", "dashboard.finance.view"],
  POS: ["pos.view", "pos.create", "pos.discount", "pos.changePrice", "pos.completeOrder"],
  Orders: ["orders.view", "orders.update", "orders.cancel", "orders.refund", "orders.print"],
  Floors: mod("floors"), Tables: mod("tables", ["assign", "transfer", "merge"]), Reservations: mod("reservations"),
  Kitchen: ["kitchen.view", "kitchen.update"], Delivery: ["delivery.view", "delivery.assign", "delivery.update"],
  Categories: mod("categories"), "Menu Items": mod("menuItems", ["viewCost"]), Inventory: mod("inventory"),
  Suppliers: mod("suppliers"), Purchases: mod("purchases"),
  Customers: mod("customers", ["receivePayment"]), Employees: mod("employees", ["permissions"]),
  Shifts: mod("shifts"), Attendance: mod("attendance"), Salaries: ["salary.view", "salary.pay", "salary.advance"],
  Finance: ["finance.view", "finance.viewProfit", "finance.addIncome", "finance.addExpense"],
  "Cash Collection": ["cashCollection.view", "cashCollection.create"],
  Reports: ["reports.view", "reports.export"], Notifications: ["notifications.view"], Settings: ["settings.view", "settings.update"],
};
export const ALL_PERMISSIONS = Object.values(PERMISSION_GROUPS).flat();
const pick = (...prefixes) => ALL_PERMISSIONS.filter((p) => prefixes.some((x) => p === x || p.startsWith(x + ".")));
export const DESIGNATIONS = ["Manager", "Cashier", "Waiter", "Chef", "Kitchen Staff", "Delivery Rider", "Cleaner", "Accountant"];
export const ROLE_PRESETS = {
  Manager: ALL_PERMISSIONS.filter((p) => !["settings.update", "employees.permissions", "salary.pay"].includes(p)),
  Cashier: ["dashboard.view", "pos.view", "pos.create", "pos.completeOrder", "orders.view", "orders.update", "orders.print", "tables.view", "tables.update", "customers.view", "customers.create", "customers.receivePayment", "kitchen.view", "delivery.view", "notifications.view", "reservations.view"],
  Waiter: ["pos.view", "pos.create", "orders.view", "orders.print", "tables.view", "tables.assign", "kitchen.view", "notifications.view", "customers.view", "customers.create"],
  Chef: ["kitchen.view", "kitchen.update", "notifications.view"],
  "Kitchen Staff": ["kitchen.view", "kitchen.update", "notifications.view"],
  "Delivery Rider": ["delivery.view", "delivery.update", "notifications.view"],
  Cleaner: ["tables.view", "tables.update"],
  Accountant: pick("dashboard", "finance", "salary", "cashCollection", "reports", "customers.view", "suppliers", "purchases", "orders.view", "notifications"),
};
