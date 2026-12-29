import { cn } from "@/utils/cn";
const TONES = { blue: "bg-blue-100 text-blue-600", green: "bg-green-100 text-green-600", orange: "bg-orange-100 text-orange-600", pink: "bg-pink-100 text-pink-600", teal: "bg-teal-100 text-teal-600", red: "bg-red-100 text-red-600", purple: "bg-purple-100 text-purple-600", yellow: "bg-yellow-100 text-yellow-700", slate: "bg-slate-100 text-slate-600" };
export default function StatCard({ label, value, sub, icon: Icon, tone = "blue", className }) {
  return (
    <div className={cn("card flex min-w-0 items-center gap-3 p-3.5", className)}>
      {Icon && <span className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-full", TONES[tone])}><Icon size={20} /></span>}
      <div className="min-w-0"><div className="truncate text-[12px] text-muted">{label}</div><div className="truncate text-[22px] font-bold leading-tight">{value}</div>{sub && <div className="truncate text-[12px] text-muted">{sub}</div>}</div>
    </div>
  );
}
