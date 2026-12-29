"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useDispatch, useSelector } from "react-redux";
import { Menu } from "lucide-react";
import Sidebar from "@/components/layout/Sidebar";
import { LoadingBlock } from "@/components/common";
import { setMobileOpen } from "@/redux/slices/uiSlice";

export default function SuperAdminLayout({ children }) {
  const { user, ready } = useSelector((s) => s.auth);
  const dispatch = useDispatch();
  const router = useRouter();
  const allowed = user?.role === "super_admin";

  useEffect(() => {
    if (ready && !allowed) router.replace(user ? "/dashboard" : "/login");
  }, [ready, user, allowed, router]);

  if (!ready || !allowed) {
    return <div className="grid min-h-screen place-items-center"><LoadingBlock text="Opening Super Admin…" /></div>;
  }

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <button type="button" aria-label="Open menu" className="self-start p-3 lg:hidden" onClick={() => dispatch(setMobileOpen(true))}><Menu size={22} /></button>
        <main className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-5">{children}</main>
      </div>
    </div>
  );
}