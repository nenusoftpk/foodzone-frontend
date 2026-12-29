"use client";
import { useSelector } from "react-redux";
import { hasPermission, hasAnyPermission, hasAllPermissions } from "@/utils/permissions";
export function usePermission() {
  const user = useSelector((s) => s.auth.user);
  return { user, can: (p) => hasPermission(user, p), canAny: (ps) => hasAnyPermission(user, ps), canAll: (ps) => hasAllPermissions(user, ps) };
}
