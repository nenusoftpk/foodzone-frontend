// Remote routes for the superAdmin.*, subscription.* and plans.* ops
const qs = (p = {}) => {
  const s = new URLSearchParams(Object.entries(p).filter(([, v]) => v !== undefined && v !== "")).toString();
  return s ? `?${s}` : "";
};
const SA = "/api/super-admin", SUB = "/api/subscriptions";

export function superAdminOps(apiFetch) {
  const call = (method, path, body) => (ctx) => apiFetch(path, { method, body, ctx, timeout: 30000 });
  const get = (path) => call("GET", path);
  const routes = {
    "superAdmin.stats": () => get(`${SA}/stats`),
    "superAdmin.businesses": (p) => get(`${SA}/businesses${qs(p)}`),
    "superAdmin.business": ({ id }) => get(`${SA}/businesses/${id}`),
    "superAdmin.updateBusiness": ({ id, ...b }) => call("PATCH", `${SA}/businesses/${id}`, b),
    "superAdmin.deleteBusiness": ({ id, ...b }) => call("DELETE", `${SA}/businesses/${id}`, b),
    "superAdmin.businessUsers": ({ businessId }) => get(`${SA}/businesses/${businessId}/users`),
    "superAdmin.resetPassword": ({ userId, password }) => call("PATCH", `${SA}/users/${userId}/reset-password`, { password }),
    "plans.list": () => get("/api/plans"),
    "plans.update": ({ id, ...b }) => call("PATCH", `/api/plans/${id}`, b),
    "subscription.me": () => get(`${SUB}/me`),
    "subscription.request": (p) => call("POST", `${SUB}/me/request`, p),
    "subscription.payments": (p) => get(`${SUB}/payments${qs(p)}`),
    "subscription.list": (p) => get(`${SUB}${qs(p)}`),
    "subscription.get": ({ businessId }) => get(`${SUB}/${businessId}`),
    "subscription.approvePayment": ({ paymentId }) => call("POST", `${SUB}/payments/${paymentId}/approve`, {}),
    "subscription.rejectPayment": ({ paymentId, reason }) => call("POST", `${SUB}/payments/${paymentId}/reject`, { reason }),
  };
  const actions = { extendTrial: ["PATCH", "extend-trial"], setTrial: ["PATCH", "set-trial"], extendPlan: ["PATCH", "extend-plan"], activate: ["POST", "activate"], suspend: ["POST", "suspend"], reactivate: ["POST", "reactivate"], cancel: ["POST", "cancel"] };
  Object.entries(actions).forEach(([op, [method, slug]]) => {
    routes[`subscription.${op}`] = ({ businessId, ...b }) => call(method, `${SUB}/${businessId}/${slug}`, b);
  });
  return Object.fromEntries(Object.entries(routes).map(([op, make]) => [op, (payload, ctx) => make(payload)(ctx)]));
}
