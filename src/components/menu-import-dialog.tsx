import { useEffect, useRef, useState } from "react";
import { Check, FileText, ImagePlus, LoaderCircle, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { parseMenuCsv, type CsvMenuCategory } from "@/lib/menu-import-csv";

const MAX_FILE_BYTES = 20 * 1024 * 1024;

type MenuImportItem = {
  name: string;
  description: string;
  price: number | "";
};

type MenuImportCategory = { name: string; items: MenuImportItem[] };
type ImportStage = "idle" | "review" | "saving";
type ApiError = { error?: string };

async function postMenuImport<T>(body: Record<string, unknown>): Promise<T> {
  const response = await fetch("/api/menu/import", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const responseText = await response.text();
  let payload: unknown;
  try {
    payload = JSON.parse(responseText);
  } catch {
    if (response.status === 404) {
      throw new Error("L’API d’importation du menu n’est pas disponible sur ce serveur. Redémarrez ou redéployez l’application.");
    }
    throw new Error(`Le serveur a renvoyé une réponse invalide (HTTP ${response.status}). Réessayez ou contactez l’administrateur.`);
  }
  const apiError = payload && typeof payload === "object" ? (payload as ApiError).error : undefined;
  if (!response.ok) throw new Error(apiError || `L’opération a échoué (HTTP ${response.status}). Réessayez.`);
  return payload as T;
}

function blankItem(): MenuImportItem {
  return { name: "", description: "", price: "" };
}

function blankCategory(name = ""): MenuImportCategory {
  return { name, items: [blankItem()] };
}

function isCsvFile(file: File) {
  return file.name.toLowerCase().endsWith(".csv") || file.type === "text/csv";
}

function toEditableCategories(categories: CsvMenuCategory[]): MenuImportCategory[] {
  return categories.map((category) => ({
    name: category.name,
    items: category.items.map((item) => ({ ...item })),
  }));
}

function updateItem(
  categories: MenuImportCategory[],
  categoryIndex: number,
  itemIndex: number,
  update: (item: MenuImportItem) => MenuImportItem,
) {
  return categories.map((category, currentCategory) => currentCategory !== categoryIndex ? category : {
    ...category,
    items: category.items.map((item, currentItem) => currentItem === itemIndex ? update(item) : item),
  });
}

export function MenuImportDialog({
  code,
  open,
  onOpenChange,
  onPublished,
}: {
  code: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPublished: (dishCount: number) => void | Promise<void>;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [stage, setStage] = useState<ImportStage>("idle");
  const [categories, setCategories] = useState<MenuImportCategory[]>([]);
  const [importId, setImportId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const busy = stage === "saving";
  const totalItems = categories.reduce((sum, category) => sum + category.items.length, 0);

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const reset = () => {
    setFile(null);
    setPreviewUrl(null);
    setStage("idle");
    setCategories([]);
    setImportId(null);
    setError("");
    if (inputRef.current) inputRef.current.value = "";
  };

  const cancelDraft = async () => {
    if (!importId) return;
    try {
      await postMenuImport({ action: "cancel", code, importId });
    } catch {
      // Les brouillons non publiés expirent automatiquement côté serveur.
    }
  };

  const closeDialog = () => {
    if (busy) return;
    void cancelDraft();
    reset();
    onOpenChange(false);
  };

  const chooseFile = (nextFile: File | null) => {
    setFile(nextFile);
    setError("");
    setPreviewUrl(nextFile && !isCsvFile(nextFile) ? URL.createObjectURL(nextFile) : null);
  };

  const beginImport = async () => {
    setError("");
    try {
      if (file && file.size > MAX_FILE_BYTES) throw new Error("Le fichier doit faire 20 Mo maximum.");
      if (!file) {
        setCategories([blankCategory("Plats")]);
      } else if (isCsvFile(file)) {
        const parsed = parseMenuCsv(await file.text());
        setCategories(toEditableCategories(parsed));
      } else {
        const extension = file.name.toLowerCase().split(".").pop();
        if (!(extension === "pdf" || ["jpg", "jpeg", "png", "webp"].includes(extension ?? ""))) {
          throw new Error("Choisissez un CSV, un PDF ou une image JPG, PNG ou WebP.");
        }
        setCategories([blankCategory("Plats")]);
      }
      setStage("review");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Le fichier n’a pas pu être lu.");
    }
  };

  const discardDraft = () => {
    if (importId) void cancelDraft();
    setImportId(null);
  };

  const addCategory = () => {
    discardDraft();
    setCategories((current) => [...current, blankCategory()]);
  };

  const removeCategory = (categoryIndex: number) => {
    discardDraft();
    setCategories((current) => current.filter((_, index) => index !== categoryIndex));
  };

  const addItem = (categoryIndex: number) => {
    discardDraft();
    setCategories((current) => current.map((category, index) => index === categoryIndex
      ? { ...category, items: [...category.items, blankItem()] }
      : category));
  };

  const removeItem = (categoryIndex: number, itemIndex: number) => {
    discardDraft();
    setCategories((current) => current.map((category, index) => index === categoryIndex
      ? { ...category, items: category.items.filter((_, currentItem) => currentItem !== itemIndex) }
      : category));
  };

  const updateCategoryName = (categoryIndex: number, name: string) => {
    setCategories((current) => current.map((category, index) => index === categoryIndex ? { ...category, name } : category));
  };

  const updateItemField = (categoryIndex: number, itemIndex: number, field: "name" | "description" | "price", value: string) => {
    setCategories((current) => updateItem(current, categoryIndex, itemIndex, (item) => ({
      ...item,
      [field]: field === "price" ? value === "" ? "" : Number(value) : value,
    })));
  };

  const publish = async () => {
    setStage("saving");
    setError("");
    try {
      const prepared = importId
        ? { importId }
        : await postMenuImport<{ importId: string }>({
          action: "prepare",
          code,
          categories: categories.map((category) => ({
            name: category.name,
            items: category.items.map((item) => ({ ...item, price: Number(item.price) })),
          })),
        });
      setImportId(prepared.importId);
      const result = await postMenuImport<{ categories: number; dishes: number }>({
        action: "publish",
        code,
        importId: prepared.importId,
        categories: categories.map((category) => ({
          name: category.name,
          items: category.items.map((item) => ({ ...item, price: Number(item.price) })),
        })),
      });
      reset();
      onOpenChange(false);
      try {
        await onPublished(result.dishes);
        toast.success(`${result.dishes} plats ajoutés au menu. Vous pourrez ajouter les photos plus tard.`);
      } catch (refreshError) {
        toast.success(`${result.dishes} plats enregistrés dans le catalogue.`);
        toast.error(refreshError instanceof Error
          ? `Le catalogue n’a pas renvoyé tous les plats importés : ${refreshError.message}`
          : "Le menu est publié, mais l’affichage du catalogue n’a pas pu être actualisé.");
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "L’enregistrement du catalogue a échoué.");
      setStage("review");
    }
  };

  const invalidMenu = categories.length < 1 || categories.length > 20 || totalItems < 1 || totalItems > 60
    || categories.some((category) => !category.name.trim() || category.name.length > 80 || category.items.length < 1
      || category.items.some((item) => !item.name.trim() || !item.description.trim()
        || item.name.length > 80 || item.description.length > 500
        || item.price === "" || !Number.isInteger(item.price) || item.price < 0 || item.price > 10_000_000))
    || new Set(categories.map((category) => category.name.trim().toLocaleLowerCase("fr-FR"))).size !== categories.length;

  const currentStep = stage === "review" ? 2 : stage === "saving" ? 3 : 1;

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => nextOpen ? onOpenChange(true) : closeDialog()}>
      <DialogContent className="max-h-[94dvh] max-w-3xl overflow-y-auto">
        <DialogHeader className="pr-7">
          <DialogTitle className="flex items-center gap-2 text-left">
            <Upload className="size-5 text-primary" aria-hidden="true" />
            Importer un menu sans IA
          </DialogTitle>
          <DialogDescription className="text-left">
            Importez un CSV ou utilisez votre PDF/photo comme référence, puis vérifiez les plats avant leur ajout au catalogue. Aucune clé ni aucun service IA n’est nécessaire.
          </DialogDescription>
        </DialogHeader>

        <ol aria-label="Étapes d’importation" className="grid gap-2 sm:grid-cols-3">
          {["Importer un CSV ou saisir les plats", "Vérifier et compléter le menu", "Enregistrer dans le catalogue"].map((label, index) => {
            const step = index + 1;
            const complete = stage === "review" && step === 1 || stage === "saving" && step < 3;
            const active = currentStep === step;
            return (
              <li key={step} aria-current={active ? "step" : undefined} className={`flex min-h-14 items-center gap-2 rounded-xl border p-2 text-xs font-semibold ${complete ? "border-success/40 bg-success/10 text-foreground" : active ? "border-primary/50 bg-primary/10 text-foreground" : "text-muted-foreground"}`}>
                <span className={`flex size-7 shrink-0 items-center justify-center rounded-full ${complete ? "bg-success text-success-foreground" : active ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                  {complete ? <Check size={15} aria-hidden="true" /> : step}
                </span>
                <span>{label}</span>
              </li>
            );
          })}
        </ol>

        {stage === "idle" && (
          <div className="space-y-3 rounded-2xl border border-dashed border-primary/40 bg-primary/5 p-4">
            <label className="block text-sm font-semibold" htmlFor="menu-import-file">Fichier CSV, photo du menu ou PDF (facultatif)</label>
            <input
              ref={inputRef}
              id="menu-import-file"
              type="file"
              accept=".csv,text/csv,application/pdf,image/jpeg,image/png,image/webp"
              onChange={(event) => chooseFile(event.currentTarget.files?.[0] ?? null)}
              className="block w-full rounded-xl border bg-background p-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-primary file:px-3 file:py-2 file:font-semibold file:text-primary-foreground"
            />
            <p className="text-xs text-muted-foreground">
              Le CSV est lu directement dans votre navigateur avec les colonnes catégorie, plat, description et prix (exemple d’en-tête : catégorie;plat;description;prix). Pour un PDF ou une photo, saisissez les informations dans l’étape suivante. Rien n’est envoyé à une IA.
            </p>
            {file && <p className="truncate text-sm font-medium">{file.name}</p>}
            <Button type="button" className="w-full" onClick={() => void beginImport()}>
              <FileText aria-hidden="true" /> {file && isCsvFile(file) ? "Importer les plats du CSV" : file ? "Saisir les plats à partir du document" : "Créer le menu manuellement"}
            </Button>
          </div>
        )}

        {busy && (
          <div role="status" aria-live="polite" className="flex items-center gap-3 rounded-2xl border bg-card p-4 text-sm font-medium">
            <LoaderCircle className="size-5 shrink-0 animate-spin text-primary" aria-hidden="true" />
            <span>Enregistrement sécurisé des catégories et des plats…</span>
          </div>
        )}

        {stage === "review" && (
          <div className="space-y-3">
            <div className="rounded-xl bg-muted/70 p-3 text-sm">
              <p className="font-semibold">Vérifiez puis complétez le menu avant publication.</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {categories.length} catégorie{categories.length > 1 ? "s" : ""} · {totalItems} plat{totalItems > 1 ? "s" : ""}. Complétez le nom, la description et le prix de chaque plat. Les photos se rajoutent depuis le catalogue.
              </p>
            </div>

            {file && !isCsvFile(file) && previewUrl && (
              <div className="overflow-hidden rounded-xl border bg-muted/30">
                {file.name.toLowerCase().endsWith(".pdf")
                  ? <iframe src={previewUrl} title="Aperçu du menu PDF" className="h-[34dvh] w-full" />
                  : <img src={previewUrl} alt="Aperçu de la photo du menu" className="mx-auto max-h-[34dvh] max-w-full object-contain" />}
              </div>
            )}
            {file && isCsvFile(file) && <p className="text-xs text-muted-foreground">CSV lu sur cet appareil : {file.name}</p>}

            <div className="flex justify-end">
              <Button type="button" variant="outline" onClick={addCategory} disabled={busy || categories.length >= 20}>
                <Plus aria-hidden="true" /> Ajouter une catégorie
              </Button>
            </div>
            <div className="max-h-[42dvh] space-y-4 overflow-y-auto pr-1">
              {categories.map((category, categoryIndex) => (
                <section key={categoryIndex} className="space-y-3 rounded-2xl border bg-card p-3">
                  <div className="flex items-end gap-2">
                    <label className="block flex-1 text-xs font-bold text-muted-foreground">
                      Catégorie
                      <input value={category.name} onChange={(event) => updateCategoryName(categoryIndex, event.target.value)} maxLength={80} className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm font-semibold text-foreground" />
                    </label>
                    <Button type="button" variant="ghost" size="icon" aria-label="Supprimer la catégorie" onClick={() => removeCategory(categoryIndex)}>
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </div>
                  {category.items.map((item, itemIndex) => (
                    <article key={itemIndex} className="grid gap-3 rounded-xl border bg-background p-3 sm:grid-cols-[110px_1fr]">
                      <div className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-lg bg-muted px-3 text-center text-xs text-muted-foreground">
                        <ImagePlus className="size-7" aria-hidden="true" />
                        <span>Photo à ajouter après publication</span>
                      </div>
                      <div className="grid content-start gap-2 sm:grid-cols-[1fr_130px]">
                        <div className="flex items-end gap-2 sm:col-span-2">
                          <label className="flex-1 text-xs font-semibold text-muted-foreground">
                            Nom du plat
                            <input value={item.name} onChange={(event) => updateItemField(categoryIndex, itemIndex, "name", event.target.value)} maxLength={80} className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm font-semibold text-foreground" />
                          </label>
                          <Button type="button" variant="ghost" size="icon" aria-label="Supprimer le plat" onClick={() => removeItem(categoryIndex, itemIndex)}>
                            <Trash2 aria-hidden="true" />
                          </Button>
                        </div>
                        <label className="text-xs font-semibold text-muted-foreground">
                          Description
                          <textarea value={item.description} onChange={(event) => updateItemField(categoryIndex, itemIndex, "description", event.target.value)} maxLength={500} rows={3} className="mt-1 w-full resize-y rounded-lg border bg-background px-3 py-2 text-sm text-foreground" />
                        </label>
                        <label className="text-xs font-semibold text-muted-foreground">
                          Prix (FCFA)
                          <input type="number" min={0} max={10_000_000} step={1} value={item.price} onChange={(event) => updateItemField(categoryIndex, itemIndex, "price", event.target.value)} className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm font-semibold text-foreground" />
                        </label>
                      </div>
                    </article>
                  ))}
                  <Button type="button" variant="outline" size="sm" onClick={() => addItem(categoryIndex)} disabled={busy || totalItems >= 60}>
                    <Plus aria-hidden="true" /> Ajouter un plat
                  </Button>
                </section>
              ))}
            </div>
          </div>
        )}

        {error && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm font-medium text-destructive">{error}</p>}

        {stage === "review" && (
          <DialogFooter className="gap-2 sm:gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={closeDialog}>Annuler l’import</Button>
            <Button type="button" disabled={busy || invalidMenu} onClick={() => void publish()}>
              Enregistrer le catalogue
            </Button>
          </DialogFooter>
        )}
        {stage === "idle" && (
          <DialogFooter>
            <Button type="button" variant="outline" onClick={closeDialog}>Fermer</Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
