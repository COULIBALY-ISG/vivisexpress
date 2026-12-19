import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ImagePlus, LoaderCircle, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { AccordionSection } from "@/components/accordion-section";
import { DEFAULT_PUBLIC_HERO_SETTINGS, getPublicHeroSettings, savePublicHeroSettings, uploadPublicHeroImage, type PublicHeroSettings } from "@/lib/public-hero.functions";

const fields: { key: "eyebrow" | "headline" | "description" | "availabilityText" | "primaryCtaLabel" | "secondaryCtaLabel" | "imageBadge"; label: string; maxLength: number; multiline?: boolean }[] = [
  { key: "eyebrow", label: "Sur-titre", maxLength: 80 },
  { key: "headline", label: "Titre principal", maxLength: 120 },
  { key: "description", label: "Texte de présentation", maxLength: 320, multiline: true },
  { key: "availabilityText", label: "Message de disponibilité", maxLength: 140 },
  { key: "primaryCtaLabel", label: "Bouton principal", maxLength: 50 },
  { key: "secondaryCtaLabel", label: "Bouton secondaire (laisser vide pour le masquer)", maxLength: 50 },
  { key: "imageBadge", label: "Badge sur l’image", maxLength: 50 },
];
type HeroTextField = (typeof fields)[number]["key"];

function readImage(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const base64 = String(reader.result).split(",")[1];
      base64 ? resolve(base64) : reject(new Error("Image illisible."));
    };
    reader.onerror = () => reject(new Error("Impossible de lire cette image."));
    reader.readAsDataURL(file);
  });
}

export function PublicHeroAdmin({ code }: { code: string }) {
  const load = useServerFn(getPublicHeroSettings);
  const save = useServerFn(savePublicHeroSettings);
  const upload = useServerFn(uploadPublicHeroImage);
  const fileInput = useRef<HTMLInputElement | null>(null);
  const [settings, setSettings] = useState<PublicHeroSettings>(DEFAULT_PUBLIC_HERO_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [imageUrlsText, setImageUrlsText] = useState(DEFAULT_PUBLIC_HERO_SETTINGS.imageUrls.join("\n"));
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void load().then((data) => {
      if (!active) return;
      setSettings(data);
      setImageUrlsText(data.imageUrls.join("\n"));
    }).catch((reason) => {
      if (active) setError(reason instanceof Error ? reason.message : "Chargement de la configuration impossible.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [load]);

  const update = (key: HeroTextField, value: string) => setSettings((current) => ({ ...current, [key]: value }));

  const uploadImages = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!files.length) return;
    const currentUrls = imageUrlsText.split(/\r?\n/).map((url) => url.trim()).filter(Boolean);
    if (currentUrls.length + files.length > 8) {
      toast.error("Le hero peut contenir au maximum 8 images.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const newUrls: string[] = [];
      for (const file of files) {
        if (!(["image/jpeg", "image/png", "image/webp"] as string[]).includes(file.type)) throw new Error("Choisissez des images JPG, PNG ou WebP.");
        if (file.size > 8 * 1024 * 1024) throw new Error("Chaque image doit peser 8 Mo maximum.");
        const base64 = await readImage(file);
        newUrls.push(await upload({ data: { code, fileName: file.name, mimeType: file.type as "image/jpeg" | "image/png" | "image/webp", base64 } }));
      }
      const nextUrls = [...currentUrls, ...newUrls];
      setSettings((current) => ({ ...current, imageUrls: nextUrls }));
      setImageUrlsText(nextUrls.join("\n"));
      toast.success(`${newUrls.length} image${newUrls.length > 1 ? "s ajoutées" : " ajoutée"} au hero.`);
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Import des images impossible.";
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  const persist = async () => {
    setBusy(true);
    setError("");
    try {
      const imageUrls = imageUrlsText.split(/\r?\n/).map((url) => url.trim()).filter(Boolean);
      const saved = await save({ data: { code, ...settings, imageUrls } });
      setSettings(saved);
      setImageUrlsText(saved.imageUrls.join("\n"));
      toast.success("Le hero de l’accueil a été mis à jour.");
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Enregistrement du hero impossible.";
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AccordionSection title="Hero de la page d’accueil" leading={<ImagePlus className="size-5" aria-hidden="true" />} className="mt-4 rounded-3xl border bg-card p-4 shadow-sm sm:p-5" headerClassName="min-h-12" contentClassName="pt-4">
      <p className="mb-4 text-sm text-muted-foreground">Textes, appels à l’action et images du carrousel public.</p>
      {error && <p role="alert" className="mb-4 rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
      {loading ? <p role="status" className="py-5 text-sm text-muted-foreground">Chargement du hero…</p> : <div className="space-y-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {fields.map(({ key, label, maxLength, multiline }) => <label key={key} className={`grid min-w-0 gap-1.5 text-sm font-semibold ${multiline ? "sm:col-span-2" : ""}`}>
            {label}
            {multiline ? <textarea value={settings[key]} maxLength={maxLength} onChange={(event) => update(key, event.target.value)} rows={3} className="min-h-24 w-full resize-y rounded-xl border border-input bg-background px-3 py-2 font-normal text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" /> : <input value={settings[key]} maxLength={maxLength} onChange={(event) => update(key, event.target.value)} className="min-h-11 w-full rounded-xl border border-input bg-background px-3 py-2 font-normal text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />}
            <span className="text-right text-xs font-normal text-muted-foreground">{settings[key].length}/{maxLength}</span>
          </label>)}
        </div>

        <section aria-label="Images du hero" className="space-y-3 rounded-2xl border bg-background p-3 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h3 className="text-base font-bold text-foreground">Images du carrousel</h3><p className="text-xs text-muted-foreground">JPG, PNG ou WebP · 8 Mo maximum par image · 8 images maximum</p></div>
            <Button type="button" variant="outline" disabled={busy || settings.imageUrls.length >= 8} onClick={() => fileInput.current?.click()} className="min-h-11 rounded-xl"><ImagePlus className="size-4" />Ajouter des images</Button>
            <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={(event) => void uploadImages(event)} />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {settings.imageUrls.map((url, index) => <div key={`${url}-${index}`} className="group relative min-w-0 overflow-hidden rounded-xl border bg-card">
              <img src={url} alt={`Aperçu ${index + 1} du hero`} className="aspect-[4/3] w-full object-cover" />
              <span className="block truncate px-2 py-1.5 text-xs text-muted-foreground">Image {index + 1}</span>
              <button type="button" disabled={settings.imageUrls.length === 1} aria-label={`Retirer l’image ${index + 1}`} onClick={() => {
                const next = settings.imageUrls.filter((_, itemIndex) => itemIndex !== index);
                setSettings((current) => ({ ...current, imageUrls: next }));
                setImageUrlsText(next.join("\n"));
              }} className="absolute right-2 top-2 grid size-9 place-items-center rounded-full bg-background/95 text-destructive shadow-sm transition-colors hover:bg-destructive hover:text-destructive-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"><Trash2 className="size-4" aria-hidden="true" /></button>
            </div>)}
          </div>
          <label className="grid gap-1.5 text-sm font-semibold">Ou coller des liens d’images HTTPS (un par ligne)
            <textarea value={imageUrlsText} onChange={(event) => setImageUrlsText(event.target.value)} rows={3} className="min-h-20 w-full resize-y rounded-xl border border-input bg-background px-3 py-2 font-normal text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
            <span className="text-xs font-normal text-muted-foreground">Les liens ajoutés ici remplaceront la liste d’images au prochain enregistrement.</span>
          </label>
        </section>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-4">
          <Button type="button" variant="outline" disabled={busy} onClick={() => { setSettings(DEFAULT_PUBLIC_HERO_SETTINGS); setImageUrlsText(DEFAULT_PUBLIC_HERO_SETTINGS.imageUrls.join("\n")); }}>Valeurs par défaut</Button>
          <Button type="button" disabled={busy} onClick={() => void persist()} className="min-h-11 rounded-xl">{busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Save className="size-4" aria-hidden="true" />}{busy ? "Enregistrement…" : "Enregistrer le hero"}</Button>
        </div>
      </div>}
    </AccordionSection>
  );
}
