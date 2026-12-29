"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useDispatch } from "react-redux";
import { toast } from "sonner";
import { LogOut } from "lucide-react";
import { useRunOpMutation } from "@/redux/api/dataApi";
import { setUser, clearUser } from "@/redux/slices/authSlice";
import { PageHeader, Card, Button, KV } from "@/components/common";
import { Field, TextInput, PasswordInput, ImageUpload } from "@/components/forms/fields";
import { usePermission } from "@/hooks/usePermission";
import { errMsg } from "@/utils/apiError";
export default function ProfilePage() {
  const { user } = usePermission(); const d = useDispatch(); const router = useRouter(); const [run, { isLoading }] = useRunOpMutation();
  const [p, setP] = useState({ name: user.name, mobile: user.mobile, photo: user.photo }); const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const save = async () => { try { const r = await run({ op: "updateProfile", payload: { userId: user.id, ...p } }).unwrap(); d(setUser(r.data.user)); toast.success("Profile saved locally"); } catch (e) { toast.error(errMsg(e)); } };
  const change = async () => { if (pw.next.length < 8) return toast.error("New password must be at least 8 characters"); if (pw.next !== pw.confirm) return toast.error("Passwords do not match"); try { await run({ op: "changePassword", payload: { userId: user.id, current: pw.current, next: pw.next } }).unwrap(); toast.success("Password changed"); setPw({ current: "", next: "", confirm: "" }); } catch (e) { toast.error(errMsg(e)); } };
  const logout = async () => { await run({ op: "logout" }); d(clearUser()); router.replace("/login"); };
  return (
    <div><PageHeader title="Profile" actions={<Button variant="outline" icon={LogOut} onClick={logout}>Logout</Button>} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-3 p-4"><ImageUpload label="Profile image" value={p.photo} onChange={(photo) => setP({ ...p, photo })} /><Field label="Full name"><TextInput value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} /></Field><Field label="Mobile number"><TextInput value={p.mobile || ""} onChange={(e) => setP({ ...p, mobile: e.target.value })} /></Field><div className="grid grid-cols-2 gap-3"><KV k="Email" v={user.email} /><KV k="Role" v={user.role} /><KV k="Job designation" v={user.designation} /><KV k="Restaurant" v={user.businessName} /></div><Button loading={isLoading} onClick={save}>Save profile</Button></Card>
        <Card className="space-y-3 p-4"><h3 className="font-semibold">Change password</h3><Field label="Current password"><PasswordInput value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></Field><Field label="New password"><PasswordInput value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></Field><Field label="Confirm new password"><PasswordInput value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} /></Field><Button loading={isLoading} onClick={change}>Change password</Button><p className="text-[12px] text-muted">Local demonstration password — not production security.</p></Card></div>
    </div>
  );
}
