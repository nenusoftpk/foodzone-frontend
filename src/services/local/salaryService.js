import { getDb } from "@/offline/db";
import { nowIso } from "@/offline/idManager";
import { err, stamp, need, nextNo } from "./common";
import { monthKey } from "@/utils/dates";
import { queueOperation } from "@/offline/outbox";
const OK_ATT = ["present", "late", "half_day"];
export async function generateSalary(ctx, { employeeId, month, bonus = 0, deductions = 0, advanceAdj = 0 }) {
  const db = getDb(), bid = ctx.businessId;
  need(ctx, "salary.pay");

  const rec = await db.transaction("rw", [db.salaries, db.employees, db.attendance, db.advances], async () => {
    const e = await db.employees.get(employeeId); if (!e) throw err("Employee not found.", "NOT_FOUND");
    const existing = (await db.salaries.where("businessId").equals(bid).toArray()).find((s) => s.employeeId === employeeId && s.month === month);
    const att = (await db.attendance.where("businessId").equals(bid).toArray()).filter((a) => a.employeeId === employeeId && a.date.startsWith(month) && (a.approved !== false));
    const days = att.filter((a) => OK_ATT.includes(a.status)).reduce((s, a) => s + (a.status === "half_day" ? 0.5 : 1), 0);
    const absent = att.filter((a) => a.status === "absent").length;
    const ot = att.reduce((s, a) => s + (a.overtimeHours || 0), 0);
    let basic = e.basicSalary || 0, auto = 0;
    if (e.salaryType === "daily") basic = (e.basicSalary || 0) * days;
    if (e.salaryType === "hourly") basic = (e.basicSalary || 0) * days * 8;
    if (e.salaryType === "monthly") auto = Math.round(((e.basicSalary || 0) / 30) * absent);
    const hourly = e.salaryType === "monthly" ? (e.basicSalary || 0) / 30 / 8 : e.salaryType === "daily" ? (e.basicSalary || 0) / 8 : e.basicSalary || 0;
    const overtime = Math.round(ot * hourly * 1.5);
    const ded = Math.round(deductions) + auto;
    const payable = Math.max(0, Math.round(basic + overtime + bonus - ded - advanceAdj));
    const rec = {
      ...(existing || stamp(ctx, { employeeId, employeeName: e.name, month, paid: 0, payments: [] })),
      basic: Math.round(basic),
      attendanceDays: days,
      overtime,
      bonus: Math.round(bonus),
      deductions: ded,
      advanceAdj: Math.round(advanceAdj),
      payable,
      updatedAt: nowIso(),
    };
    rec.status = rec.paid >= payable && payable > 0 ? "paid" : rec.paid > 0 ? "partial" : "unpaid";
    await db.salaries.put(rec);
    return rec;
  });

  await queueOperation(bid, "salaries", "generateSalary", rec.id, {
    employeeId,
    month,
    bonus,
    deductions,
    advanceAdj,
  });

  return rec;
}
export async function paySalary(ctx, { employeeId, month, amount, method, date, notes }) {
  const db = getDb(), bid = ctx.businessId;
  need(ctx, "salary.pay");
  amount = Math.round(amount);

  const exp = await db.transaction("rw", [db.salaries, db.expenses, db.financeCategories, db.meta, db.employees], async () => {
    const s = (await db.salaries.where("businessId").equals(bid).toArray()).find((x) => x.employeeId === employeeId && x.month === month);
    if (!s) throw err("Generate the salary for this month first.", "VALIDATION_ERROR");
    const remaining = s.payable - s.paid;
    if (!(amount > 0) || amount > remaining) throw err(`Payment must be between 1 and the remaining salary (${remaining}).`, "VALIDATION_ERROR");
    const cat = (await db.financeCategories.where("businessId").equals(bid).toArray()).find((c) => c.classification === "salary_payment");
    const exp = stamp(ctx, {
      number: await nextNo(db, bid, "expenses", "EXP-", 1001),
      categoryId: cat?.id,
      categoryName: cat?.name || "Employee Salary",
      classification: "salary_payment",
      date: date || nowIso(),
      amount,
      method,
      description: `Salary ${month} — ${s.employeeName}`,
      employeeId,
      employeeName: s.employeeName,
      paidBy: ctx.user?.name,
      notes: notes || "",
      salaryId: s.id,
    });
    await db.expenses.add(exp);
    const paid = s.paid + amount;
    await db.salaries.put({
      ...s,
      paid,
      status: paid >= s.payable ? "paid" : "partial",
      payments: [...(s.payments || []), { expenseId: exp.id, amount, method, at: exp.date }],
      updatedAt: nowIso(),
    });
    return exp;
  });

  await queueOperation(bid, "salaries", "paySalary", exp.id, {
    employeeId,
    month,
    amount,
    method,
    date,
    notes,
  });

  return exp;
}
export async function giveAdvance(ctx, { employeeId, amount, method, date, notes }) {
  const db = getDb(), bid = ctx.businessId;
  need(ctx, "salary.advance");
  amount = Math.round(amount);
  if (!(amount > 0)) throw err("Enter a valid advance amount.", "VALIDATION_ERROR");

  const adv = await db.transaction("rw", [db.advances, db.expenses, db.financeCategories, db.meta, db.employees], async () => {
    const e = await db.employees.get(employeeId); if (!e) throw err("Employee not found.", "NOT_FOUND");
    const cat = (await db.financeCategories.where("businessId").equals(bid).toArray()).find((c) => c.classification === "employee_advance");
    const exp = stamp(ctx, {
      number: await nextNo(db, bid, "expenses", "EXP-", 1001),
      categoryId: cat?.id,
      categoryName: cat?.name || "Employee Advance",
      classification: "employee_advance",
      date: date || nowIso(),
      amount,
      method,
      description: `Advance — ${e.name}`,
      employeeId,
      employeeName: e.name,
      paidBy: ctx.user?.name,
      notes: notes || "",
    });
    await db.expenses.add(exp);
    const adv = stamp(ctx, {
      employeeId,
      employeeName: e.name,
      amount,
      method,
      date: exp.date,
      notes: notes || "",
      expenseId: exp.id,
      recovered: 0,
    });
    await db.advances.add(adv);
    return adv;
  });

  await queueOperation(bid, "advances", "giveAdvance", adv.id, {
    employeeId,
    amount,
    method,
    date,
    notes,
  });

  return adv;
}
export const currentMonth = () => monthKey();
