"use client";
import { useEffect, useRef, useState } from "react";
import { CalendarDays, Filter as FilterIcon, Download, X } from "lucide-react";
import { DATE_PRESETS } from "@/constants/datePresets";
import { Button } from "@/components/common";
import { SelectInput, Field } from "@/components/forms/fields";
import { inputRange } from "@/utils/dates";
import { cn } from "@/utils/cn";
function Popover({ icon: Icon, label, badge, active, children, width = "w-72" }) {
  const [open, setOpen] = useState(false); const ref = useRef(null);
  useEffect(() => { if (!open) return; const f = (e) => !ref.current?.contains(e.target) && setOpen(false); document.addEventListener("mousedown", f); return () => document.removeEventListener("mousedown", f); }, [open]);
  return (
    <div className="relative" ref={ref}>
      <button type="button" title={label} aria-label={label} onClick={() => setOpen(!open)} className={cn("relative grid h-10 w-10 place-items-center rounded-lg border border-border bg-white hover:bg-slate-50", active && "border-primary bg-primary-light")}><Icon size={18} />{badge > 0 && <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">{badge}</span>}</button>
      {open && <div className={cn("z-40 rounded-t-2xl border border-border bg-white p-4 shadow-xl max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 sm:absolute sm:right-0 sm:top-12 sm:rounded-xl", width)}>{typeof children === "function" ? children(() => setOpen(false)) : children}</div>}
    </div>
  );
}
export function DateFilter({ state, setState }) {
  const [from, setFrom] = useState(state.from?.slice(0, 10) || ""); const [to, setTo] = useState(state.to?.slice(0, 10) || ""); const [err, setErr] = useState("");
  return (
    <Popover icon={CalendarDays} label="Date filter" active={state.preset !== "all"} badge={state.preset !== "all" ? 1 : 0}>
      {(close) => (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-1.5">{DATE_PRESETS.map((p) => <button key={p.value} type="button" onClick={() => { setState({ preset: p.value, from: null, to: null }); close(); }} className={cn("rounded-lg border px-2 py-1.5 text-[13px]", state.preset === p.value ? "border-primary bg-primary-light font-semibold" : "border-border hover:bg-slate-50")}>{p.label}</button>)}</div>
          <div className="border-t border-border pt-3"><p className="mb-2 text-[13px] font-semibold">Custom range</p>
            <div className="grid grid-cols-2 gap-2"><Field label="From"><input type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} /></Field><Field label="To"><input type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} /></Field></div>
            {err && <p className="mt-1 text-[12px] text-danger">{err}</p>}
            <div className="mt-2 flex gap-2"><Button className="flex-1" onClick={() => { if (!from || !to) return setErr("Select both dates."); if (from > to) return setErr("From date cannot be after To date."); setErr(""); const r = inputRange(from, to); setState({ preset: "custom", ...r }); close(); }}>Apply</Button><Button variant="outline" onClick={() => { setFrom(""); setTo(""); setErr(""); setState({ preset: "all", from: null, to: null }); close(); }}>Reset</Button></div>
          </div>
        </div>
      )}
    </Popover>
  );
}
// fields: [{ name, label, options:[{value,label}] }]
export function FilterPopover({ fields, filters, setFilters }) {
  const count = Object.values(filters).filter((v) => v && v !== "all").length;
  return (
    <Popover icon={FilterIcon} label="Filters" badge={count} active={count > 0}>
      <div className="space-y-3">{fields.map((f) => <Field key={f.name} label={f.label}><SelectInput placeholder="All" value={filters[f.name] ?? ""} onChange={(e) => setFilters({ ...filters, [f.name]: e.target.value })} options={f.options} /></Field>)}
        <Button variant="outline" className="w-full" icon={X} onClick={() => setFilters({})}>Clear All Filters</Button></div>
    </Popover>
  );
}
export function ExportMenu({ onCSV, onExcel, onPDF, onPrint }) {
  return (
    <Popover icon={Download} label="Export" width="w-44">
      {(close) => <div className="flex flex-col gap-1">{[["CSV", onCSV], ["Excel", onExcel], ["PDF", onPDF], ["Print", onPrint]].filter(([, f]) => f).map(([l, f]) => <button key={l} type="button" className="rounded-lg px-3 py-2 text-left hover:bg-slate-100" onClick={async () => { close(); await f(); }}>{l}</button>)}</div>}
    </Popover>
  );
}
export const ActiveFilterChips = ({ chips, onClear }) => chips.length ? <div className="mb-3 flex flex-wrap gap-2">{chips.map((c) => <span key={c} className="rounded-full bg-primary-light px-3 py-1 text-[12px] font-medium">{c}</span>)}<button type="button" className="text-[12px] text-danger" onClick={onClear}>Clear all</button></div> : null;
