export const hasPermission = (user, p) => !!user && (user.role === "admin" || (user.permissions || []).includes(p));
export const hasAnyPermission = (user, ps = []) => ps.length === 0 || ps.some((p) => hasPermission(user, p));
export const hasAllPermissions = (user, ps = []) => ps.every((p) => hasPermission(user, p));
