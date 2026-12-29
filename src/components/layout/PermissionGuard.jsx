"use client";
import Link from "next/link";
import { ShieldOff } from "lucide-react";
import { usePermission } from "@/hooks/usePermission";
import { ALL_NAV } from "@/constants/navigation";
export function AccessDenied() {
  const { can } = usePermission(); const first = ALL_NAV.find((i) => can(i.perm));
  return <div className="grid min-h-[60vh] place-items-center"><div className="card max-w-md p-8 text-center"><ShieldOff className="mx-auto text-danger" size={40} /><h2 className="mt-3 text-xl font-bold">Access Denied</h2><p className="mt-1 text-muted">You do not have permission to open this page. Ask the administrator to grant access.</p>{first && <Link href={first.href} className="btn btn-primary mt-4">Go to {first.label}</Link>}</div></div>;
}
// Frontend permissions demonstrate behaviour only; a real backend must enforce them again.
export default function PermissionGuard({ perm, anyOf, fallback = null, children }) {
  const { can, canAny } = usePermission(); const ok = anyOf ? canAny(anyOf) : !perm || can(perm);
  return ok ? children : fallback;
}
