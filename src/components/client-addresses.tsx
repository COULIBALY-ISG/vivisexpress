import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Briefcase, Home, MapPin, Navigation, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DELIVERY_ZONES } from "@/lib/delivery-pricing";
import { deleteClientAddress, listClientAddresses, saveClientAddress, setDefaultClientAddress, type ClientAddress } from "@/lib/client-addresses.functions";
import { listActiveDeliveryNeighborhoods } from "@/lib/admin-operations.functions";
import { focusFirstInvalidField, FormFieldFeedback, FormValidationSummary, type FormValidationIssue } from "@/components/form-feedback";

type AddressIconType = ClientAddress["iconType"];
type AddressTouchedFields = { label?: boolean; neighborhood?: boolean; landmark?: boolean };
const ADDRESS_TYPES: { value: AddressIconType; label: string; icon: typeof Home }[] = [
  { value: "home", label: "Maison", icon: Home },
  { value: "work", label: "Bureau", icon: Briefcase },
  { value: "other", label: "Autre", icon: MapPin },
];

function defaultNeighborhoods() {
  return DELIVERY_ZONES.flatMap((zone) => zone.quartiers);
}

export function ClientAddresses({ code }: { code: string }) {
  const listAddresses = useServerFn(listClientAddresses);
  const saveAddress = useServerFn(saveClientAddress);
  const setDefault = useServerFn(setDefaultClientAddress);
  const deleteAddress = useServerFn(deleteClientAddress);
  const loadNeighborhoods = useServerFn(listActiveDeliveryNeighborhoods);
  const [addresses, setAddresses] = useState<ClientAddress[]>([]);
  const [neighborhoods, setNeighborhoods] = useState<string[]>(defaultNeighborhoods());
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingAddress, setEditingAddress] = useState<ClientAddress | null>(null);
  const [iconType, setIconType] = useState<AddressIconType>("home");
  const [label, setLabel] = useState("Maison");
  const [neighborhood, setNeighborhood] = useState("");
  const [landmark, setLandmark] = useState("");
  const [position, setPosition] = useState<{ lat: number; lng: number } | null>(null);
  const [isDefault, setIsDefault] = useState(false);
  const [gpsMessage, setGpsMessage] = useState("");
  const [formError, setFormError] = useState("");
  const [validationAttempted, setValidationAttempted] = useState(false);
  const [touchedFields, setTouchedFields] = useState<AddressTouchedFields>({});
  const [saving, setSaving] = useState(false);

  const refresh = async () => {
    setLoadError("");
    try {
      setAddresses(await listAddresses({ data: { code } }));
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Impossible de charger vos adresses.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    void listAddresses({ data: { code } })
      .then((rows) => { if (active) setAddresses(rows); })
      .catch((error) => { if (active) setLoadError(error instanceof Error ? error.message : "Impossible de charger vos adresses."); })
      .finally(() => { if (active) setLoading(false); });
    void loadNeighborhoods({ data: { code } })
      .then((rows) => {
        if (!active) return;
        const configured = rows.map((row: any) => row.quartier);
        if (configured.length > 0) setNeighborhoods([...new Set([...configured, ...defaultNeighborhoods()])]);
      })
      .catch(() => { /* The built-in Korhogo list remains available. */ });
    return () => { active = false; };
  }, [code, listAddresses, loadNeighborhoods]);

  const neighborhoodOptions = useMemo(
    () => [...new Set([...neighborhoods, ...addresses.map((address) => address.neighborhood)])].sort((left, right) => left.localeCompare(right, "fr")),
    [addresses, neighborhoods],
  );

  const openAdd = () => {
    setEditingAddress(null);
    setIconType("home");
    setLabel("Maison");
    setNeighborhood("");
    setLandmark("");
    setPosition(null);
    setIsDefault(addresses.length === 0);
    setGpsMessage("");
    setFormError("");
    setValidationAttempted(false);
    setTouchedFields({});
    setFormOpen(true);
  };

  const openEdit = (address: ClientAddress) => {
    setEditingAddress(address);
    setIconType(address.iconType);
    setLabel(address.label);
    setNeighborhood(address.neighborhood);
    setLandmark(address.landmark);
    setPosition(address.latitude !== null && address.longitude !== null ? { lat: address.latitude, lng: address.longitude } : null);
    setIsDefault(address.isDefault);
    setGpsMessage("");
    setFormError("");
    setValidationAttempted(false);
    setTouchedFields({});
    setFormOpen(true);
  };

  const save = async () => {
    setFormError("");
    setValidationAttempted(true);
    const issues: FormValidationIssue[] = [
      ...(iconType === "other" && !label.trim() ? [{ id: "client-address-label", label: "Nom de l’adresse", message: "Donnez un nom à cette adresse." }] : []),
      ...(!neighborhood.trim() ? [{ id: "client-address-neighborhood", label: "Quartier", message: "Choisissez votre quartier." }] : []),
      ...(!landmark.trim() ? [{ id: "client-address-landmark", label: "Point de repère", message: "Indiquez un point de repère précis." }] : []),
    ];
    if (issues.length > 0) {
      focusFirstInvalidField(issues);
      return;
    }
    setSaving(true);
    try {
      await saveAddress({ data: {
        code,
        ...(editingAddress ? { id: editingAddress.id } : {}),
        iconType,
        label: iconType === "home" ? "Maison" : iconType === "work" ? "Bureau" : label.trim(),
        neighborhood: neighborhood.trim(),
        landmark: landmark.trim(),
        latitude: position?.lat ?? null,
        longitude: position?.lng ?? null,
        isDefault,
      } });
      await refresh();
      setFormOpen(false);
      toast.success(editingAddress ? "Adresse mise à jour" : "Adresse enregistrée");
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Impossible d’enregistrer cette adresse.");
    } finally {
      setSaving(false);
    }
  };

  const makeDefault = async (address: ClientAddress) => {
    setBusyId(address.id);
    try {
      await setDefault({ data: { code, id: address.id } });
      await refresh();
      toast.success(`${address.label} est maintenant votre adresse par défaut`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Impossible de définir cette adresse par défaut.");
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (address: ClientAddress) => {
    if (!window.confirm(`Supprimer l’adresse « ${address.label} » ?`)) return;
    setBusyId(address.id);
    try {
      await deleteAddress({ data: { code, id: address.id } });
      await refresh();
      toast.success("Adresse supprimée");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Impossible de supprimer cette adresse.");
    } finally {
      setBusyId(null);
    }
  };

  const useCurrentPosition = () => {
    if (!navigator.geolocation) {
      setGpsMessage("Le GPS n’est pas disponible sur cet appareil.");
      return;
    }
    setGpsMessage("Recherche de votre position…");
    navigator.geolocation.getCurrentPosition(
      (result) => {
        setPosition({ lat: result.coords.latitude, lng: result.coords.longitude });
        setGpsMessage("Position enregistrée avec cette adresse.");
      },
      () => setGpsMessage("Position indisponible. Autorisez le GPS ou continuez sans coordonnées."),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 },
    );
  };

  return (
    <section aria-labelledby="client-addresses-title" className="space-y-4 rounded-3xl border bg-card p-4 shadow-sm sm:p-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="client-addresses-title" className="text-lg font-bold">Mes adresses</h2>
          <p className="mt-1 text-sm text-muted-foreground">Retrouvez vos adresses au moment de commander.</p>
        </div>
        <Button type="button" onClick={openAdd} className="min-h-11"><Plus className="size-4" />Ajouter une adresse</Button>
      </header>

      {loading && <p role="status" className="py-5 text-center text-sm text-muted-foreground">Chargement des adresses…</p>}
      {!loading && loadError && <div role="alert" className="rounded-2xl bg-destructive/10 p-3 text-sm text-destructive">{loadError}<Button type="button" variant="outline" size="sm" className="ml-2" onClick={() => void refresh()}>Réessayer</Button></div>}
      {!loading && !loadError && addresses.length === 0 && <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">Aucune adresse enregistrée pour le moment.</p>}

      {!loading && !loadError && addresses.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {addresses.map((address) => {
            const Icon = ADDRESS_TYPES.find((type) => type.value === address.iconType)?.icon ?? MapPin;
            return (
              <article key={address.id} className="min-w-0 rounded-2xl border border-border bg-background p-4">
                <div className="flex items-start gap-3">
                  <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary"><Icon className="size-5" aria-hidden="true" /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate font-bold">{address.label}</h3>
                      {address.isDefault && <span className="inline-flex items-center gap-1 rounded-full bg-success/10 px-2 py-1 text-[10px] font-bold text-success"><Star className="size-3 fill-current" aria-hidden="true" />Par défaut</span>}
                    </div>
                    <p className="mt-1 flex items-start gap-1.5 text-sm"><MapPin className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" /><span className="break-words">{address.neighborhood}</span></p>
                    <p className="mt-1 break-words text-xs text-muted-foreground">{address.landmark}</p>
                    {address.latitude !== null && address.longitude !== null && <p className="mt-1 text-[10px] text-muted-foreground">GPS {address.latitude.toFixed(5)}, {address.longitude.toFixed(5)}</p>}
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2 border-t pt-3">
                  {!address.isDefault && <Button type="button" variant="outline" size="sm" disabled={busyId !== null} onClick={() => void makeDefault(address)}>Définir par défaut</Button>}
                  <Button type="button" variant="ghost" size="sm" disabled={busyId !== null} onClick={() => openEdit(address)}><Pencil className="size-3.5" />Modifier</Button>
                  <Button type="button" variant="ghost" size="sm" className="ml-auto text-destructive hover:text-destructive" disabled={busyId !== null} onClick={() => void remove(address)}><Trash2 className="size-3.5" />Supprimer</Button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-h-[92dvh] w-[calc(100vw-1rem)] max-w-xl overflow-y-auto rounded-3xl p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle>{editingAddress ? "Modifier l’adresse" : "Ajouter une adresse"}</DialogTitle>
            <DialogDescription>Enregistrez un lieu pour le sélectionner rapidement lors du checkout.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <fieldset className="space-y-2">
              <legend className="text-sm font-semibold">Type d’adresse</legend>
              <div className="grid grid-cols-3 gap-2">
                {ADDRESS_TYPES.map((type) => {
                  const Icon = type.icon;
                  return <button key={type.value} type="button" aria-pressed={iconType === type.value} onClick={() => { setIconType(type.value); if (type.value !== "other") setLabel(type.label); else if (label === "Maison" || label === "Bureau") setLabel(""); }} className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${iconType === type.value ? "border-primary bg-primary/10 text-primary" : "bg-background hover:bg-muted"}`}><Icon className="size-4" aria-hidden="true" />{type.label}</button>;
                })}
              </div>
            </fieldset>
            {iconType === "other" && <FormFieldFeedback id="client-address-label" label="Nom de l’adresse" required value={label} error={validationAttempted || touchedFields.label ? (!label.trim() ? "Donnez un nom à cette adresse." : undefined) : undefined} valid={Boolean(label.trim())}><input autoFocus value={label} onBlur={() => setTouchedFields((current) => ({ ...current, label: true }))} onChange={(event) => setLabel(event.target.value)} maxLength={60} placeholder="Ex. École, Famille" className="min-h-11 w-full rounded-xl border bg-background px-3 font-normal" /></FormFieldFeedback>}
            <FormFieldFeedback id="client-address-neighborhood" label="Quartier" required value={neighborhood} error={validationAttempted || touchedFields.neighborhood ? (!neighborhood.trim() ? "Choisissez votre quartier." : undefined) : undefined} valid={Boolean(neighborhood.trim())}><select required value={neighborhood} onBlur={() => setTouchedFields((current) => ({ ...current, neighborhood: true }))} onChange={(event) => setNeighborhood(event.target.value)} className="min-h-11 w-full rounded-xl border bg-background px-3 font-normal"><option value="">Choisissez votre quartier</option>{neighborhoodOptions.map((option) => <option key={option} value={option}>{option}</option>)}</select></FormFieldFeedback>
            <FormFieldFeedback id="client-address-landmark" label="Point de repère précis" required value={landmark} error={validationAttempted || touchedFields.landmark ? (!landmark.trim() ? "Indiquez un point de repère précis." : undefined) : undefined} valid={Boolean(landmark.trim())}><input value={landmark} onBlur={() => setTouchedFields((current) => ({ ...current, landmark: true }))} onChange={(event) => setLandmark(event.target.value)} required maxLength={180} placeholder="Ex. en face de la boulangerie, portail vert…" className="min-h-11 w-full rounded-xl border bg-background px-3 font-normal" /></FormFieldFeedback>
            <div className="space-y-2">
              <Button type="button" variant="outline" className="min-h-11 w-full" onClick={useCurrentPosition}><Navigation className="size-4" />Enregistrer ma position GPS actuelle</Button>
              {gpsMessage && <p role="status" className="text-xs text-muted-foreground">{gpsMessage}</p>}
              {position && <p className="rounded-xl bg-secondary/70 p-2 text-xs text-muted-foreground">GPS : {position.lat.toFixed(5)}, {position.lng.toFixed(5)}</p>}
            </div>
            <label className="flex min-h-11 items-center gap-3 rounded-xl border px-3 py-2 text-sm font-medium"><input type="checkbox" checked={isDefault} onChange={(event) => setIsDefault(event.target.checked)} className="size-4 accent-primary" />Définir comme adresse par défaut</label>
            {formError && <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{formError}</p>}
            {validationAttempted && <FormValidationSummary issues={[
              ...(iconType === "other" && !label.trim() ? [{ id: "client-address-label", label: "Nom de l’adresse" }] : []),
              ...(!neighborhood.trim() ? [{ id: "client-address-neighborhood", label: "Quartier" }] : []),
              ...(!landmark.trim() ? [{ id: "client-address-landmark", label: "Point de repère" }] : []),
            ]} />}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><Button type="button" variant="outline" onClick={() => setFormOpen(false)}>Annuler</Button><Button type="button" disabled={saving} onClick={() => void save()}>{saving ? "Enregistrement…" : "Enregistrer l’adresse"}</Button></div>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
