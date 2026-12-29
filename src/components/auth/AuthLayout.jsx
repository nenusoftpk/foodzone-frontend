import Image from "next/image";
import Link from "next/link";
import { UtensilsCrossed } from "lucide-react";
import WhatsAppButton from "./WhatsappButton";

// ======================================================
// ASSET
// The background image already contains the logo, headline,
// dashboard preview and feature chips, so NO text is drawn
// over it. Only the card is rendered on top.
// ======================================================
const BACKGROUND_SRC = "/images/auth/restaurant-bg.png";

// ======================================================
// LOGIN / SIGN UP TABS (centred horizontally in the card header)
// ======================================================
function AuthTabs({ mode }) {
  const base =
    "inline-flex h-10 min-w-[88px] items-center justify-center rounded-full px-5 text-sm font-semibold transition-colors";
  const active = "bg-primary text-ink shadow-md shadow-primary/30";
  const idle = "text-slate-600 hover:text-sidebar";

  return (
    <nav
      aria-label="Account"
      className="flex w-fit items-center gap-1 rounded-full border border-border bg-white p-1 shadow-sm sm:absolute sm:left-1/2 sm:-translate-x-1/2"
    >
      <Link
        href="/login"
        aria-current={mode === "login" ? "page" : undefined}
        className={`${base} ${mode === "login" ? active : idle}`}
      >
        Login
      </Link>
      <Link
        href="/signup"
        aria-current={mode === "signup" ? "page" : undefined}
        className={`${base} ${mode === "signup" ? active : idle}`}
      >
        Sign Up
      </Link>
    </nav>
  );
}

// Small logo chip (top-left of the card)
function CardLogo() {
  return (
    <Link
      href="/login"
      aria-label="Restaurant POS"
      className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-sidebar text-primary shadow-sm max-[359px]:hidden"
    >
      <UtensilsCrossed size={20} />
    </Link>
  );
}

// ======================================================
// BUTTON WRAPPER (bottom of card body)
// sticky = true -> pinned to the bottom of the scrolling body
//                  (use INSIDE the <form> on long forms like signup)
// ======================================================
export function AuthActions({ children, sticky = false }) {
  return (
    <div
      className={
        sticky
          ? "sticky bottom-0 z-10 -mx-5 mt-4 space-y-3 border-t border-border bg-white/95 px-5 py-3 backdrop-blur sm:-mx-6 sm:px-6"
          : "space-y-3"
      }
    >
      {children}
    </div>
  );
}

// ======================================================
// LAYOUT
//  - Fixed viewport height (h-dvh): the page itself never scrolls.
//  - Background image is cropped from the BOTTOM (object-top).
//  - Card: header (logo + centred tabs) fixed, body is the ONLY
//    scroll area, footer fixed.
//
// Props: mode "login" | "signup", title, subtitle, children, footer
// ======================================================
export default function AuthLayout({
  mode = "login",
  title,
  subtitle,
  children,
  footer,
}) {
  return (
    <div className="relative isolate min-h-dvh overflow-hidden bg-sidebar">
      {/* ================= BACKGROUND ================= */}
      <Image
        src={BACKGROUND_SRC}
        alt=""
        fill
        priority
        sizes="100vw"
        className="-z-20 object-cover object-[72%_top] lg:object-[left_top]"
      />

      {/* Darkens the photo on small screens where the baked-in text is cropped */}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-sidebar/60 lg:hidden"
      />

      {/* ================= CONTENT ================= */}
      <div className="mx-auto flex h-dvh w-full max-w-[1920px] flex-col items-center justify-center gap-4 px-4 py-4 max-lg:pb-24 sm:px-6 lg:flex-row lg:justify-end lg:pl-10 lg:pr-24 xl:pr-[max(7vw,6rem)]">
        <section className="flex max-h-full min-h-0 w-full max-w-[460px] flex-col overflow-hidden rounded-3xl border border-white/70 bg-white/90 shadow-2xl backdrop-blur-xl">
          {/* Logo (left) + tabs (centre) */}
          <header className="relative flex shrink-0 items-center justify-between border-b border-border bg-slate-50/80 px-5 py-3 sm:justify-start sm:px-6 [@media(max-height:720px)]:py-2.5">
            <CardLogo />
            <AuthTabs mode={mode} />
          </header>

          {/* Scrolling body */}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-4 sm:px-6 sm:pt-5 [@media(max-height:720px)]:pt-3">
            <div className="mb-3 text-center [@media(max-height:720px)]:mb-2">
              <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-sidebar [@media(max-height:720px)]:text-2xl">
                {title}
              </h1>
              {subtitle && (
                <p className="mt-1 text-[13px] font-medium leading-snug text-info">
                  {subtitle}
                </p>
              )}
            </div>

            {children}
          </div>

          {footer && (
            <div className="shrink-0 border-t border-border bg-slate-50/80 px-5 py-2.5 text-center text-[13px] text-slate-600 sm:px-6">
              {footer}
            </div>
          )}
        </section>
      </div>

      {/* ================= WHATSAPP ================= */}
      <WhatsAppButton />
    </div>
  );
}