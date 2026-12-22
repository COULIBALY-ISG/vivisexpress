import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Plus, Save, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { addProduct, saveStock } from "@/lib/inventory.functions";
import { fcfa, type Depot, type Product } from "@/lib/vivis";
import { AccordionSection } from "@/components/accordion-section";
import { focusFirstInvalidField, FormFieldFeedback, FormValidationSummary, type FormValidationIssue } from "@/components/form-feedback";

export function Inventory({ products, depots, code, only, loading, error, refresh }: { products: Product[]; depots: Depot[]; code: string; only?: string | undefined; loading: boolean; error: string; refresh: () => Promise<void> }) {
  const add = useServerFn(addProduct);
  const save = useServerFn(saveStock);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [unit, setUnit] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");
  const [validationAttempted, setValidationAttempted] = useState(false);
  const [touchedFields, setTouchedFields] = useState<{ name?: boolean; price?: boolean; unit?: boolean }>({});
  const productIssues: FormValidationIssue[] = [
    ...(!name.trim() ? [{ id: "inventory-product-name", label: "Nom du produit", message: "Saisissez le nom du produit." }] : []),
    ...(!price.trim() || !Number.isFinite(Number(price)) || Number(price) < 0 ? [{ id: "inventory-product-price", label: "Prix", message: "Saisissez un prix valide, égal ou supérieur à 0 F CFA." }] : []),
    ...(!unit.trim() ? [{ id: "inventory-product-unit", label: "Unité", message: "Précisez l’unité de vente." }] : []),
  ];
  const productIssueFor = (id: string) => productIssues.find((issue) => issue.id === id);
  const showProductIssue = (field: keyof typeof touchedFields) => validationAttempted || Boolean(touchedFields[field]);
  const run = async (key: string, action: () => Promise<unknown>, success: string) => {
    setBusy(key); setFailure(""); setMessage("");
    try { await action(); await refresh(); setMessage(success); return true; }
    catch (e) { setFailure(e instanceof Error ? e.message : "Enregistrement impossible"); return false; }
    finally { setBusy(""); }
  };
  const input = "w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm";
  return <AccordionSection title="Produits et stocks" className="rounded-2xl border bg-card p-4" contentClassName="space-y-4 pt-3">
    <div className="flex items-center justify-end gap-2"><Button disabled={loading || !!error || !!busy} onClick={() => setOpen(!open)}><Plus />Nouveau produit</Button></div>
    {loading && <p role="status" className="text-sm text-muted-foreground">Chargement des stocks…</p>}
    {(failure || error) && <p role="alert" className="text-sm text-destructive">{failure || error}</p>}
    {error && <Button variant="outline" onClick={() => void refresh().catch(() => {})}>Réessayer</Button>}
    {message && <p role="status" className="text-sm text-primary">{message}</p>}
    {open && <form noValidate className="space-y-3 border-b pb-4" onSubmit={async (e) => {
      e.preventDefault();
      setValidationAttempted(true);
      if (productIssues.length > 0) {
        focusFirstInvalidField(productIssues);
        return;
      }
      const ok = await run("product", () => add({ data: { code, name, price: Number(price), unit } }), "Produit ajouté.");
      if (ok) { setName(""); setPrice(""); setUnit(""); setTouchedFields({}); setValidationAttempted(false); setOpen(false); }
    }}>
      <FormFieldFeedback id="inventory-product-name" label="Nom du produit" required value={name} error={showProductIssue("name") ? productIssueFor("inventory-product-name")?.message : undefined} valid={Boolean(name.trim())}>
        <input required maxLength={80} value={name} onBlur={() => setTouchedFields((current) => ({ ...current, name: true }))} onChange={(e) => setName(e.target.value)} className={input} />
      </FormFieldFeedback>
      <div className="grid grid-cols-2 gap-3">
        <FormFieldFeedback id="inventory-product-price" label="Prix (F CFA)" required value={price} error={showProductIssue("price") ? productIssueFor("inventory-product-price")?.message : undefined} valid={Boolean(price.trim()) && Number.isFinite(Number(price)) && Number(price) >= 0}>
          <input required type="number" min={0} max={100000000} step={1} value={price} onBlur={() => setTouchedFields((current) => ({ ...current, price: true }))} onChange={(e) => setPrice(e.target.value)} className={input} />
        </FormFieldFeedback>
        <FormFieldFeedback id="inventory-product-unit" label="Unité" required value={unit} error={showProductIssue("unit") ? productIssueFor("inventory-product-unit")?.message : undefined} valid={Boolean(unit.trim())}>
          <input required maxLength={40} placeholder="sac, pack, casier…" value={unit} onBlur={() => setTouchedFields((current) => ({ ...current, unit: true }))} onChange={(e) => setUnit(e.target.value)} className={input} />
        </FormFieldFeedback>
      </div>
      {validationAttempted && <FormValidationSummary issues={productIssues} />}
      <div className="flex gap-2"><Button type="submit" disabled={!!busy}><Save />{busy === "product" ? "Enregistrement…" : "Ajouter le produit"}</Button><Button type="button" variant="ghost" onClick={() => setOpen(false)}><X />Annuler</Button></div>
    </form>}
    {!loading && !error && depots.filter((depot) => !only || depot.id === only).map((depot) => <AccordionSection key={depot.id} title={depot.name} className="border-t pt-3" headerClassName="text-sm" contentClassName="pt-2">
      <p className="text-xs text-muted-foreground">Seuil critique : {depot.threshold}</p>
      {products.map((product) => {
        const key = `${depot.id}:${product.id}`;
        const quantity = depot.stock[product.id] ?? 0;
        const value = drafts[key] ?? String(quantity);
        const changed = value !== "" && Number(value) !== quantity;
        return <div key={product.id} className="flex items-center justify-between gap-2 border-b py-3 last:border-0">
          <div className="min-w-0 flex-1"><p className="break-words text-sm font-semibold">{product.name}</p><p className="text-xs text-muted-foreground">{fcfa(product.price)} / {product.unit}</p></div>
          <div className="flex shrink-0 items-center gap-1">
            <input aria-label={`Stock ${product.name} — ${depot.name}`} type="number" min={0} max={1000000} step={1} value={value} onChange={(e) => setDrafts((previous) => ({ ...previous, [key]: e.target.value }))} className={`w-20 rounded-md border border-input bg-background px-2 py-2 text-right text-sm font-bold ${quantity <= depot.threshold ? "text-destructive" : "text-foreground"}`} />
            <Button size="icon" variant="outline" aria-label={`Enregistrer ${product.name} — ${depot.name}`} title="Enregistrer le stock" disabled={!changed || !!busy} onClick={async () => {
              const ok = await run(key, () => save({ data: { code, depotId: depot.id as "d1" | "d2" | "d3", productId: product.id, quantity: Number(value) } }), `Stock enregistré : ${product.name}.`);
              if (ok) setDrafts((previous) => { const next = { ...previous }; delete next[key]; return next; });
            }}><Save /></Button>
          </div>
        </div>;
      })}
    </AccordionSection>)}
  </AccordionSection>;
}
