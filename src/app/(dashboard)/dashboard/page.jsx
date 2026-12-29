"use client";

import Link from "next/link";
import {
  ShoppingCart,
  Coins,
  UtensilsCrossed,
  ShoppingBag,
  Bike,
  Armchair,
  Wallet,
  TrendingUp,
  TrendingDown,
  HandCoins,
  Users,
  UserCheck,
  ChefHat,
  CalendarClock,
  Receipt,
  Layers,
  UserPlus,
  BarChart3,
  RefreshCw,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { useGetDashboardQuery } from "@/redux/api/hooks";
import {
  PageHeader,
  StatusBadge,
  LoadingBlock,
  ErrorState,
  SectionHeader,
  Button,
} from "@/components/common";
import StatCard from "@/components/cards/StatCard";
import { DateFilter } from "@/components/filters/Filters";
import { useDateFilters } from "@/hooks/useDateFilters";
import { usePermission } from "@/hooks/usePermission";
import { formatMoney } from "@/utils/currency";
import { typeLabel } from "@/constants/statuses";
import { errMsg } from "@/utils/apiError";
import { cn } from "@/utils/cn";

const COLORS = ["#FFC400", "#2563EB", "#EC4899"];

export default function Dashboard() {
  const { user, can } = usePermission();
  const df = useDateFilters("today");

  const {
    data,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useGetDashboardQuery(df.range, {
    pollingInterval: 30_000, // live updates every 30s
  });

  // ── Loading & Error states ──────────────────────────────
  if (isLoading) return <LoadingBlock />;
  if (error) {
    return (
      <ErrorState
        message={errMsg(error)}
        onRetry={refetch}
      />
    );
  }

  const x = data?.data || {};
  const c = x.counts || {};
  const f = x.fin || null;

  // Quick actions – filtered by permission
  const quick = [
    ["Take Order", "/pos", ShoppingCart, "bg-yellow-100 text-yellow-800", "pos.view"],
    ["Add Table", "/tables", Armchair, "bg-blue-100 text-blue-800", "tables.create"],
    ["Add Menu Item", "/menu-items", UtensilsCrossed, "bg-purple-100 text-purple-800", "menuItems.create"],
    ["Manage Floors", "/floors", Layers, "bg-green-100 text-green-800", "floors.view"],
    ["Add Employee", "/employees", UserPlus, "bg-pink-100 text-pink-800", "employees.create"],
    ["Add Expense", "/income-expenses", Receipt, "bg-orange-100 text-orange-800", "finance.addExpense"],
    ["View Reports", "/reports", BarChart3, "bg-cyan-100 text-cyan-800", "reports.view"],
  ].filter((q) => can(q[4]));

  return (
    <div className="space-y-6">
      {/* Header */}
      <PageHeader
        title={`Welcome back, ${user?.name?.split(" ")[0] || "Owner"}!`}
        subtitle="Here's what's happening at your restaurant right now."
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              icon={RefreshCw}
              loading={isFetching}
              onClick={() => refetch()}
              title="Refresh data"
            />
            <DateFilter state={df.state} setState={df.setState} />
          </div>
        }
      />

      {/* ── Top Stats ─────────────────────────────────────── */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <StatCard label="Total Orders" value={c.orders ?? 0} icon={ShoppingCart} tone="green" />
        <StatCard label="Dine-In Sales" value={formatMoney(c.dineIn ?? 0)} icon={UtensilsCrossed} tone="orange" />
        <StatCard label="Takeaway Sales" value={formatMoney(c.takeaway ?? 0)} icon={ShoppingBag} tone="pink" />
        <StatCard label="Delivery Sales" value={formatMoney(c.delivery ?? 0)} icon={Bike} tone="blue" />
        <StatCard
          label="Active Tables"
          value={`${c.activeTables ?? 0} / ${c.totalTables ?? 0}`}
          sub="live status"
          icon={Armchair}
          tone="teal"
        />

        {f && (
          <>
            <StatCard label="Total Sales" value={formatMoney(f.totalSales ?? 0)} icon={Coins} tone="purple" />
            <StatCard label="Total Received" value={formatMoney(f.totalReceived ?? 0)} icon={HandCoins} tone="green" />
            <StatCard
              label="Outstanding Balance"
              value={formatMoney(f.outstanding ?? 0)}
              sub="all customers"
              icon={Wallet}
              tone="orange"
            />
            <StatCard label="Total Expenses" value={formatMoney(f.expenses ?? 0)} icon={TrendingDown} tone="red" />
            {f.netProfit != null && (
              <StatCard
                label="Est. Net Profit"
                value={formatMoney(f.netProfit)}
                icon={TrendingUp}
                tone={f.netProfit < 0 ? "red" : "green"}
              />
            )}
          </>
        )}
      </div>

      {/* ── Charts Row ────────────────────────────────────── */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Sales Overview */}
        <div className="card min-w-0 p-4 lg:col-span-2">
          <SectionHeader title="Sales Overview" />
          {x.salesSeries?.length > 0 ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={x.salesSeries}>
                  <defs>
                    <linearGradient id="salesGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#FFC400" stopOpacity={0.45} />
                      <stop offset="95%" stopColor="#FFC400" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="label" fontSize={11} tickLine={false} />
                  <YAxis fontSize={11} width={52} tickLine={false} />
                  <Tooltip formatter={(v) => formatMoney(v)} />
                  <Area
                    type="monotone"
                    dataKey="sales"
                    stroke="#EAB308"
                    fill="url(#salesGrad)"
                    strokeWidth={2.5}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="py-16 text-center text-sm text-muted">No completed sales in this period.</p>
          )}
        </div>

        {/* Order Types */}
        <div className="card min-w-0 p-4">
          <SectionHeader title="Order Types" />
          <div className="h-64">
            {x.types?.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={x.types}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={3}
                  >
                    {x.types.map((_, i) => (
                      <Cell key={i} fill={COLORS[i % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend verticalAlign="bottom" height={36} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <p className="flex h-full items-center justify-center text-sm text-muted">No orders yet</p>
            )}
          </div>
          <p className="-mt-1 text-center text-[12px] text-muted">{c.orders ?? 0} total orders</p>
        </div>
      </div>

      {/* Income vs Expenses */}
      {x.incomeExpense?.length > 0 && (
        <div className="card min-w-0 p-4">
          <SectionHeader title="Income vs Expenses (daily)" />
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={x.incomeExpense}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="label" fontSize={11} tickLine={false} />
                <YAxis fontSize={11} width={52} tickLine={false} />
                <Tooltip formatter={(v) => formatMoney(v)} />
                <Legend />
                <Bar dataKey="income" name="Income" fill="#16A34A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="expenses" name="Expenses" fill="#DC2626" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* ── Bottom Grid ───────────────────────────────────── */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Recent Orders */}
        <div className="card min-w-0 p-4">
          <SectionHeader
            title="Recent Orders"
            right={
              <Link href="/orders" className="text-[13px] font-medium text-warning hover:underline">
                View all →
              </Link>
            }
          />
          <div className="space-y-1">
            {x.recent?.length > 0 ? (
              x.recent.map((o) => (
                <Link
                  key={o.id}
                  href={`/orders/${o.id}`}
                  className="flex items-center justify-between gap-2 rounded-lg px-2 py-2 transition hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <div className="font-semibold">{o.orderNo}</div>
                    <div className="truncate text-[12px] text-muted">
                      {typeLabel(o.type)}
                      {o.table && ` · ${o.table}`}
                      {o.customer && ` · ${o.customer}`}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-medium">{formatMoney(o.total)}</div>
                    <StatusBadge status={o.status} />
                  </div>
                </Link>
              ))
            ) : (
              <p className="py-8 text-center text-sm text-muted">No recent orders</p>
            )}
          </div>
        </div>

        {/* Top Selling Items */}
        <div className="card min-w-0 p-4">
          <SectionHeader title="Top Selling Items" />
          {x.top?.length > 0 ? (
            <div className="space-y-0">
              {x.top.map((t, i) => (
                <div
                  key={t.itemId || i}
                  className="flex items-center gap-3 border-b border-border py-2.5 last:border-0"
                >
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary-light text-sm font-bold">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{t.name}</div>
                    <div className="text-[12px] text-muted">{t.qty} sold</div>
                  </div>
                  <b className="text-sm">{formatMoney(t.amount)}</b>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-8 text-center text-sm text-muted">No sales yet</p>
          )}
        </div>

        {/* Right column */}
        <div className="space-y-4">
          {/* Floor Status */}
          <div className="card p-4">
            <SectionHeader title="Table & Floor Status" />
            {x.floorStatus?.length > 0 ? (
              x.floorStatus.map((fl) => (
                <div
                  key={fl.id}
                  className="mb-2 flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5 last:mb-0"
                >
                  <div>
                    <div className="font-semibold">{fl.name}</div>
                    <div className="text-[12px] text-muted">{fl.total} tables</div>
                  </div>
                  <div className="text-right text-[12px] leading-relaxed">
                    <span className="text-success">{fl.available} free</span>
                    <span className="mx-1 text-muted">·</span>
                    <span className="text-danger">{fl.occupied} busy</span>
                    <span className="mx-1 text-muted">·</span>
                    <span className="text-purple-600">{fl.reserved} reserved</span>
                  </div>
                </div>
              ))
            ) : (
              <p className="py-6 text-center text-sm text-muted">No floors configured</p>
            )}
          </div>

          {/* Quick Actions */}
          {quick.length > 0 && (
            <div className="card p-4">
              <SectionHeader title="Quick Actions" />
              <div className="grid grid-cols-3 gap-2">
                {quick.map(([label, href, Icon, bg]) => (
                  <Link
                    key={label}
                    href={href}
                    className={cn(
                      "flex flex-col items-center gap-1.5 rounded-xl p-3 text-center text-[12px] font-semibold transition hover:scale-[1.03] hover:shadow-sm",
                      bg
                    )}
                  >
                    <Icon size={20} />
                    {label}
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Bottom Stats ──────────────────────────────────── */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Total Employees" value={c.employees ?? 0} icon={Users} tone="blue" />
        <StatCard label="On Duty" value={c.onDuty ?? 0} icon={UserCheck} tone="green" />
        <StatCard label="Kitchen Orders" value={c.kitchen ?? 0} icon={ChefHat} tone="orange" />
        <StatCard label="Delivery Orders" value={c.deliveries ?? 0} icon={Bike} tone="purple" />
        <StatCard label="Reservations" value={c.reservations ?? 0} icon={CalendarClock} tone="pink" />
        {f && (
          <StatCard
            label="Today's Expenses"
            value={formatMoney(c.todayExpenses ?? 0)}
            icon={Receipt}
            tone="red"
          />
        )}
      </div>
    </div>
  );
}