"use client";
import { useEffect } from "react";
import { X } from "lucide-react";
import { cn } from "@/utils/cn";
import { Button } from "@/components/common";
export default function AppModal({ open, onClose, title, children, footer, size = "md" }) {
  useEffect(() => { if (!open) return; const k = (e) => e.key === "Escape" && onClose?.(); document.addEventListener("keydown", k); const o = document.body.style.overflow; document.body.style.overflow = "hidden"; return () => { document.removeEventListener("keydown", k); document.body.style.overflow = o; }; }, [open, onClose]);
  if (!open) return null;
  const w = { sm: "sm:max-w-md", md: "sm:max-w-2xl", lg: "sm:max-w-4xl" }[size];
  return (
    <div className="no-print fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={cn("flex max-h-[100dvh] w-full flex-col bg-white shadow-xl sm:max-h-[92vh] sm:rounded-xl", w, "h-[100dvh] sm:h-auto")}>
        <div className="flex items-center justify-between border-b border-border px-4 py-3"><h3 className="text-[16px] font-semibold">{title}</h3><button type="button" aria-label="Close" onClick={onClose} className="rounded-lg p-1.5 hover:bg-slate-100"><X size={18} /></button></div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-border px-4 py-3">{footer}</div>}
      </div>
    </div>
  );
}
export function ConfirmDialog({ open, onClose, onConfirm, title = "Are you sure?", message, confirmText = "Confirm", danger, loading, children }) {
  return <AppModal open={open} onClose={onClose} title={title} size="sm" footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant={danger ? "danger" : "primary"} loading={loading} onClick={onConfirm}>{confirmText}</Button></>}><p className="text-slate-700">{message}</p>{children}</AppModal>;
}
