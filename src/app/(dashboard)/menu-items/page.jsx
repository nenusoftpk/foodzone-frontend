"use client";
import { useState } from "react";
import CrudPage from "@/features/crud/CrudPage";
import { StatusBadge, Avatar, Button } from "@/components/common";
import { UtensilsCrossed, CheckCircle2, XCircle, Tags, Plus, X } from "lucide-react";
import { usePermission } from "@/hooks/usePermission";
import { formatMoney } from "@/utils/currency";
import { itemProfit } from "@/utils/profitHelpers";
import { STATIONS } from "@/fakeData/fixtures/catalog";
import { TextInput, NumberInput } from "@/components/forms/fields";
import { useListQuery } from "@/redux/api/dataApi";
const Rows = ({ form, name, kind }) => {
  const rows = form.watch(name) || []; const set = (v) => form.setValue(name, v);
  return (
    <div className="space-y-2">
      {rows.map((r, i) => {
        const p = itemProfit(r.price, r.cost); return (
          <div key={i} className="grid grid-cols-[1fr_90px_90px_auto] items-center gap-2">
            <TextInput placeholder={kind === "variant" ? "e.g. Half / Full / Large" : "e.g. Extra Cheese"} value={r.name} onChange={(e) => set(rows.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
            <NumberInput placeholder="Est. cost" value={r.cost} onChange={(e) => set(rows.map((x, j) => (j === i ? { ...x, cost: +e.target.value } : x)))} />
            <NumberInput placeholder="Sell price" value={r.price} onChange={(e) => set(rows.map((x, j) => (j === i ? { ...x, price: +e.target.value } : x)))} />
            <button type="button" aria-label="Remove" onClick={() => set(rows.filter((_, j) => j !== i))}><X size={16} /></button>
            <div className="col-span-4 -mt-1 text-[12px] text-muted">Profit {formatMoney(p.profit)} · {p.margin}%</div>
          </div>);
      })}
      <Button variant="outline" icon={Plus} onClick={() => set([...rows, { name: "", cost: 0, price: 0 }])}>Add {kind}</Button>
    </div>
  );
};

const IngredientRows = ({ form }) => {
  const rows = form.watch("ingredients") || [];
  const set = (v) => form.setValue("ingredients", v);

  return (
    <div className="space-y-2">
      {rows.map((r, i) => (
        <div key={i} className="grid grid-cols-[1fr_100px_auto] items-center gap-2">
          {/* Inventory Item selector */}
          <select
            className="input"
            value={r.inventoryItem || ""}
            onChange={(e) =>
              set(
                rows.map((x, j) =>
                  j === i ? { ...x, inventoryItem: e.target.value } : x
                )
              )
            }
          >
            <option value="">Select inventory item…</option>
            {/* We will load inventory items below */}
            {(form._inventoryOptions || []).map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          {/* Quantity */}
          <NumberInput
            placeholder="Qty"
            value={r.qty}
            onChange={(e) =>
              set(
                rows.map((x, j) =>
                  j === i ? { ...x, qty: +e.target.value } : x
                )
              )
            }
          />

          {/* Remove button */}
          <button
            type="button"
            aria-label="Remove"
            onClick={() => set(rows.filter((_, j) => j !== i))}
          >
            <X size={16} />
          </button>
        </div>
      ))}

      <Button
        variant="outline"
        icon={Plus}
        onClick={() => set([...rows, { inventoryItem: "", qty: 1 }])}
      >
        Add ingredient
      </Button>
    </div>
  );
};
export default function Page() {
  const { can } = usePermission(); const cost = can("menuItems.viewCost");
  const { data: invData } = useListQuery({
    entity: "inventory",
    params: { limit: 500, sort: "name", order: "asc" },
  });
  const inventoryOptions = (invData?.data || []).map((i) => ({
    value: i.id,
    label: `${i.name} (${i.unit})`,
  }));
  const fields = [
    { name: "name", label: "Item name", required: true }, { name: "code", label: "Item code", required: true },
    { name: "categoryId", label: "Category", required: true, optionsFrom: { entity: "categories", filters: { active: true } } },
    { name: "unit", label: "Unit", default: "plate" }, { name: "portion", label: "Portion size", default: "Regular" },
    { name: "station", label: "Kitchen station", type: "select", options: STATIONS.map((s) => ({ value: s, label: s })), required: true, default: "Fast Food" },
    ...(cost ? [{ name: "cost", label: "Estimated purchase price (Rs.)", type: "number", min: 0, required: true }] : []),
    {
      name: "price", label: "Selling price (Rs.)", type: "number", min: 0, required: true,
      hint: (v) => { const p = itemProfit(+v.price, +v.cost); return cost && v.price !== "" ? `Estimated profit ${formatMoney(p.profit)} · margin ${p.margin}%` : undefined; }
    },
    { name: "prepTime", label: "Preparation time (min)", type: "number", min: 1, default: 10, required: true },
    { name: "description", label: "Description", type: "textarea" }, { name: "image", label: "Food image", type: "image" },
    { name: "variants", label: "Variants (optional) — each with its own purchase & selling price", type: "custom", schema: undefined, render: ({ form }) => <Rows form={form} name="variants" kind="variant" /> },
    { name: "addons", label: "Add-ons (optional)", type: "custom", render: ({ form }) => <Rows form={form} name="addons" kind="add-on" /> },
    // ========== ADD THIS BLOCK ==========
    {
      name: "ingredients",
      label: "Recipe / Ingredients (optional) — stock will be deducted when kitchen starts preparing",
      type: "custom",
      render: ({ form }) => {
        // pass inventory options into the form so IngredientRows can use them
        form._inventoryOptions = inventoryOptions;
        return <IngredientRows form={form} />;
      },
    },
    { name: "available", label: "Available", type: "checkbox", default: true }, { name: "active", label: "Active", type: "checkbox", default: true },
  ];
  const columns = [
    { accessorKey: "image", header: "Image", enableSorting: false, cell: ({ row }) => <Avatar name={row.original.name} src={row.original.image} /> }, { accessorKey: "name", header: "Item Name" }, { accessorKey: "categoryName", header: "Category" },
    ...(cost ? [{ accessorKey: "cost", header: "Est. Purchase", cell: ({ getValue }) => formatMoney(getValue()) }] : []),
    { accessorKey: "price", header: "Selling Price", cell: ({ row }) => (row.original.variants?.length ? `from ${formatMoney(Math.min(...row.original.variants.map((v) => v.price)))}` : formatMoney(row.original.price)) },
    ...(cost ? [{ accessorKey: "profit", header: "Est. Profit", cell: ({ getValue }) => <span className={getValue() < 0 ? "text-danger" : "text-success"}>{formatMoney(getValue())}</span> }, { accessorKey: "margin", header: "Margin", cell: ({ getValue }) => `${getValue()}%` }] : []),
    { accessorKey: "available", header: "Availability", cell: ({ row }) => <StatusBadge status={row.original.available && row.original.active ? "available" : "out"} text={row.original.available && row.original.active ? "Available" : "Unavailable"} /> },
  ];
  return <CrudPage title="Menu & Items" subtitle="Manage dishes, prices and availability. Old orders keep the price they were sold at." entity="menuItems" module="menuItems" singular="menu item" addLabel="Add Item" fields={fields} columns={columns} searchFields={["name", "code", "categoryName"]} defaultSort={{ key: "name", dir: "asc" }} modalSize="lg"
    deactivatePatch={{ available: false, active: false }} filterFields={[{ name: "available", label: "Availability", options: [{ value: "true", label: "Available" }, { value: "false", label: "Unavailable" }] }]}
    defaults={{ variants: [], addons: [], ingredients: [] }}
    toPayload={(v) => {
      const payload = {
        name: v.name,
        code: v.code,
        category: v.categoryId,          // form → backend field name
        description: v.description,
        unit: v.unit,
        portion: v.portion,
        station: v.station,
        prepTime: v.prepTime,
        available: v.available,
        active: v.active,
        cost: v.cost,
        price: v.price,
        variants: (v.variants || []).filter((x) => x.name),
        addons: (v.addons || []).filter((x) => x.name),
        ingredients: (v.ingredients || [])
          .filter((x) => x.inventoryItem && Number(x.qty) > 0)
          .map((x) => ({
            inventoryItem: x.inventoryItem,
            qty: Number(x.qty),
          })),
      };

      // keep real File or null (remove)
      if (v.image instanceof File || v.image === null) {
        payload.image = v.image;
      }
      // existing Cloudinary URL string → omit so backend keeps the old image

      if (v.variants?.length) {
        payload.price = v.variants[0].price;
        payload.cost = v.variants[0].cost ?? 0;
      }

      return payload;
    }}
    cards={(s) => [{ label: "Total Items", value: s.total ?? 0, icon: UtensilsCrossed, tone: "blue" }, { label: "Available Items", value: s.available ?? 0, icon: CheckCircle2, tone: "green" }, { label: "Unavailable", value: s.unavailable ?? 0, icon: XCircle, tone: "red" }]} />;
}
