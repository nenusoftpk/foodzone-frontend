"use client";
import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { useGetPlansQuery, useUpdatePlanMutation } from "@/redux/api/subscriptionApi";
import { PageHeader, Button } from "@/components/common";
import { Field, NumberInput, TextInput } from "@/components/forms/fields";
import { errMsg } from "@/utils/apiError";

function PlanCard({ plan }) {
  const [f, setF] = useState({ name: plan.name, price: plan.price, durationDays: plan.durationDays, active: plan.active });
  const [update, { isLoading }] = useUpdatePlanMutation();
  const timed = ["monthly", "yearly"].includes(plan.key);
  const save = async () => {
    try {
      await update({ id: plan._id, name: f.name, price: Number(f.price), active: f.active, ...(timed && { durationDays: Number(f.durationDays) }) }).unwrap();
      toast.success("Plan saved");
    } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <div className="card grid content-start gap-3 p-4">
      <Field label="Plan name"><TextInput value={f.name || ""} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      <Field label="Price (Rs.)"><NumberInput min={0} value={f.price ?? ""} onChange={(e) => setF({ ...f, price: e.target.value })} /></Field>
      {timed && <Field label="Duration (days)"><NumberInput min={1} value={f.durationDays ?? ""} onChange={(e) => setF({ ...f, durationDays: e.target.value })} /></Field>}
      <label className="flex items-center gap-2"><input type="checkbox" checked={!!f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />Available to restaurants</label>
      <Button loading={isLoading} onClick={save}>Save plan</Button>
    </div>
  );
}

export default function SuperAdminSettings() {
  const { data, error } = useGetPlansQuery();
  return (
    <div>
      <PageHeader title="Settings" subtitle="Set plan prices and availability." />
      {error && <p className="mb-3 text-danger">{errMsg(error)}</p>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">{(data?.data || []).map((p) => <PlanCard key={p._id} plan={p} />)}</div>
      <p className="mt-4 text-muted">To change your own name or password, open your <Link className="text-info" href="/profile">profile</Link>.</p>
    </div>
  );
}
