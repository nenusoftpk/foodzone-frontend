import { getDb } from "@/offline/db";
import { uid, nowIso } from "@/offline/idManager";
import { hashPassword, saveSession, clearSession } from "@/offline/offlineAuth";
import { err } from "./common";
import {  initBusinessDefaults } from "@/fakeData/seed";
import { DEMO_BUSINESS_ID } from "@/config/appConfig";
import { ALL_PERMISSIONS } from "@/constants/permissions";

const pub = (u, biz) => ({ id: u.id, name: u.name, email: u.email, role: u.role, designation: u.designation || "", mobile: u.mobile || "", permissions: u.role === "admin" ? ALL_PERMISSIONS : u.permissions || [], businessId: u.businessId, businessName: biz?.name || "", photo: u.photo || null, assignedTableIds: u.assignedTableIds || [], assignedFloorIds: u.assignedFloorIds || [], demo: !!biz?.demo });
async function findByEmail(db, email) {
  const e = email.trim().toLowerCase();
  return (await db.users.where("email").equals(e).first()) || (await db.employees.where("email").equals(e).first());
}
async function finish(db, u, remember) { const biz = await db.businesses.get(u.businessId); saveSession(u.id, remember); return { user: pub(u, biz) }; }
export async function login({ email, password, remember }) {
  const db = getDb(); if (!email || !password) throw err("Enter your email and password.", "VALIDATION_ERROR");
  // await ensureDemoSeed();
  const u = await findByEmail(db, email);
  if (!u || u.passwordHash !== (await hashPassword(password))) throw err("Invalid email or password.", "INVALID_CREDENTIALS");
  if (u.role === "employee" && u.status !== "active") throw err("This account is disabled. Contact the administrator.", "ACCOUNT_DISABLED");
  return finish(db, u, remember);
}
export async function demoLogin() {
  throw err("Demo mode is disabled.", "DEMO_DISABLED");
}
export async function restoreSession() {
  const db = getDb(); const { readSession } = await import("@/offline/offlineAuth"); const s = readSession(); if (!s) return { user: null };
  const u = (await db.users.get(s.userId)) || (await db.employees.get(s.userId));
  if (!u || (u.role === "employee" && u.status !== "active")) { clearSession(); return { user: null }; }
  return { user: pub(u, await db.businesses.get(u.businessId)) };
}
export async function logout() { clearSession(); return { ok: true }; }
export async function signup(f) {
  const db = getDb(); const email = f.email.trim().toLowerCase();
  if (await findByEmail(db, email)) throw err("An account with this email already exists.", "VALIDATION_ERROR");
  const bid = uid(), uidv = uid();
  await db.transaction("rw", [db.businesses, db.users, db.settings, db.financeCategories, db.shifts], async () => {
    await db.businesses.add({ id: bid, name: f.restaurantName.trim(), demo: false, createdAt: nowIso() });
    await db.users.add({ id: uidv, businessId: bid, email, passwordHash: await hashPassword(f.password), name: f.ownerName.trim(), role: "admin", designation: "Owner", mobile: f.mobile, status: "active" });
    await initBusinessDefaults(db, bid, { name: f.restaurantName.trim(), address: f.address, phone: f.mobile, email });
  });
  return finish(db, await db.users.get(uidv), true);
}
export async function changePassword({ userId, current, next }) {
  const db = getDb(); const store = (await db.users.get(userId)) ? db.users : db.employees; const u = await store.get(userId);
  if (u.passwordHash !== (await hashPassword(current))) throw err("Current password is incorrect.", "VALIDATION_ERROR");
  await store.put({ ...u, passwordHash: await hashPassword(next) }); return { ok: true };
}
export async function updateProfile({ userId, name, mobile, photo }) {
  const db = getDb(); const store = (await db.users.get(userId)) ? db.users : db.employees; const u = await store.get(userId);
  await store.put({ ...u, name: name ?? u.name, mobile: mobile ?? u.mobile, photo: photo !== undefined ? photo : u.photo }); return { user: pub(await store.get(userId), await db.businesses.get(u.businessId)) };
}
