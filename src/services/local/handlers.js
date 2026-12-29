import { listEntity, getEntity, createEntity, updateEntity, removeEntity } from "./engine";
import * as orders from "./orderService";
import * as kitchen from "./kitchenService";
import * as tables from "./tableService";
import * as customers from "./customerService";
import * as delivery from "./deliveryService";
import * as salary from "./salaryService";
import * as inventory from "./inventoryService";
import * as finance from "./financeService";
import * as cash from "./cashCollectionService";
import * as settings from "./settingsService";
import * as auth from "./authService";
import { getDb } from "@/offline/db";
import { friendlyDbError } from "@/offline/db";
import { err } from "./common";

const ok = (data) => ({ success: true, data });
const OPS = {
  saveOrder: orders.saveOrder, addPayment: orders.addPayment, completeOrder: orders.completeOrder, cancelOrder: orders.cancelOrder, refundOrder: orders.refundOrder,
  updateKot: kitchen.updateKotItems, tableAction: tables.tableAction, receiveCustomerPayment: customers.receiveCustomerPayment,
  updateDelivery: delivery.updateDelivery, riderHandover: delivery.riderHandover, cashMovement: delivery.cashMovement,
  generateSalary: salary.generateSalary, paySalary: salary.paySalary, giveAdvance: salary.giveAdvance,
  stockOp: inventory.stockOp, createPurchase: inventory.createPurchase, paySupplier: inventory.paySupplier,
  financeSummary: finance.financeSummary, financeTables: finance.financeTables, createExpense: finance.createExpense, createIncome: finance.createIncome, dashboard: finance.dashboard, report: finance.report,
  cashPosition: cash.cashPosition, createCollection: cash.createCollection, reverseCollection: cash.reverseCollection,
  getSettings: settings.getSettingsOp, saveSettings: settings.saveSettings, refreshNotifications: settings.refreshNotifications, markNotifications: settings.markNotifications, globalSearch: settings.globalSearch,
  exportBackup: settings.exportBackup, importBackup: settings.importBackup, resetDemo: settings.resetDemoData, dbInfo: settings.dbInfo,
};
const PUBLIC = { login: auth.login, demoLogin: auth.demoLogin, signup: auth.signup, restoreSession: auth.restoreSession, logout: auth.logout, changePassword: auth.changePassword, updateProfile: auth.updateProfile };

export async function handleLocal(args, ctx) {
  const { op } = args;
  try {
    if (PUBLIC[op]) return ok(await PUBLIC[op](args.payload || {}));
    if (!ctx.user) throw err("Please sign in.", "UNAUTHENTICATED");
    const c = {
      businessId: String(
        ctx.user?.businessId ||
        ctx.user?.business?._id ||
        ctx.user?.business ||
        ""
      ),
      user: ctx.user,
    };
    if (!c.businessId) throw err("Please sign in.", "UNAUTHENTICATED");
    switch (op) {
      case "list": return await listEntity(c, args.entity, args.params || {});
      case "get": return await getEntity(c, args.entity, args.id);
      case "create": return await createEntity(c, args.entity, args.data);
      case "update": return await updateEntity(c, args.entity, args.id, args.data);
      case "remove": return await removeEntity(c, args.entity, args.id);
      default:
        if (!OPS[op]) {
          throw err(`Unknown operation: ${op}`);
        }

        // Kitchen service requires db, context and payload.
        if (op === "updateKot") {
          return ok(
            await kitchen.updateKotItems(
              getDb(),
              c,
              args.payload || {}
            )
          );
        }

        return ok(
          await OPS[op](c, args.payload || {})
        );
    }
  } catch (e) { if (e.code) throw e; throw Object.assign(new Error(friendlyDbError(e)), { code: "LOCAL_DB_ERROR" }); }
}
