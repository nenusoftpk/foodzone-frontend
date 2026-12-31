"use client";
import { forwardRef } from "react";
import { formatMoney } from "@/utils/currency";
import { fmtDateTime } from "@/utils/dates";
import { typeLabel } from "@/constants/statuses";
import { methodLabel } from "@/constants/paymentMethods";
import { lineTotal } from "@/utils/calculations";

const W = { "58mm": "58mm", "80mm": "80mm", a4: "190mm" };

const BillPrint = forwardRef(function BillPrint(
  { order, settings = {}, payments = [], width, kind = "bill" },
  ref
) {
  const w = width || settings.receiptWidth || "80mm";
  const small = w !== "a4";
  const o = order;
  const isKot = kind === "kot";

  const row = "flex justify-between gap-2 font-bold";
  const base = small
    ? "text-[12px] leading-tight font-bold"
    : "text-[13px] leading-snug font-bold";

  return (
    <div
      ref={ref}
      className={`print-area mx-auto bg-white p-3 text-black ${base}`}
      style={{
        width: W[w],
        fontFamily: "Arial, Helvetica, sans-serif",
        WebkitPrintColorAdjust: "exact",
        printColorAdjust: "exact",
        color: "#000",
      }}
    >
      {/* Header */}
      <div className="text-center">
        {settings.logo && (
          <img
            src={settings.logo}
            alt=""
            className="mx-auto mb-1 h-14 object-contain"
          />
        )}
        <div className="text-[16px] font-extrabold tracking-wide">
          {settings.name || "Restaurant"}
        </div>
        {settings.address && (
          <div className="text-[11px] font-semibold mt-0.5">{settings.address}</div>
        )}
        {settings.phone && (
          <div className="text-[11px] font-semibold">{settings.phone}</div>
        )}
        {settings.headerMessage && (
          <div className="text-[11px] font-semibold mt-0.5">
            {settings.headerMessage}
          </div>
        )}

        <div className="my-2 border-t-2 border-dashed border-black" />
        <div className="text-[13px] font-extrabold tracking-wider">
          {isKot ? "KITCHEN ORDER TICKET" : kind === "slip" ? "ORDER SLIP" : "BILL"}
        </div>
      </div>

      {/* Order meta */}
      <div className="mt-2 space-y-0.5">
        <div className={row}>
          <span>Order: {o.orderNo}</span>
          <span>{typeLabel(o.type)}</span>
        </div>
        <div className="font-semibold">{fmtDateTime(o.createdAt)}</div>
        {o.tableName && (
          <div className="font-semibold">
            {o.floorName} · Table {o.tableName}
          </div>
        )}
        <div className="font-semibold">
          Waiter: {o.waiterName || "—"}
          {!isKot && ` · Cashier: ${o.cashierName || "—"}`}
        </div>
        {settings.showCustomer !== false && o.customerName && (
          <div className="font-semibold">
            Customer: {o.customerName} {o.customerPhone}
          </div>
        )}
        {o.type === "delivery" && (
          <div className="font-semibold">
            Address: {o.address} {o.area}
          </div>
        )}
      </div>

      <div className="my-2 border-t-2 border-dashed border-black" />

      {/* Items */}
      <div className="space-y-1.5">
        {o.items.map((l) => (
          <div key={l.lineId}>
            <div className={row}>
              <span className="font-extrabold">
                {l.qty} × {l.name}
              </span>
              {!isKot && (
                <span className="font-extrabold">{formatMoney(lineTotal(l))}</span>
              )}
            </div>
            {!isKot && !small && (
              <div className="pl-3 text-[11px] font-semibold">
                @ {formatMoney(l.price)}
              </div>
            )}
            {(l.addons || []).map((a) => (
              <div key={a.name} className="pl-3 text-[11px] font-semibold">
                + {a.name}
              </div>
            ))}
            {l.note && (
              <div className="pl-3 text-[11px] font-semibold">Note: {l.note}</div>
            )}
          </div>
        ))}
      </div>

      {/* Totals */}
      {!isKot && (
        <>
          <div className="my-2 border-t-2 border-dashed border-black" />

          <div className="space-y-0.5">
            <div className={row}>
              <span>Subtotal</span>
              <span>{formatMoney(o.subtotal)}</span>
            </div>
            {o.discount > 0 && (
              <div className={row}>
                <span>Discount</span>
                <span>-{formatMoney(o.discount)}</span>
              </div>
            )}
            {settings.showTax !== false && o.tax > 0 && (
              <div className={row}>
                <span>Tax</span>
                <span>{formatMoney(o.tax)}</span>
              </div>
            )}
            {o.service > 0 && (
              <div className={row}>
                <span>Service charges</span>
                <span>{formatMoney(o.service)}</span>
              </div>
            )}
            {o.delivery > 0 && (
              <div className={row}>
                <span>Delivery charges</span>
                <span>{formatMoney(o.delivery)}</span>
              </div>
            )}

            <div className="my-1 border-t border-black" />

            <div className={`${row} text-[14px] font-extrabold`}>
              <span>GRAND TOTAL</span>
              <span>{formatMoney(o.total)}</span>
            </div>

            <div className={row}>
              <span>Paid</span>
              <span>{formatMoney(o.paid)}</span>
            </div>
            <div className={row}>
              <span>Remaining</span>
              <span>{formatMoney(Math.max(0, o.total - o.paid))}</span>
            </div>

            {settings.showPayments !== false &&
              payments
                .filter((p) => p.type !== "refund")
                .map((p) => (
                  <div key={p.id} className={`${row} text-[11px]`}>
                    <span>{methodLabel(p.method)}</span>
                    <span>{formatMoney(p.amount)}</span>
                  </div>
                ))}

            {o.cashChange > 0 && (
              <div className={row}>
                <span>Cash change</span>
                <span>{formatMoney(o.cashChange)}</span>
              </div>
            )}
          </div>

          <div className="my-2 border-t-2 border-dashed border-black" />
          <div className="text-center text-[11px] font-bold">
            {settings.footerMessage || "Thank you for dining with us!"}
          </div>
        </>
      )}

      {/* ===== Software company branding (always shown) ===== */}
      <div className="mt-3 pt-2 border-t border-dashed border-black text-center">
        <div className="text-[10px] font-semibold text-black">
          Powered by Nenusoft Technologies
        </div>
        <div className="text-[9px] font-medium text-black">
          https://nenusoft.com
        </div>
      </div>
    </div>
  );
});

export default BillPrint;