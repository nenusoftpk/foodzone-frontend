"use client";
import Link from "next/link";
import { useState } from "react";
import { Info } from "lucide-react";
import { Field, PasswordInput } from "@/components/forms/fields";
import { Button } from "@/components/common";
export default function ResetPassword() {
  const [p, setP] = useState(""); const [c, setC] = useState(""); const [done, setDone] = useState(false);
  const err = p && p.length < 8 ? "At least 8 characters" : c && p !== c ? "Passwords do not match" : "";
  return (
    <div className="space-y-4 p-6">
      <h2 className="text-2xl font-extrabold text-sidebar">Reset password</h2>
      <div className="flex gap-2 rounded-lg bg-blue-50 p-3 text-[13px] text-blue-900"><Info size={16} className="mt-0.5 shrink-0" />Demo mode only. Nothing is saved here — a real reset needs a backend.</div>
      {done ? <p className="rounded-lg bg-green-50 p-3 text-green-800">Simulated: password reset complete.</p> : <form onSubmit={(e) => { e.preventDefault(); if (!err && p && c) setDone(true); }} className="space-y-3"><Field label="New password" required><PasswordInput value={p} onChange={(e) => setP(e.target.value)} /></Field><Field label="Confirm password" required error={err}><PasswordInput value={c} onChange={(e) => setC(e.target.value)} /></Field><Button type="submit" className="w-full">Reset password</Button></form>}
      <Link href="/login" className="block text-center text-[13px] font-medium text-info">Back to login</Link>
    </div>
  );
}
