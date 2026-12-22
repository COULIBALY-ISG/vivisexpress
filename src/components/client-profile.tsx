import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Camera, Check, Copy, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  getCustomerProfile,
  saveCustomerProfile,
  saveCustomerProfilePhoto,
} from "@/lib/customer-profile.functions";
import { focusFirstInvalidField, FormFieldFeedback, FormValidationSummary } from "@/components/form-feedback";

type CustomerProfile = {
  name: string;
  email: string | null;
  phone: string | null;
  postalAddress: string | null;
  photoUrl: string | null;
};

type CompressedProfilePhoto = {
  base64: string;
  mimeType: "image/jpeg" | "image/webp";
};

async function compressProfilePhoto(file: File): Promise<CompressedProfilePhoto> {
  if (!file.type.startsWith("image/")) throw new Error("Choisissez un fichier image");
  if (file.size > 12_000_000) throw new Error("La photo dépasse 12 Mo");
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = objectUrl;
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("Image illisible"));
    });
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Compression photo non disponible");
    for (const maxDimension of [800, 640, 512, 400, 320]) {
      const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const mimeType of ["image/webp", "image/jpeg"] as const) {
        for (const quality of [0.78, 0.68, 0.58, 0.48]) {
          const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mimeType, quality));
          if (!blob || blob.type !== mimeType || blob.size > 700_000) continue;
          return await new Promise<CompressedProfilePhoto>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
              const base64 = String(reader.result).split(",")[1];
              if (!base64) reject(new Error("Photo invalide"));
              else resolve({ base64, mimeType });
            };
            reader.onerror = () => reject(new Error("Lecture de la photo impossible"));
            reader.readAsDataURL(blob);
          });
        }
      }
    }
    throw new Error("Photo trop lourde après compression, choisissez une image plus simple");
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function ClientProfilePage({
  code,
  onNameUpdated,
  onPhotoUpdated,
}: {
  code: string;
  onNameUpdated: (name: string) => void;
  onPhotoUpdated: (url: string | null) => void;
}) {
  const loadProfile = useServerFn(getCustomerProfile);
  const saveProfile = useServerFn(saveCustomerProfile);
  const savePhoto = useServerFn(saveCustomerProfilePhoto);
  const photoInput = useRef<HTMLInputElement>(null);
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [name, setName] = useState("");
  const [postalAddress, setPostalAddress] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingPhoto, setSavingPhoto] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);
  const [error, setError] = useState("");
  const [validationAttempted, setValidationAttempted] = useState(false);
  const [nameTouched, setNameTouched] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const result = await loadProfile({ data: { code } });
      setProfile(result);
      setName(result.name);
      setPostalAddress(result.postalAddress ?? "");
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Impossible de charger votre profil");
    } finally {
      setLoading(false);
    }
  }, [code, loadProfile]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setValidationAttempted(true);
    if (name.trim().length < 2) {
      focusFirstInvalidField([{ id: "client-profile-name", label: "Nom affiché", message: "Saisissez au moins 2 caractères." }]);
      return;
    }
    setSaving(true);
    setError("");
    try {
      const result = await saveProfile({ data: { code, name: name.trim(), postalAddress: postalAddress.trim() } });
      setName(result.name);
      setPostalAddress(result.postalAddress ?? "");
      setProfile((current) => current ? { ...current, name: result.name, postalAddress: result.postalAddress } : current);
      onNameUpdated(result.name);
      toast.success("Profil mis à jour");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Impossible d’enregistrer votre profil");
    } finally {
      setSaving(false);
    }
  };

  const uploadPhoto = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file || savingPhoto) return;
    setSavingPhoto(true);
    setError("");
    try {
      const photo = await compressProfilePhoto(file);
      const result = await savePhoto({ data: { code, ...photo } });
      setProfile((current) => current ? { ...current, photoUrl: result.url } : current);
      onPhotoUpdated(result.url);
      toast.success("Photo de profil mise à jour");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Impossible de mettre à jour la photo");
    } finally {
      setSavingPhoto(false);
    }
  };

  const copyCode = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
      } else {
        const input = document.createElement("textarea");
        input.value = code;
        input.style.position = "fixed";
        input.style.opacity = "0";
        document.body.append(input);
        input.select();
        document.execCommand("copy");
        input.remove();
      }
      setCodeCopied(true);
      toast.success("Code VIVIS copié");
    } catch {
      setError("Copie impossible. Vous pouvez sélectionner le code pour le copier.");
    }
  };

  return (
    <section className="rounded-3xl border bg-card p-5 text-card-foreground shadow-soft sm:p-6">
      <div className="mb-5">
        <h2 className="text-xl font-bold">Mon profil</h2>
        <p className="mt-1 text-sm text-muted-foreground">Modifiez votre nom et ajoutez une photo pour personnaliser votre compte.</p>
      </div>

      {loading ? (
        <p role="status" className="text-sm text-muted-foreground">Chargement de votre profil…</p>
      ) : error && !profile ? (
        <div className="space-y-3">
          <p role="alert" className="text-sm text-destructive">{error}</p>
          <Button type="button" variant="outline" onClick={() => void refresh()}>Réessayer</Button>
        </div>
      ) : profile ? (
        <div className="space-y-5">
          <div className="flex flex-col items-center gap-3 rounded-2xl bg-muted/60 p-5">
            <div className="flex size-28 items-center justify-center overflow-hidden rounded-full border-4 border-background bg-primary/10 text-primary shadow-sm">
              {profile.photoUrl ? (
                <img src={profile.photoUrl} alt={`Photo de profil de ${profile.name}`} className="size-full object-cover" />
              ) : (
                <UserRound aria-hidden="true" className="size-12" />
              )}
            </div>
            <input
              ref={photoInput}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              aria-label="Choisir une photo de profil"
              onChange={(event) => void uploadPhoto(event)}
            />
            <Button type="button" variant="outline" disabled={savingPhoto} onClick={() => photoInput.current?.click()}>
              <Camera className="size-4" />
              {savingPhoto ? "Envoi de la photo…" : profile.photoUrl ? "Changer ma photo" : "Ajouter ma photo"}
            </Button>
            <p className="text-center text-xs text-muted-foreground">JPG, PNG ou WebP · jusqu’à 12 Mo avant compression</p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/20 bg-primary/5 p-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Mon Code VIVIS</p>
              <p className="mt-1 select-all font-mono text-lg font-extrabold tracking-wider text-primary">{code}</p>
            </div>
            <Button type="button" variant="outline" onClick={() => void copyCode()}>
              {codeCopied ? <Check className="size-4" /> : <Copy className="size-4" />}
              {codeCopied ? "Copié" : "Copier le code"}
            </Button>
          </div>

          <form noValidate onSubmit={(event) => void submit(event)} className="space-y-4">
            <FormFieldFeedback id="client-profile-name" label="Nom affiché" required value={name} error={validationAttempted || nameTouched ? (name.trim().length < 2 ? "Saisissez au moins 2 caractères." : undefined) : undefined} valid={name.trim().length >= 2}>
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                onBlur={() => setNameTouched(true)}
                maxLength={80}
                minLength={2}
                required
                autoComplete="name"
                className="mt-1 min-h-11 w-full rounded-xl border bg-background px-3 py-2.5 font-normal text-foreground"
              />
            </FormFieldFeedback>
            {profile.email && (
              <FormFieldFeedback id="client-profile-email" label="Adresse e-mail" value={profile.email} valid>
                <input value={profile.email} readOnly className="mt-1 min-h-11 w-full rounded-xl border bg-muted px-3 py-2.5 font-normal text-foreground" />
              </FormFieldFeedback>
            )}
            {profile.phone && (
              <FormFieldFeedback id="client-profile-phone" label="Téléphone de contact" value={profile.phone} valid>
                <input value={profile.phone} readOnly className="mt-1 min-h-11 w-full rounded-xl border bg-muted px-3 py-2.5 font-normal text-foreground" />
              </FormFieldFeedback>
            )}
            <FormFieldFeedback id="client-profile-postal-address" label={<>Adresse postale <span className="font-normal text-muted-foreground">(facultatif)</span></>} value={postalAddress}>
              <input
                value={postalAddress}
                onChange={(event) => setPostalAddress(event.target.value)}
                maxLength={120}
                autoComplete="street-address"
                placeholder="Ex. BP 412 Korhogo"
                className="mt-1 min-h-11 w-full rounded-xl border bg-background px-3 py-2.5 font-normal text-foreground"
              />
            </FormFieldFeedback>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            {validationAttempted && name.trim().length < 2 && <FormValidationSummary issues={[{ id: "client-profile-name", label: "Nom affiché" }]} />}
            <Button type="submit" disabled={saving} className="w-full">
              {saving ? "Enregistrement…" : "Enregistrer les modifications"}
            </Button>
          </form>
        </div>
      ) : null}
    </section>
  );
}
