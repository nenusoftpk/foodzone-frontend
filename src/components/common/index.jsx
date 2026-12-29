"use client";
import { Loader2, Inbox, AlertTriangle } from "lucide-react";
import { cn } from "@/utils/cn";
import { BADGE, label } from "@/constants/statuses";
export function Button({ variant = "primary", loading, icon: Icon, children, className, ...p }) {
  return <button type="button" {...p} disabled={p.disabled || loading} className={cn("btn", `btn-${variant}`, className)}>{loading ? <Loader2 size={16} className="animate-spin" /> : Icon ? <Icon size={16} /> : null}{children}</button>;
}
export function IconButton({ icon: Icon, label: l, className, ...p }) {
  return <button type="button" title={l} aria-label={l} {...p} className={cn("grid h-9 w-9 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-50", className)}><Icon size={18} /></button>;
}
export const StatusBadge = ({ status, text }) => <span className={cn("inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12px] font-semibold", BADGE[status] || "bg-slate-100 text-slate-700")}>{text || label(status)}</span>;
export function PageHeader({ title, subtitle, actions }) {
  return <div className="mb-4 flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h1 className="text-[22px] font-bold sm:text-[26px]">{title}</h1>{subtitle && <p className="text-muted">{subtitle}</p>}</div><div className="flex flex-wrap items-center gap-2">{actions}</div></div>;
}
export const SectionHeader = ({ title, right }) => <div className="mb-3 flex items-center justify-between"><h2 className="text-[16px] font-semibold">{title}</h2>{right}</div>;
export const Spinner = ({ className }) => <Loader2 className={cn("animate-spin text-muted", className)} />;
export const Skeleton = ({ className }) => <div className={cn("animate-pulse rounded-lg bg-slate-200/70", className)} />;
export const LoadingBlock = ({ text = "Loading…" }) => <div className="flex items-center justify-center gap-2 p-10 text-muted"><Spinner /> {text}</div>;
export const EmptyState = ({ title = "Nothing here yet", text, action }) => <div className="flex flex-col items-center gap-2 p-10 text-center text-muted"><Inbox size={36} /><p className="font-semibold text-ink">{title}</p>{text && <p>{text}</p>}{action}</div>;
export const ErrorState = ({ message, onRetry }) => <div className="flex flex-col items-center gap-2 p-10 text-center"><AlertTriangle className="text-danger" size={32} /><p className="font-semibold">Unable to load data</p><p className="text-muted">{message}</p>{onRetry && <Button variant="outline" onClick={onRetry}>Retry</Button>}</div>;
export const Avatar = ({ name = "?", src, size = 36 }) => src ? <img src={src} alt={name} style={{ width: size, height: size }} className="rounded-full object-cover" /> : <span style={{ width: size, height: size }} className="grid shrink-0 place-items-center rounded-full bg-primary font-bold text-ink">{name.trim().charAt(0).toUpperCase()}</span>;
export function Tabs({ tabs, value, onChange }) {
  return <div className="mb-4 flex gap-1 overflow-x-auto border-b border-border">{tabs.map((t) => <button key={t.value} type="button" onClick={() => onChange(t.value)} className={cn("whitespace-nowrap border-b-2 px-4 py-2 text-[14px] font-semibold", value === t.value ? "border-primary text-ink" : "border-transparent text-muted hover:text-ink")}>{t.label}</button>)}</div>;
}
export const Card = ({ className, children }) => <div className={cn("card", className)}>{children}</div>;
export const KV = ({ k, v }) => <div className="min-w-0"><div className="text-[12px] text-muted">{k}</div><div className="break-words font-medium">{v ?? "—"}</div></div>;
