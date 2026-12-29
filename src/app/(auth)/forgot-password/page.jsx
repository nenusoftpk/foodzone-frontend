"use client";
import Link from "next/link";
import { useState } from "react";
import { Info } from "lucide-react";
import { Field, TextInput } from "@/components/forms/fields";
import { Button } from "@/components/common";
export default function ForgotPassword() {
  const [sent, setSent] = useState(false); const [email, setEmail] = useState("");
  return (
    <div className="space-y-4 p-6">
      <h2 className="text-2xl font-extrabold text-sidebar">Forgot password</h2>
      <div className="flex gap-2 rounded-lg bg-blue-50 p-3 text-[13px] text-blue-900"><Info size={16} className="mt-0.5 shrink-0" />Demo mode: no email is sent. This app has no backend yet, so password recovery is only simulated. You can change your password from Profile after logging in.</div>
      {sent ? <div className="space-y-3"><p className="rounded-lg bg-green-50 p-3 text-green-800">Simulated: a reset link would be sent to <b>{email}</b>.</p><Link className="btn btn-primary w-full" href="/reset-password">Open the demo reset page</Link></div>
        : <form onSubmit={(e) => { e.preventDefault(); if (email.includes("@")) setSent(true); }} className="space-y-3"><Field label="Email Address" required><TextInput type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field><Button type="submit" className="w-full">Simulate reset link</Button></form>}
      <Link href="/login" className="block text-center text-[13px] font-medium text-info">Back to login</Link>
    </div>
  );
}
