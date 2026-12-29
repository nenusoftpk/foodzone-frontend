"use client";
import { useState } from "react";
import { toast } from "sonner";
import { useListBusinessesQuery, useListBusinessUsersQuery, useResetUserPasswordMutation, useUpdateBusinessMutation, useDeleteBusinessMutation } from "@/redux/api/superAdminApi";
import { PageHeader, Button, StatusBadge } from "@/components/common";
import DataTable from "@/components/tables/DataTable";
import AppModal from "@/components/modals/AppModal";
import { Field, SelectInput, TextInput } from "@/components/forms/fields";
import { errMsg } from "@/utils/apiError";

export default function UsersPage() {
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState(null);
  const [modal, setModal] = useState(null); // { type: "password" | "delete", user? }
  const [text, setText] = useState("");
  const { data: list, error } = useListBusinessesQuery({ search, limit: 100 });
  const businesses = list?.data || [];
  const business = businesses.find((b) => b._id === picked);
  const { data: users, isFetching } = useListBusinessUsersQuery(picked, { skip: !picked });
  const [reset, r1] = useResetUserPasswordMutation();
  const [update, r2] = useUpdateBusinessMutation();
  const [remove, r3] = useDeleteBusinessMutation();

  const run = async (request, message) => {
    try { await request.unwrap(); toast.success(message); setModal(null); return true; }
    catch (e) { toast.error(errMsg(e)); return false; }
  };
  const open = (m) => { setText(""); setModal(m); };
  const save = async () => {
    if (modal.type === "password") return run(reset({ userId: modal.user._id, password: text }), "Password reset");
    if (await run(remove({ id: picked, confirmName: text }), "Restaurant deleted")) setPicked(null);
  };

  const columns = [
    { accessorKey: "name", header: "Name" }, { accessorKey: "email", header: "Email" }, { accessorKey: "role", header: "Role" },
    { accessorKey: "status", header: "Status", cell: ({ getValue }) => <StatusBadge status={getValue()} /> },
    { id: "actions", header: "", cell: ({ row }) => <Button variant="outline" onClick={() => open({ type: "password", user: row.original })}>Reset password</Button> },
  ];
  const suspended = business?.status === "suspended";

  return (
    <div>
      <PageHeader title="Users" subtitle="Pick a restaurant to manage its admin and employees." />
      {error && <p className="mb-3 text-danger">{errMsg(error)}</p>}
      <div className="card mb-4 grid gap-3 p-4 sm:grid-cols-2">
        <Field label="Search restaurants"><TextInput value={search} onChange={(e) => { setSearch(e.target.value); setPicked(null); }} /></Field>
        <Field label="Restaurant"><SelectInput placeholder="Select…" value={picked || ""} options={businesses.map((b) => ({ value: b._id, label: b.name }))} onChange={(e) => setPicked(e.target.value || null)} /></Field>
      </div>
      {business && <>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <StatusBadge status={business.status} />
          <Button variant="outline" loading={r2.isLoading} onClick={() => run(update({ id: picked, status: suspended ? "active" : "suspended" }), suspended ? "Restaurant activated" : "Restaurant suspended")}>{suspended ? "Activate restaurant" : "Suspend restaurant"}</Button>
          <Button variant="danger" onClick={() => open({ type: "delete" })}>Delete restaurant</Button>
        </div>
        <DataTable clientSide data={users?.data || []} loading={isFetching} limit={20} columns={columns} />
      </>}
      <AppModal open={!!modal} onClose={() => setModal(null)} size="md" title={modal?.type === "delete" ? "Delete restaurant" : `Reset password for ${modal?.user?.name || ""}`}
        footer={<><Button variant="outline" onClick={() => setModal(null)}>Cancel</Button><Button variant={modal?.type === "delete" ? "danger" : undefined} loading={r1.isLoading || r3.isLoading} onClick={save}>{modal?.type === "delete" ? "Delete everything" : "Reset password"}</Button></>}>
        <Field label={modal?.type === "delete" ? `Type "${business?.name}" to confirm. All its data is removed permanently.` : "New password (at least 8 characters)"}>
          <TextInput value={text} onChange={(e) => setText(e.target.value)} />
        </Field>
      </AppModal>
    </div>
  );
}
