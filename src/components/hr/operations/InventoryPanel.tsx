import { useState } from "react";
import { queryOptions, useSuspenseQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Plus, ArrowLeftRight, PackagePlus, ClipboardCheck } from "lucide-react";
import { toast } from "sonner";
import { getInventory, saveInventory } from "@/lib/inventory.functions";
import { stockAvailable, STOCK_KIND } from "@/lib/inventory-rules";
import { cairoToday, type DateRange } from "@/lib/date-range";
import { DateRangePicker } from "@/components/hr/DateRangePicker";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { OpInput, OpSelect, OpEmpty } from "./OperationControls";
export const inventoryOptions = queryOptions({ queryKey: ["sales-inventory"], queryFn: () => getInventory() });
export function InventoryPanel() {
  const { data } = useSuspenseQuery(inventoryOptions);
  const qc = useQueryClient(); const save = useServerFn(saveInventory);
  const [open, setOpen] = useState(""); const [name, setName] = useState(""); const [code, setCode] = useState("");
  const [address, setAddress] = useState(""); const [unit, setUnit] = useState("وحدة"); const [price, setPrice] = useState(0);
  const [warehouse, setWarehouse] = useState(""); const [product, setProduct] = useState(""); const [destination, setDestination] = useState("");
  const [quantity, setQuantity] = useState(1); const [reason, setReason] = useState("");
  const [filter, setFilter] = useState("all"); const [range, setRange] = useState<DateRange>({ from: cairoToday(), to: cairoToday() });
  const mutation = useMutation({ mutationFn: (v: Parameters<typeof save>[0]) => save(v), onSuccess: async () => { await qc.invalidateQueries({ queryKey: inventoryOptions.queryKey }); setOpen(""); toast.success("تم حفظ حركة المخزون"); }, onError: e => toast.error(e.message) });
  const titles: Record<string, string> = { product: "صنف جديد", warehouse: "مخزن جديد", receive: "توريد للمخزن", transfer: "تحويل بين المخازن", adjust: "تسجيل رصيد الجرد" };
  const warehouseOptions = data.warehouses.map(w => ({ value: w.id, label: w.name }));
  const productOptions = data.products.map(p => ({ value: p.id, label: `${p.code} · ${p.name}` }));
  const productName = (id: string) => data.products.find(p => p.id === id)?.name ?? "—";
  const warehouseName = (id: string) => data.warehouses.find(w => w.id === id)?.name ?? "—";
  const rows = data.balances.filter(b => filter === "all" || b.warehouse_id === filter);
  const number = (v: number) => v.toLocaleString("ar-EG", { maximumFractionDigits: 3 });
  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (open === "product") mutation.mutate({ data: { action: "product", data: { code, name, unit, unit_price: price } } });
    else if (open === "warehouse") mutation.mutate({ data: { action: "warehouse", data: { name, address } } });
    else if (open === "receive" || open === "adjust" || open === "transfer") mutation.mutate({ data: { action: open, data: { warehouse_id: warehouse, product_id: product, quantity, reason, ...(open === "transfer" ? { destination_id: destination } : {}) } } });
  }
  return <section className="space-y-5">
    {data.manager && <div className="flex flex-wrap gap-2">{([ ["warehouse", Plus], ["product", Plus], ["receive", PackagePlus], ["transfer", ArrowLeftRight], ["adjust", ClipboardCheck] ] as const).map(([action, Icon]) => <Button key={action} variant="outline" onClick={() => { setName(""); setCode(""); setAddress(""); setReason(""); setOpen(action); }}><Icon className="h-4 w-4" />{titles[action]}</Button>)}</div>}
    <OpSelect label="المخزن" value={filter} onChange={setFilter} options={[{ value: "all", label: "كل المخازن" }, ...warehouseOptions]} />
    {!data.warehouses.length && <OpEmpty text="لا توجد مخازن بعد" />}
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{data.warehouses.filter(w => filter === "all" || w.id === filter).map(w => <article key={w.id} className="space-y-2 rounded-lg border bg-card p-4"><h3 className="font-semibold">{w.name}</h3><p className="break-words text-sm text-muted-foreground">{w.address || "—"}</p><p className="text-sm">أصناف مسجلة: {data.balances.filter(b => b.warehouse_id === w.id).length}</p></article>)}</div>
    <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-start text-sm"><thead className="bg-muted"><tr>{["المخزن", "الصنف", "الرصيد", "المحجوز", "المتاح"].map(h => <th key={h} className="p-3 text-start">{h}</th>)}</tr></thead><tbody>{rows.map(b => <tr key={`${b.warehouse_id}/${b.product_id}`} className="border-b"><td className="p-3">{warehouseName(b.warehouse_id)}</td><td className="p-3">{productName(b.product_id)}</td><td className="p-3">{number(Number(b.quantity))}</td><td className="p-3">{number(Number(b.reserved))}</td><td className="p-3 font-semibold text-primary">{number(stockAvailable(Number(b.quantity), Number(b.reserved)))}</td></tr>)}</tbody></table></div>
    {data.products.length > 0 && <div className="border-t pt-4"><h3 className="mb-3 font-semibold">دليل الأصناف</h3><div className="divide-y">{data.products.map(p => <div key={p.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm"><span>{p.code} · {p.name}</span><span>{number(Number(p.unit_price))} جنيه / {p.unit}</span></div>)}</div></div>}
    {data.manager && <div className="space-y-4 border-t pt-5"><h3 className="font-semibold">حركات المخزون</h3><DateRangePicker value={range} onChange={setRange} /><div className="divide-y">{data.movements.filter(m => (filter === "all" || m.warehouse_id === filter) && m.created_at.slice(0, 10) >= range.from && m.created_at.slice(0, 10) <= range.to).map(m => <div key={m.id} className="grid gap-2 py-3 text-sm sm:grid-cols-3"><span>{STOCK_KIND[m.kind]} · {warehouseName(m.warehouse_id)} · {productName(m.product_id)}</span><span>رصيد {number(Number(m.quantity_delta))} · حجز {number(Number(m.reserved_delta))}</span><span className="break-words text-muted-foreground">{m.reason}</span></div>)}</div></div>}
    <Dialog open={!!open} onOpenChange={v => { if (!v) setOpen(""); }}><DialogContent className="max-h-[90dvh] overflow-y-auto"><DialogHeader><DialogTitle>{titles[open]}</DialogTitle></DialogHeader><form onSubmit={submit} className="space-y-4">
      {open === "product" ? <><OpInput label="كود الصنف" value={code} onChange={e => setCode(e.target.value)} required /><OpInput label="اسم الصنف" value={name} onChange={e => setName(e.target.value)} required /><OpInput label="وحدة القياس" value={unit} onChange={e => setUnit(e.target.value)} required /><OpInput label="سعر البيع (جنيه)" type="number" min="0.01" step="0.01" value={price} onChange={e => setPrice(Number(e.target.value))} required /></> : open === "warehouse" ? <><OpInput label="اسم المخزن" value={name} onChange={e => setName(e.target.value)} required /><OpInput label="عنوان المخزن" value={address} onChange={e => setAddress(e.target.value)} /></> : <><OpSelect label={open === "transfer" ? "المخزن المصدر" : "مخزن الحركة"} value={warehouse} onChange={setWarehouse} options={warehouseOptions} /><OpSelect label="صنف الحركة" value={product} onChange={setProduct} options={productOptions} />{open === "transfer" && <OpSelect label="المخزن الوجهة" value={destination} onChange={setDestination} options={warehouseOptions.filter(w => w.value !== warehouse)} />}<OpInput label={open === "adjust" ? "الرصيد الفعلي بعد الجرد" : "كمية الحركة"} type="number" min="0.001" step="0.001" value={quantity} onChange={e => setQuantity(Number(e.target.value))} required /><OpInput label="سبب الحركة / مرجع المستند" value={reason} onChange={e => setReason(e.target.value)} required /></>}
      <Button type="submit" disabled={mutation.isPending}>حفظ حركة المخزون</Button>
    </form></DialogContent></Dialog>
  </section>;
}