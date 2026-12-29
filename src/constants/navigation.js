import { LayoutDashboard, ShoppingCart, ClipboardList, Layers, Armchair, CalendarClock, Bike, ChefHat, Tags, UtensilsCrossed, Boxes, Truck, PackagePlus, Users, UserCog, Clock, CalendarCheck, Wallet, Banknote, FolderTree, BarChart3, Bell, Settings } from "lucide-react";
export const NAV_GROUPS = [
  { title: "Main", items: [
    { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard, perm: "dashboard.view" },
    { label: "POS", href: "/pos", icon: ShoppingCart, perm: "pos.view" },
    { label: "Orders", href: "/orders", icon: ClipboardList, perm: "orders.view" } ] },
  { title: "Restaurant", items: [
    { label: "Floors", href: "/floors", icon: Layers, perm: "floors.view" },
    { label: "Tables", href: "/tables", icon: Armchair, perm: "tables.view" },
    { label: "Reservations", href: "/reservations", icon: CalendarClock, perm: "reservations.view" },
    { label: "Delivery", href: "/delivery", icon: Bike, perm: "delivery.view" },
    { label: "Kitchen", href: "/kitchen", icon: ChefHat, perm: "kitchen.view" } ] },
  { title: "Menu", items: [
    { label: "Categories", href: "/categories", icon: Tags, perm: "categories.view" },
    { label: "Menu & Items", href: "/menu-items", icon: UtensilsCrossed, perm: "menuItems.view" } ] },
  { title: "Stock", items: [
    { label: "Inventory", href: "/inventory", icon: Boxes, perm: "inventory.view" },
    { label: "Suppliers", href: "/suppliers", icon: Truck, perm: "suppliers.view" },
    { label: "Purchases", href: "/purchases", icon: PackagePlus, perm: "purchases.view" } ] },
  { title: "People", items: [
    { label: "Customers", href: "/customers", icon: Users, perm: "customers.view" },
    { label: "Employees", href: "/employees", icon: UserCog, perm: "employees.view" },
    { label: "Shifts", href: "/shifts", icon: Clock, perm: "shifts.view" },
    { label: "Attendance", href: "/attendance", icon: CalendarCheck, perm: "attendance.view" },
    { label: "Salaries", href: "/salaries", icon: Wallet, perm: "salary.view" } ] },
  { title: "Finance", items: [
    { label: "Income & Expenses", href: "/income-expenses", icon: Wallet, perm: "finance.view", exact: true },
    { label: "Cash Collection", href: "/income-expenses/cash-collection", icon: Banknote, perm: "cashCollection.view" },
    { label: "Finance Categories", href: "/income-expenses/categories", icon: FolderTree, perm: "finance.view" } ] },
  { title: "Other", items: [
    { label: "Reports", href: "/reports", icon: BarChart3, perm: "reports.view" },
    { label: "Notifications", href: "/notifications", icon: Bell, perm: "notifications.view" },
    { label: "Settings", href: "/settings", icon: Settings, perm: "settings.view" } ] },
];
export const ALL_NAV = NAV_GROUPS.flatMap((g) => g.items);
export function permForPath(path) {
  const hit = [...ALL_NAV].sort((a, b) => b.href.length - a.href.length).find((i) => path === i.href || path.startsWith(i.href + "/"));
  return hit?.perm || null;
}
