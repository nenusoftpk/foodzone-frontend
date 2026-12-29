
"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useSelector } from "react-redux";

import Sidebar from "@/components/layout/Sidebar";
import Header from "@/components/layout/Header";
import { AccessDenied } from "@/components/layout/PermissionGuard";
import { permForPath } from "@/constants/navigation";
import { hasPermission } from "@/utils/permissions";
import { LoadingBlock } from "@/components/common";

export default function DashboardLayout({ children }) {
  const [mounted, setMounted] = useState(false);

  const { user, ready } = useSelector((s) => s.auth);
  const router = useRouter();
  const path = usePathname();

  const wrongArea = user?.role === "super_admin" && path !== "/profile";

  useEffect(() => {
    if (mounted && ready && wrongArea) router.replace("/superadmin/users");
  }, [mounted, ready, wrongArea, router]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (mounted && ready && !user) {
      router.replace("/login");
    }
  }, [mounted, ready, user, router]);

  // Same initial HTML on server and client
  if (!mounted || !ready || !user || wrongArea) {
    return (
      <div className="grid min-h-screen place-items-center">
        <LoadingBlock text="Opening Restaurant POS…" />
      </div>
    );
  }

  const perm = permForPath(path);
  const allowed = !perm || hasPermission(user, perm);

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header />

        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-5">
          {allowed ? children : <AccessDenied />}
        </main>
      </div>
    </div>
  );
}
