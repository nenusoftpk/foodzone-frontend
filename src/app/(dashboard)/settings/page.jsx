"use client";
import { useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { toast } from "sonner";
import { Download, Upload, RotateCcw, Save } from "lucide-react";
import { useQueryOpQuery, useRunOpMutation } from "@/redux/api/dataApi";
import { PageHeader, Button, Tabs, Card, KV, LoadingBlock } from "@/components/common";
import { ConfirmDialog } from "@/components/modals/AppModal";
import { Field, TextInput, NumberInput, SelectInput, TextArea, ToggleSwitch, ImageUpload } from "@/components/forms/fields";
import { storageEstimate } from "@/offline/db";
import { usePermission } from "@/hooks/usePermission";
import { fmtDateTime } from "@/utils/dates";
import { errMsg } from "@/utils/apiError";
import { ENV } from "@/config/env";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "@/config/appConfig";
export default function SettingsPage() {
  const { can } = usePermission(); const edit = can("settings.update"); const off = useSelector((s) => s.sync.offline);
  const { data, isLoading } = useQueryOpQuery({ op: "getSettings", payload: {} }); const { data: info } = useQueryOpQuery({ op: "dbInfo", payload: {} });
  const [tab, setTab] = useState("business"); const [f, setF] = useState(null); const [run, { isLoading: saving }] = useRunOpMutation(); const [est, setEst] = useState(null); const [confirm, setConfirm] = useState(null); const fileRef = useRef(null); const [pending, setPending] = useState(null);
  useEffect(() => { if (data?.data && !f) setF(data.data); }, [data]); // eslint-disable-line
  useEffect(() => { storageEstimate().then(setEst); }, []);
  if (isLoading || !f) return <LoadingBlock />;
  const set = (k, v) => setF({ ...f, [k]: v }); const T = (k, l, p = {}) => <Field label={l}><TextInput value={f[k] ?? ""} onChange={(e) => set(k, e.target.value)} disabled={!edit} {...p} /></Field>; const N = (k, l) => <Field label={l}><NumberInput value={f[k] ?? ""} onChange={(e) => set(k, +e.target.value)} disabled={!edit} /></Field>; const Tg = (k, l) => <ToggleSwitch checked={!!f[k]} onChange={(v) => edit && set(k, v)} label={l} />;
  const save = async () => { try { const { demo, id, businessId, createdAt, updatedAt, ...rest } = f; await run({ op: "saveSettings", payload: rest }).unwrap(); toast.success("Settings saved locally"); } catch (e) { toast.error(errMsg(e)); } };
  const backup = async () => { try { const r = await run({ op: "exportBackup", payload: {} }).unwrap(); const blob = new Blob([JSON.stringify(r.data)], { type: "application/json" }); const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `restaurant-pos-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click(); toast.success("Backup downloaded"); } catch (e) { toast.error(errMsg(e)); } };
  const onFile = async (e) => { const file = e.target.files?.[0]; e.target.value = ""; if (!file) return; try { setPending(JSON.parse(await file.text())); setConfirm("restore"); } catch { toast.error("This file is not valid JSON."); } };
  const doConfirm = async () => { try { await run({ op: confirm === "restore" ? "importBackup" : "resetDemo", payload: confirm === "restore" ? { backup: pending } : {} }).unwrap(); toast.success(confirm === "restore" ? "Backup restored" : "Demo data reset"); setConfirm(null); setF(null); } catch (e) { toast.error(errMsg(e)); setConfirm(null); } };
  const mb = (n) => `${(n / 1048576).toFixed(1)} MB`;
  return (
    <div><PageHeader title="Settings" subtitle="Restaurant details and system options." actions={edit && tab !== "offline" && <Button icon={Save} loading={saving} onClick={save}>Save settings</Button>} />
      <Tabs value={tab} onChange={setTab} tabs={[["business", "Business"], ["pos", "POS"], ["delivery", "Delivery"], ["printing", "Printing"], ["finance", "Finance"], ["offline", "Offline & Backup"], ["demo", "Demo"]].map(([value, label]) => ({ value, label }))} />
      <Card className="p-4">
        {tab === "business" && <div className="grid gap-3 sm:grid-cols-2">{T("name", "Restaurant name")}<ImageUpload label="Restaurant logo" value={f.logo} onChange={(v) => edit && set("logo", v)} />{T("address", "Address")}{T("phone", "Mobile number")}{T("email", "Email")}{T("hours", "Business hours")}{T("currency", "Currency", { disabled: true })}{T("timezone", "Timezone", { disabled: true })}{T("dateFormat", "Date format")}{T("cutoff", "Business day cutoff", { type: "time" })}</div>}
        {tab === "pos" && <div className="grid gap-4 sm:grid-cols-2"><Field label="Default order type"><SelectInput value={f.defaultOrderType} onChange={(e) => set("defaultOrderType", e.target.value)} options={[{ value: "dine_in", label: "Dine-In" }, { value: "takeaway", label: "Takeaway" }, { value: "delivery", label: "Delivery" }]} /></Field><div />{Tg("discountsEnabled", "Enable discounts")}{Tg("taxEnabled", "Enable tax")}{f.taxEnabled && N("taxRate", "Tax percentage (%)")}{Tg("serviceEnabled", "Enable service charges")}{f.serviceEnabled && N("serviceAmount", "Service charge amount (Rs.)")}{Tg("allowCredit", "Allow credit sales")}{Tg("requireCustomerForUnpaid", "Require customer for unpaid bills")}<p className="text-[12px] text-muted sm:col-span-2">Tax rates are configurable — confirm local tax rules before launch. Changes apply to new orders only.</p></div>}
        {tab === "delivery" && <div className="grid gap-4 sm:grid-cols-2">{Tg("deliveryEnabled", "Enable delivery")}{Tg("freeDelivery", "Free delivery by default")}{N("defaultDeliveryCharge", "Default delivery charges (Rs.)")}<p className="text-[12px] text-muted sm:col-span-2">Delivery charges default to zero and can be set manually per order in POS.</p></div>}
        {tab === "printing" && <div className="grid gap-3 sm:grid-cols-2"><Field label="Receipt width"><SelectInput value={f.receiptWidth} onChange={(e) => set("receiptWidth", e.target.value)} options={[{ value: "58mm", label: "58mm thermal" }, { value: "80mm", label: "80mm thermal" }, { value: "a4", label: "A4 invoice" }]} /></Field><div />{T("headerMessage", "Header message")}{T("footerMessage", "Footer message")}{Tg("showCustomer", "Show customer details")}{Tg("showTax", "Show tax")}{Tg("showPayments", "Show payment breakdown")}</div>}
        {tab === "finance" && <div className="grid gap-3 sm:grid-cols-2">{N("openingCash", "Opening cash (first register period)")}<div className="rounded-lg bg-slate-50 p-3 text-[13px] sm:col-span-2"><b>Profit method:</b> estimated item-based profit using the purchase price entered for each menu item. Salary policy: recognised salary payments count as operating expenses; advances are tracked separately. Manage categories under Finance Categories.</div></div>}
        {tab === "offline" && <div className="space-y-4"><div className="grid gap-3 sm:grid-cols-3"><KV k="Offline status" v={off.state === "ready" ? "Offline Ready" : off.message || "Not prepared (production build only)"} /><KV k="Storage used" v={est ? `${mb(est.usage)} of ${mb(est.quota)}` : "—"} /><KV k="Last local save" v={info?.data?.lastSave ? fmtDateTime(info.data.lastSave) : "—"} /><KV k="Orders stored" v={info?.data?.counts?.orders} /><KV k="Customers" v={info?.data?.counts?.customers} /><KV k="Pending sync operations" v={`${info?.data?.pending ?? 0} (no server connected)`} /></div>
          <div className="flex flex-wrap gap-2"><Button icon={Download} loading={saving} onClick={backup}>Export local backup</Button>{edit && <Button variant="outline" icon={Upload} onClick={() => fileRef.current?.click()}>Restore backup</Button>}<input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={onFile} /></div>
          <p className="rounded-lg bg-yellow-50 p-3 text-[13px]">Data lives in this browser only. Clearing site data, private browsing or storage eviction can delete it — export backups regularly. Other devices do not share this database; that needs a future backend.</p></div>}
        {tab === "demo" && <div className="space-y-3"><KV k="Demo video URL" v={ENV.demoVideoUrl || "Not configured (set NEXT_PUBLIC_DEMO_VIDEO_URL)"} /><div className="text-[13px]">Demo accounts (password <b>{DEMO_PASSWORD}</b>): {DEMO_ACCOUNTS.map((a) => a.email).join(", ")}</div>{f.demo ? edit && <Button variant="danger" icon={RotateCcw} onClick={() => setConfirm("reset")}>Reset demo data</Button> : <p className="text-muted">Demo reset is only available in the demo restaurant. Your restaurant's data is never touched by it.</p>}</div>}
      </Card>
      <ConfirmDialog open={!!confirm} onClose={() => setConfirm(null)} danger loading={saving} onConfirm={doConfirm} confirmText={confirm === "restore" ? "Replace data" : "Reset"} title={confirm === "restore" ? "Restore backup?" : "Reset demo data?"} message={confirm === "restore" ? "This replaces the current restaurant's records with the backup. Export a backup of the current data first if you may need it." : "All demo changes will be replaced with fresh sample data. Other local restaurants are not affected."}>{confirm === "restore" && <Button variant="outline" className="mt-3" onClick={backup}>Download current backup first</Button>}</ConfirmDialog>
    </div>
  );
}
