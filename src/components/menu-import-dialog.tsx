import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { FileText, LoaderCircle, Upload } from "lucide-react";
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
import { parseMenuDocument } from "@/lib/menu-import-document";
import { importRestaurantMenu } from "@/lib/restaurant.functions";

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
  const importMenu = useServerFn(importRestaurantMenu);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const importGuardRef = useRef(false);

  const reset = () => {
    setFile(null);
    setProgress("");
    setError("");
    if (inputRef.current) inputRef.current.value = "";
  };

  const closeDialog = () => {
    if (busy) return;
    reset();
    onOpenChange(false);
  };

  const importFile = async () => {
    if (importGuardRef.current) return;
    if (!file) {
      setError("Choisissez le fichier du menu à importer.");
      return;
    }
    importGuardRef.current = true;
    setBusy(true);
    setError("");
    try {
      const categories = await parseMenuDocument(file, setProgress);
      const dishCount = categories.reduce((total, category) => total + category.items.length, 0);
      setProgress(`${dishCount} plat${dishCount > 1 ? "s" : ""} reconnu${dishCount > 1 ? "s" : ""} · ajout au menu…`);

      const result = await importMenu({ data: { code, categories } });
      reset();
      onOpenChange(false);
      try {
        await onPublished(result.dishes);
        toast.success(`${result.dishes} plats ajoutés au menu. Vous pouvez maintenant les modifier dans le catalogue.`);
      } catch (refreshError) {
        toast.success(`${result.dishes} plats enregistrés dans le catalogue.`);
        toast.error(refreshError instanceof Error
          ? `Le catalogue n’a pas pu s’actualiser : ${refreshError.message}`
          : "Les plats sont enregistrés, mais l’affichage du catalogue n’a pas pu s’actualiser.");
      }
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "L’import automatique du menu a échoué.";
      setError(message);
      toast.error(message);
    } finally {
      importGuardRef.current = false;
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => nextOpen ? onOpenChange(true) : closeDialog()}>
      <DialogContent className="max-h-[94dvh] max-w-2xl overflow-y-auto">
        <DialogHeader className="pr-7">
          <DialogTitle className="flex items-center gap-2 text-left">
            <Upload className="size-5 text-primary" aria-hidden="true" />
            Importer un menu automatiquement
          </DialogTitle>
          <DialogDescription className="text-left">
            Choisissez un CSV, un PDF ou une photo. Les noms, catégories et prix sont détectés automatiquement, puis les plats sont ajoutés au menu et modifiables dans le catalogue.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 rounded-2xl border border-dashed border-primary/40 bg-primary/5 p-4">
          <label className="block text-sm font-semibold" htmlFor="menu-import-file">Fichier du menu</label>
          <input
            ref={inputRef}
            id="menu-import-file"
            type="file"
            accept=".csv,text/csv,application/pdf,image/jpeg,image/png,image/webp"
            disabled={busy}
            onChange={(event) => {
              setFile(event.currentTarget.files?.[0] ?? null);
              setProgress("");
              setError("");
            }}
            className="block w-full rounded-xl border bg-background p-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-primary file:px-3 file:py-2 file:font-semibold file:text-primary-foreground"
          />
          {file && (
            <p className="flex items-center gap-2 truncate text-sm font-medium text-foreground">
              <FileText aria-hidden="true" className="size-4 shrink-0 text-primary" />
              <span className="truncate">{file.name}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{(file.size / (1024 * 1024)).toFixed(1)} Mo</span>
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            Le fichier est lu automatiquement. Les données reconnues sont enregistrées dans le menu ; vous pourrez modifier les noms, prix et catégories ensuite.
          </p>
        </div>

        {busy && (
          <div role="status" aria-live="polite" className="flex items-center gap-3 rounded-xl border bg-card p-3 text-sm font-medium">
            <LoaderCircle className="size-5 shrink-0 animate-spin text-primary" aria-hidden="true" />
            <span>{progress || "Lecture et ajout du menu…"}</span>
          </div>
        )}
        {error && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm font-medium text-destructive">{error}</p>}

        <DialogFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="outline" disabled={busy} onClick={closeDialog}>Fermer</Button>
          <Button type="button" disabled={busy || !file} onClick={() => void importFile()}>
            {busy ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Upload aria-hidden="true" />}
            {busy ? "Importation…" : "Importer et créer les plats"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
