"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Play,
  ArrowLeft,
  Monitor,
  Smartphone,
  ChefHat,
  LayoutDashboard,
  ShoppingCart,
  Users,
  Wallet,
  Truck,
  Settings,
  Search,
  ExternalLink,
  Sparkles,
} from "lucide-react";

/**
 * ═══════════════════════════════════════════════════════════
 *  PUT YOUR YOUTUBE VIDEO IDs HERE
 *  ID = the part after v= in https://www.youtube.com/watch?v=XXXX
 * ═══════════════════════════════════════════════════════════
 */
const VIDEOS = [
  {
    id: "dQw4w9WgXcQ", // ← replace with real ID
    title: "Restaurant POS – Full Walkthrough",
    description:
      "End-to-end tour of FoodZone: signup, floors, menu, orders and reports.",
    category: "overview",
    duration: "12:40",
    featured: true,
  },
  {
    id: "dQw4w9WgXcQ",
    title: "Taking Orders on POS",
    description:
      "Dine-in, takeaway and delivery carts, KOT, payments and complete order.",
    category: "pos",
    duration: "08:15",
  },
  {
    id: "dQw4w9WgXcQ",
    title: "Kitchen Display & Tickets",
    description:
      "How kitchen staff update ticket status and keep the floor in sync.",
    category: "kitchen",
    duration: "05:30",
  },
  {
    id: "dQw4w9WgXcQ",
    title: "Tables, Floors & Waiters",
    description: "Floor plan, assign waiters, move and merge tables.",
    category: "restaurant",
    duration: "06:50",
  },
  {
    id: "dQw4w9WgXcQ",
    title: "Menu, Categories & Variants",
    description: "Build categories, items, sizes, add-ons and availability.",
    category: "menu",
    duration: "07:20",
  },
  {
    id: "dQw4w9WgXcQ",
    title: "Delivery & Riders",
    description: "Assign riders, track status and cash handover.",
    category: "delivery",
    duration: "06:10",
  },
  {
    id: "dQw4w9WgXcQ",
    title: "Customers & Credit Sales",
    description:
      "Customer ledger, receive payments and outstanding balances.",
    category: "customers",
    duration: "05:45",
  },
  {
    id: "dQw4w9WgXcQ",
    title: "Employees, Attendance & Salary",
    description: "Roles, check-in/out, advances and salary generation.",
    category: "staff",
    duration: "09:00",
  },
  {
    id: "dQw4w9WgXcQ",
    title: "Finance, Expenses & Cash",
    description: "Income, expenses, cash collection and daily position.",
    category: "finance",
    duration: "10:25",
  },
  {
    id: "dQw4w9WgXcQ",
    title: "Inventory & Purchases",
    description: "Stock items, suppliers, purchase invoices and returns.",
    category: "inventory",
    duration: "07:55",
  },
  {
    id: "dQw4w9WgXcQ",
    title: "Reports & Dashboard",
    description: "Sales, profit estimates and the live dashboard.",
    category: "reports",
    duration: "06:40",
  },
  {
    id: "dQw4w9WgXcQ",
    title: "Settings, Backup & Offline",
    description:
      "Business profile, receipt options, export/import and offline mode.",
    category: "settings",
    duration: "05:15",
  },
  {
    id: "dQw4w9WgXcQ",
    title: "Mobile & Windows App",
    description: "Install the Android APK and Windows desktop client.",
    category: "apps",
    duration: "04:20",
  },
];

function UtensilsIcon(props) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2" />
      <path d="M7 2v20" />
      <path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" />
    </svg>
  );
}

const CATEGORIES = [
  { id: "all", label: "All Videos", icon: Sparkles },
  { id: "overview", label: "Overview", icon: Play },
  { id: "pos", label: "POS", icon: ShoppingCart },
  { id: "kitchen", label: "Kitchen", icon: ChefHat },
  { id: "restaurant", label: "Floors & Tables", icon: LayoutDashboard },
  { id: "menu", label: "Menu", icon: UtensilsIcon },
  { id: "delivery", label: "Delivery", icon: Truck },
  { id: "customers", label: "Customers", icon: Users },
  { id: "staff", label: "Staff", icon: Users },
  { id: "finance", label: "Finance", icon: Wallet },
  { id: "inventory", label: "Inventory", icon: LayoutDashboard },
  { id: "reports", label: "Reports", icon: LayoutDashboard },
  { id: "settings", label: "Settings", icon: Settings },
  { id: "apps", label: "Apps", icon: Smartphone },
];

function thumb(id) {
  return `https://img.youtube.com/vi/${id}/hqdefault.jpg`;
}

function embedUrl(id) {
  return `https://www.youtube.com/embed/${id}?rel=0&modestbranding=1&autoplay=1`;
}

export default function DemoVideosPage() {
  const [cat, setCat] = useState("all");
  const [q, setQ] = useState("");
  const [active, setActive] = useState(null);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return VIDEOS.filter((v) => {
      if (cat !== "all" && v.category !== cat) return false;
      if (!needle) return true;
      return (
        v.title.toLowerCase().includes(needle) ||
        v.description.toLowerCase().includes(needle)
      );
    });
  }, [cat, q]);

  const featured = VIDEOS.find((v) => v.featured) || VIDEOS[0];

  const playingVideo =
    active != null
      ? VIDEOS.find((v, i) => `${v.id}-${i}` === active) ||
        VIDEOS.find((v) => v.id === active)
      : null;

  const openVideo = (v, index) => setActive(`${v.id}-${index}`);

  return (
    <div className="min-h-screen bg-[#F5F7FB] text-[#0F172A]">
      {/* Top bar */}
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-slate-600 transition hover:bg-slate-50"
              aria-label="Back to login"
            >
              <ArrowLeft size={18} />
            </Link>
            <div className="flex items-center gap-2">
              <div className="grid h-9 w-9 place-items-center rounded-lg bg-[#FFC400] text-[#0F172A] shadow-sm">
                <Play size={18} fill="currentColor" />
              </div>
              <div>
                <div className="text-[15px] font-bold leading-tight">
                  Demo Videos
                </div>
                <div className="text-[11px] text-slate-500">
                  FoodZone Restaurant POS
                </div>
              </div>
            </div>
          </div>
          <div className="hidden items-center gap-2 sm:flex">
            <Link
              href="/login"
              className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-[13px] font-semibold text-slate-700 hover:bg-slate-50"
            >
              Login
            </Link>
            <Link
              href="/signup"
              className="rounded-lg bg-[#FFC400] px-3 py-2 text-[13px] font-semibold text-[#0F172A] hover:bg-[#EAB308]"
            >
              Create account
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        {/* Hero / featured */}
        <section className="relative overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#101C30] shadow-lg">
          <div
            className="absolute inset-0 opacity-30"
            style={{
              background:
                "radial-gradient(ellipse 80% 60% at 70% 20%, #FFC40055, transparent), radial-gradient(ellipse 50% 40% at 10% 80%, #2563EB33, transparent)",
            }}
          />
          <div className="relative grid gap-6 p-5 sm:grid-cols-[1.2fr_1fr] sm:p-8 lg:gap-10">
            <div className="flex flex-col justify-center">
              <div className="mb-3 inline-flex w-fit items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-[#FFC400]">
                <Sparkles size={12} />
                Product demos
              </div>
              <h1 className="text-[26px] font-bold leading-tight text-white sm:text-[32px]">
                See FoodZone in action
              </h1>
              <p className="mt-2 max-w-md text-[14px] leading-relaxed text-slate-300">
                Short, practical videos for POS, kitchen, delivery, finance and
                more. Pick a topic below or start with the full walkthrough.
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    openVideo(featured, VIDEOS.indexOf(featured))
                  }
                  className="inline-flex items-center gap-2 rounded-lg bg-[#FFC400] px-4 py-2.5 text-[14px] font-bold text-[#0F172A] transition hover:bg-[#EAB308]"
                >
                  <Play size={16} fill="currentColor" />
                  Watch walkthrough
                </button>
                <a
                  href="/downloads/foodzone.apk"
                  download
                  className="inline-flex items-center gap-2 rounded-lg border border-white/20 bg-white/5 px-3 py-2.5 text-[13px] font-semibold text-white hover:bg-white/10"
                >
                  <Smartphone size={15} />
                  Mobile App
                </a>
                <a
                  href="/downloads/FoodZone-Setup-1.0.0.exe"
                  download
                  className="inline-flex items-center gap-2 rounded-lg border border-white/20 bg-white/5 px-3 py-2.5 text-[13px] font-semibold text-white hover:bg-white/10"
                >
                  <Monitor size={15} />
                  Windows App
                </a>
              </div>
            </div>

            <button
              type="button"
              onClick={() => openVideo(featured, VIDEOS.indexOf(featured))}
              className="group relative aspect-video overflow-hidden rounded-xl border border-white/10 bg-black/40 shadow-inner"
            >
              <img
                src={thumb(featured.id)}
                alt=""
                className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#101C30]/90 via-[#101C30]/20 to-transparent" />
              <div className="absolute inset-0 grid place-items-center">
                <span className="grid h-14 w-14 place-items-center rounded-full bg-[#FFC400] text-[#0F172A] shadow-lg transition group-hover:scale-110">
                  <Play size={26} fill="currentColor" className="ml-0.5" />
                </span>
              </div>
              <div className="absolute bottom-3 left-3 right-3 text-left">
                <div className="line-clamp-1 text-[13px] font-semibold text-white">
                  {featured.title}
                </div>
                <div className="text-[11px] text-slate-300">
                  {featured.duration}
                </div>
              </div>
            </button>
          </div>
        </section>

        {/* Filters */}
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative min-w-0 flex-1 sm:max-w-xs">
            <Search
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search videos…"
              className="w-full rounded-lg border border-[#E2E8F0] bg-white py-2 pl-9 pr-3 text-[14px] outline-none focus:border-[#2563EB]"
            />
          </div>
          <div className="text-[12px] text-slate-500">
            {list.length} video{list.length === 1 ? "" : "s"}
          </div>
        </div>

        <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {CATEGORIES.map((c) => {
            const Icon = c.icon;
            const on = cat === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setCat(c.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-semibold transition ${
                  on
                    ? "border-[#FFC400] bg-[#FFF8D6] text-[#0F172A]"
                    : "border-[#E2E8F0] bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                <Icon size={13} />
                {c.label}
              </button>
            );
          })}
        </div>

        {/* Grid */}
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((v) => {
            const globalIndex = VIDEOS.indexOf(v);
            const key = `${v.id}-${globalIndex}`;
            return (
              <article
                key={key}
                className="group flex flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-sm transition hover:border-[#FFC400]/60 hover:shadow-md"
              >
                <button
                  type="button"
                  onClick={() => openVideo(v, globalIndex)}
                  className="relative aspect-video overflow-hidden bg-slate-100 text-left"
                >
                  <img
                    src={thumb(v.id)}
                    alt=""
                    className="h-full w-full object-cover transition duration-400 group-hover:scale-[1.03]"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-black/0 transition group-hover:bg-black/25" />
                  <span className="absolute bottom-2 right-2 rounded bg-black/75 px-1.5 py-0.5 text-[11px] font-semibold text-white">
                    {v.duration}
                  </span>
                  <span className="absolute inset-0 grid place-items-center opacity-0 transition group-hover:opacity-100">
                    <span className="grid h-11 w-11 place-items-center rounded-full bg-[#FFC400] text-[#0F172A] shadow-md">
                      <Play size={20} fill="currentColor" className="ml-0.5" />
                    </span>
                  </span>
                </button>
                <div className="flex flex-1 flex-col p-3.5">
                  <h2 className="line-clamp-2 text-[14px] font-bold leading-snug text-[#0F172A]">
                    {v.title}
                  </h2>
                  <p className="mt-1 line-clamp-2 flex-1 text-[12px] leading-relaxed text-slate-500">
                    {v.description}
                  </p>
                  <button
                    type="button"
                    onClick={() => openVideo(v, globalIndex)}
                    className="mt-3 inline-flex items-center gap-1.5 self-start text-[12px] font-semibold text-[#2563EB] hover:underline"
                  >
                    Watch now
                    <ExternalLink size={12} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>

        {!list.length && (
          <div className="mt-10 rounded-xl border border-dashed border-[#E2E8F0] bg-white p-10 text-center text-slate-500">
            No videos match your search.
          </div>
        )}

        {/* Footer CTA */}
        <section className="mt-10 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white p-6 sm:p-8">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h3 className="text-[18px] font-bold">
                Ready to try it yourself?
              </h3>
              <p className="mt-1 text-[13px] text-slate-500">
                Create a free trial account or jump straight into the demo
                restaurant.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/login"
                className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-2.5 text-[13px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                Login
              </Link>
              <Link
                href="/signup"
                className="rounded-lg bg-[#FFC400] px-4 py-2.5 text-[13px] font-bold text-[#0F172A] hover:bg-[#EAB308]"
              >
                Create account
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Player modal */}
      {playingVideo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#101C30]/75 p-3 backdrop-blur-sm sm:p-6"
          onClick={() => setActive(null)}
          role="presentation"
        >
          <div
            className="relative w-full max-w-4xl overflow-hidden rounded-2xl border border-white/10 bg-[#0F172A] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={playingVideo.title}
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
              <div className="min-w-0">
                <div className="truncate text-[14px] font-semibold text-white">
                  {playingVideo.title}
                </div>
                <div className="text-[11px] text-slate-400">
                  {playingVideo.duration}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActive(null)}
                className="rounded-lg bg-white/10 px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-white/20"
              >
                Close
              </button>
            </div>
            <div className="aspect-video w-full bg-black">
              <iframe
                key={active}
                src={embedUrl(playingVideo.id)}
                title={playingVideo.title}
                className="h-full w-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
              />
            </div>
            <p className="px-4 py-3 text-[13px] text-slate-300">
              {playingVideo.description}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}