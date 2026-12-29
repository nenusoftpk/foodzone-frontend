"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Plus, Eye, Pencil, Trash2, Ban, MoreVertical } from "lucide-react";
import { PageHeader, Button, IconButton, KV } from "@/components/common";
import StatCard from "@/components/cards/StatCard";
import DataTable from "@/components/tables/DataTable";
import AppModal, { ConfirmDialog } from "@/components/modals/AppModal";
import { Field, TextInput, NumberInput, SelectInput, TextArea, Checkbox, ImageUpload } from "@/components/forms/fields";
import { DateFilter, FilterPopover } from "@/components/filters/Filters";
import { useListQuery, useCreateMutation, useUpdateMutation, useRemoveMutation } from "@/redux/api/dataApi";
import { useTableState } from "@/hooks/useTableState";
import { useDateFilters } from "@/hooks/useDateFilters";
import { usePermission } from "@/hooks/usePermission";
import { pkMobile, optionalMobile } from "@/utils/validation";
import { errMsg } from "@/utils/apiError";

function buildSchema(fields) {
  const shape = {};
  for (const f of fields) {
    if (f.type === "custom" && !f.schema) continue;
    let s;
    if (f.schema) s = f.schema;
    else if (["number", "currency"].includes(f.type)) {
      let n = z.number({ invalid_type_error: "Enter a number", required_error: "Required" }); if (f.min != null) n = n.min(f.min, `Minimum ${f.min}`);
      s = z.preprocess((v) => (v === "" || v == null || Number.isNaN(v) ? undefined : Number(v)), f.required ? n : n.optional());
    } else if (f.type === "checkbox") s = z.boolean().optional();
    else if (f.type === "image") s = z.any().optional();
    else {
      let t = z.string({ required_error: "Required", invalid_type_error: "Required" });
      if (f.type === "tel") s = f.required ? pkMobile : optionalMobile.nullish();
      else if (f.type === "email") s = f.required ? t.trim().email("Enter a valid email") : t.trim().email("Enter a valid email").or(z.literal("")).nullish();
      else s = f.required ? t.trim().min(1, "Required") : t.nullish();
    }
    shape[f.name] = s;
  }
  return z.object(shape).passthrough();
}
function RemoteSelect({ f, reg, error }) {
  const { data } = useListQuery({ entity: f.optionsFrom.entity, params: { limit: 500, sort: f.optionsFrom.sort || "name", order: "asc", filters: f.optionsFrom.filters } });
  const options = (data?.data || []).map((r) => ({ value: r.id, label: r[f.optionsFrom.label || "name"] }));
  return <SelectInput placeholder="Select…" options={options} aria-invalid={!!error} {...reg} />;
}
function FieldRenderer({ f, form, mode }) {
  const { register, formState: { errors }, watch, setValue } = form; const err = errors[f.name]?.message; const reg = register(f.name);
  if (f.hidden?.(watch(), mode)) return null;
  let input;
  if (f.type === "custom") input = f.render({ form, mode });
  else if (f.optionsFrom) input = <RemoteSelect f={f} reg={reg} error={err} />;
  else if (f.type === "select") input = <SelectInput placeholder="Select…" options={f.options} {...reg} />;
  else if (f.type === "textarea") input = <TextArea {...reg} />;
  else if (f.type === "checkbox") return <div className={f.span === 2 ? "sm:col-span-2" : ""}><Checkbox label={f.label} {...reg} /></div>;
  else if (f.type === "number" || f.type === "currency") input = <NumberInput min={f.min} {...reg} />;
  else if (f.type === "image") { return <div className="sm:col-span-2"><ImageUpload label={f.label} value={watch(f.name)} onChange={(v) => setValue(f.name, v)} /></div>; }
  else input = <TextInput type={f.type === "tel" ? "tel" : f.type || "text"} placeholder={f.placeholder} autoComplete="off" {...reg} />;
  return <Field label={f.type === "custom" ? f.label : f.label} required={f.required} error={err} hint={typeof f.hint === "function" ? f.hint(watch()) : f.hint} className={f.span === 2 || f.type === "textarea" || f.type === "custom" ? "sm:col-span-2" : ""}>{input}</Field>;
}
export default function CrudPage({ title, subtitle, entity, module, columns, fields, searchFields = ["name"], cards, filterFields, dateField, addLabel = "Add New", singular = "record", defaults = {}, toPayload, rowActions, detailHref, deactivatePatch, canCreate = true, extraHeader, children, defaultSort, modalSize = "md", mobileCard, extraListParams, onSaved }) {
  const ts = useTableState({ sort: defaultSort?.key, dir: defaultSort?.dir }); const df = useDateFilters("all"); const { can } = usePermission();
  const params = { search: ts.debounced, searchFields, page: ts.page, limit: ts.limit, sort: ts.sort.key, order: ts.sort.dir, filters: ts.filters, ...(dateField ? { dateField, ...df.range } : {}), ...extraListParams };
  const { data, isFetching, isLoading, error, refetch } = useListQuery({ entity, params });
  const [create, cs] = useCreateMutation(); const [update, us] = useUpdateMutation(); const [remove, rs] = useRemoveMutation();
  const [editing, setEditing] = useState(null); const [viewing, setViewing] = useState(null); const [deleting, setDeleting] = useState(null);
  const schema = useMemo(() => buildSchema(fields), [fields]);
  const form = useForm({ resolver: zodResolver(schema), defaultValues: {} });
  const canEdit = !module || can(`${module}.update`); const canAdd = canCreate && (!module || can(`${module}.create`));
  const open = (row) => { const base = {}; fields.forEach((f) => { base[f.name] = row ? row[f.name] ?? (f.type === "checkbox" ? false : "") : (defaults[f.name] ?? f.default ?? (f.type === "checkbox" ? false : "")); }); form.reset(base); setEditing(row || {}); };
  const save = form.handleSubmit(async (v) => {
    try {
      const clean = { ...v };
      fields.forEach((f) => {
        if (clean[f.name] === undefined) delete clean[f.name];
      });

      let data = toPayload ? toPayload(clean, editing?.id ? editing : null) : clean;

      // ── real file → multipart FormData ──────────────────────────
      const hasFile = Object.values(data).some((val) => val instanceof File);

      if (hasFile) {
        const fd = new FormData();
        for (const [k, val] of Object.entries(data)) {
          if (val == null) continue;
          if (val instanceof File) {
            fd.append(k, val);                          // the image file
          } else if (typeof val === "string" && (val.startsWith("http") || val.startsWith("data:"))) {
            continue;                                   // keep old Cloudinary URL
          } else if (typeof val === "object") {
            fd.append(k, JSON.stringify(val));          // variants / addons / ingredients
          } else if (typeof val === "boolean") {
            fd.append(k, val ? "true" : "false");
          } else {
            fd.append(k, String(val));
          }
        }
        // user clicked Remove
        fields
          .filter((f) => f.type === "image")
          .forEach((f) => {
            if (data[f.name] === null || data[f.name] === "") {
              fd.append("removeImage", "true");
            }
          });
        data = fd;
      }

      if (editing?.id) {
        await update({ entity, id: editing.id, data }).unwrap();
      } else {
        await create({ entity, data }).unwrap();
      }

      toast.success(`${singular} saved`);
      setEditing(null);
      onSaved?.();
    } catch (e) {
      toast.error(errMsg(e));
    }
  });
  const doDelete = async () => { try { await remove({ entity, id: deleting.id }).unwrap(); toast.success("Deleted"); setDeleting(null); } catch (e) { toast.error(errMsg(e)); if (e.code === "IN_USE" && deactivatePatch) { /* offer deactivate below */ } } };
  const deactivate = async (row) => { try { await update({ entity, id: row.id, data: deactivatePatch }).unwrap(); toast.success("Deactivated"); setDeleting(null); } catch (e) { toast.error(errMsg(e)); } };
  const actions = {
    id: "actions", header: "Actions", enableSorting: false,
    cell: ({ row }) => {
      const r = row.original; return (
        <div className="flex items-center gap-0.5">
          {detailHref ? <Link href={detailHref(r)} aria-label="View" title="View" className="grid h-9 w-9 place-items-center rounded-lg text-slate-600 hover:bg-slate-100"><Eye size={17} /></Link> : <IconButton icon={Eye} label="View" onClick={() => setViewing(r)} />}
          {canEdit && <IconButton icon={Pencil} label="Edit" onClick={() => open(r)} />}
          {rowActions?.(r).map((a) => <IconButton key={a.label} icon={a.icon} label={a.label} onClick={a.onClick} />)}
          {canEdit && deactivatePatch && <IconButton icon={Ban} label="Deactivate" onClick={() => setDeleting(r)} />}
          {canEdit && !deactivatePatch && <IconButton icon={Trash2} label="Delete" className="text-danger" onClick={() => setDeleting(r)} />}
        </div>);
    },
  };
  const summary = data?.summary || {};
  return (
    <div>
      <PageHeader title={title} subtitle={subtitle} actions={<>{extraHeader}{canAdd && <Button icon={Plus} onClick={() => open(null)}>{addLabel}</Button>}</>} />
      {cards && <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">{cards(summary).map((c) => <StatCard key={c.label} {...c} />)}</div>}
      {children}
      <DataTable columns={[...columns, actions]} data={data?.data} loading={isLoading} error={error ? errMsg(error) : null} onRetry={refetch} total={data?.pagination?.total} page={ts.page} limit={ts.limit} onPage={ts.setPage} onLimit={ts.setLimit} sort={ts.sort} onSort={ts.setSort} search={ts.search} onSearch={ts.setSearch} mobileCard={mobileCard}
        toolbar={<>{dateField && <DateFilter state={df.state} setState={df.setState} />}{filterFields && <FilterPopover fields={filterFields} filters={ts.filters} setFilters={ts.setFilters} />}</>} />
      <AppModal open={!!editing} onClose={() => setEditing(null)} size={modalSize} title={`${editing?.id ? "Edit" : "Add"} ${singular}`} footer={<><Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button><Button loading={cs.isLoading || us.isLoading} onClick={save}>Save</Button></>}>
        <form onSubmit={save} className="grid gap-3 sm:grid-cols-2" noValidate>{editing && fields.map((f) => <FieldRenderer key={f.name} f={f} form={form} mode={editing.id ? "edit" : "create"} />)}<button type="submit" className="hidden" /></form>
      </AppModal>
      <AppModal open={!!viewing} onClose={() => setViewing(null)} title={`${singular} details`}><div className="grid gap-3 sm:grid-cols-2">{viewing && fields.filter((f) => f.type !== "custom" && f.type !== "image" && f.name !== "password").map((f) => <KV key={f.name} k={f.label} v={String(viewing[f.name] ?? "—")} />)}</div></AppModal>
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} danger loading={rs.isLoading || us.isLoading} title={deactivatePatch ? "Deactivate record?" : "Delete record?"} confirmText={deactivatePatch ? "Deactivate" : "Delete"} message={deactivatePatch ? "Deactivated records are hidden from new work but kept in history." : "This cannot be undone. Records used elsewhere cannot be deleted."} onConfirm={() => (deactivatePatch ? deactivate(deleting) : doDelete())} />
    </div>
  );
}
