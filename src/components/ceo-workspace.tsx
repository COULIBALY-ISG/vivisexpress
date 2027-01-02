import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  Activity, AlertTriangle, ArrowDownToLine, Bell, Bike, Building2, Check, CircleDollarSign,
  Clock3, FileText, KeyRound, MapPin, MessageCircle, Plus, RefreshCw, Save, Search, Send, ShieldAlert, ShieldCheck,
  Store, TrendingUp, UserRound, Wallet, Volume2, VolumeX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { RoleSwitcher, type SwitchableRole } from "@/components/role-switcher";
import { DriverGpsTracker } from "@/components/driver-gps-tracker";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DriverPayments } from "@/components/driver-payments";
import { DriverPickupDiscipline, PickupSupervisionPanel } from "@/components/pickup-supervision";
import { createRestaurant } from "@/lib/restaurant.functions";
import { getWallets } from "@/lib/orders.functions";
import { getDriverProfile } from "@/lib/driver-profiles.functions";
import { getCurrentSession, logoutCurrentSession, switchCeoRoleView } from "@/lib/access.functions";
import {
  addCeoDriverNote, createCeoDriver, createCeoExpense, createCeoProspect, getCeoWorkspaceData,
  getCeoProfile, linkCeoDriverProfile, linkCeoRestaurantProfile, linkCeoProspectPartner, markCeoSettlementPaid, recordCeoContact, saveCeoProfile, saveCeoProfilePhoto, sendCeoOrderAlert,
  setCeoDriverActive, updateCeoProspectStatus,
} from "@/lib/ceo.functions";
import { BUSINESS_CATEGORIES, businessCategoryLabel, businessSpecialtyLabel, type BusinessCategoryId } from "@/lib/business-categories";
import { fcfa } from "@/lib/vivis";

type TabId = "radar" | "drivers" | "crm" | "pay" | "accounts" | "whatsapp" | "profile";
type ContactKind = "commerce" | "prospect" | "livreur" | "client" | "admin";
type CeoContact = { id: string; kind: ContactKind; name: string; phone: string; quartier: string; badge: string; subline: string; code?: string; active?: boolean; lastContact?: string };
type ExpenseCategory = "carburant" | "communication" | "materiel" | "autre";

const tabs: { id: TabId; label: string; icon: typeof Activity }[] = [
  { id: "radar", label: "Radar", icon: Activity },
  { id: "drivers", label: "Livreurs", icon: Bike },
  { id: "crm", label: "Commerces & CRM", icon: Store },
  { id: "pay", label: "Paie", icon: Wallet },
  { id: "accounts", label: "Compta", icon: FileText },
  { id: "whatsapp", label: "WhatsApp", icon: MessageCircle },
  { id: "profile", label: "Profil", icon: UserRound },
];

const localDate = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Abidjan", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const get = (key: string) => parts.find((item) => item.type === key)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
};
const shortDate = (value?: string | null) => value ? new Intl.DateTimeFormat("fr-CI", { dateStyle: "medium", timeZone: "Africa/Abidjan" }).format(new Date(value)) : "—";
const shortTime = (value?: string | null) => value ? new Intl.DateTimeFormat("fr-CI", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Abidjan" }).format(new Date(value)) : "—";
const fieldClass = "mt-1 w-full rounded-xl border border-[#ead8ce] bg-white px-3 py-2.5 text-sm text-[#362b27] outline-none transition focus:border-[#bd6346] focus:ring-2 focus:ring-[#bd6346]/15";
const cardClass = "rounded-[1.4rem] border border-[#f0dfd5] bg-white p-4 shadow-[0_8px_24px_-20px_rgba(101,50,30,.35)] sm:p-5";

function normalizeWhatsapp(value: string) {
  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("225")) digits = digits.slice(3);
  if (digits.length === 10) return `225${digits}`;
  if (digits.length === 9 || digits.length === 8) return `225${digits}`;
  return "";
}
function playAlarmTone() {
  try {
    const AudioContextClass = window.AudioContext ?? (window as any).webkitAudioContext;
    if (!AudioContextClass) return;
    const context = new AudioContextClass();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "sine"; oscillator.frequency.value = 880;
    gain.gain.setValueAtTime(0.08, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.45);
    oscillator.connect(gain); gain.connect(context.destination); oscillator.start(); oscillator.stop(context.currentTime + 0.45);
    oscillator.onended = () => void context.close();
  } catch { /* Audio is optional; visual alerts remain active. */ }
}
function statusLabel(status: string) {
  return ({ a_demarcher: "À démarcher", visite_demo: "Visite / démo", reflexion: "En réflexion", valide: "Validé", converti: "Partenaire créé" } as Record<string, string>)[status] ?? status;
}
function statusTone(status: string) {
  if (status === "converti" || status === "valide") return "bg-emerald-50 text-emerald-700";
  if (status === "reflexion") return "bg-amber-50 text-amber-800";
  return "bg-[#fff2e9] text-[#9e4c32]";
}

async function compressCeoProfilePhoto(file: File) {
  if (!file.type.startsWith("image/")) throw new Error("Choisissez un fichier image.");
  if (file.size > 12_000_000) throw new Error("La photo ne doit pas dépasser 12 Mo.");
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = objectUrl;
    try { await image.decode(); } catch { throw new Error("Cette image ne peut pas être lue."); }
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Compression photo non disponible.");
    for (const maxDimension of [960, 800, 640, 512, 400, 320]) {
      const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const mimeType of ["image/webp", "image/jpeg"] as const) {
        for (const quality of [0.8, 0.72, 0.64, 0.56, 0.48]) {
          const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mimeType, quality));
          if (!blob || blob.type !== mimeType || blob.size > 350_000) continue;
          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
              const value = String(reader.result).split(",")[1];
              if (value) resolve(value);
              else reject(new Error("Photo invalide."));
            };
            reader.onerror = () => reject(new Error("Lecture de la photo impossible."));
            reader.readAsDataURL(blob);
          });
          return { base64, mimeType };
        }
      }
    }
    throw new Error("Photo trop lourde après compression. Choisissez une image plus simple.");
  } finally { URL.revokeObjectURL(objectUrl); }
}

function deliveryAge(order: any) {
  return order.accepted_at ?? order.admin_assigned_at ?? order.heure_acceptation ?? order.created_at;
}
function alertItems(orders: any[]) {
  const now = Date.now();
  const result: { type: string; title: string; detail: string; order: any; minutes: number }[] = [];
  for (const order of orders) {
    const status = order.status;
    const ageAt = (value?: string | null) => value ? Math.floor((now - Date.parse(value)) / 60000) : 0;
    const restaurantOrder = order.type_commande === "restaurant" || order.kind === "restaurant";
    const merchantPending = order.statut_preparation === "recue" || status === "restaurant_recue";
    const merchantExpired = restaurantOrder && order.statut_preparation === "expiree" && /acceptation|délai/i.test(order.motif_annulation ?? "");
    if (restaurantOrder && (merchantPending || merchantExpired) && ageAt(order.created_at) >= 5) {
      result.push({ type: "commerce", title: "Commande sans réponse du commerce", detail: `${order.ref} · ${order.client_name}`, order, minutes: ageAt(order.created_at) });
    } else if (!order.driver_code && (["acceptee", "en_preparation", "prete"].includes(status) || (restaurantOrder && ["acceptee", "en_preparation", "prete"].includes(order.statut_preparation))) && ageAt(order.accepted_at ?? order.heure_acceptation ?? order.created_at) >= 5) {
      result.push({ type: "driver", title: "Commande validée sans livreur", detail: `${order.ref} · ${order.client_name}`, order, minutes: ageAt(order.accepted_at ?? order.created_at) });
    }
    if (["en_livraison", "retiree"].includes(status) && ageAt(deliveryAge(order)) >= 35) {
      result.push({ type: "late", title: "Livraison au-delà de 35 minutes", detail: `${order.ref} · ${order.client_name}`, order, minutes: ageAt(deliveryAge(order)) });
    }
  }
  return result.sort((a, b) => b.minutes - a.minutes);
}

export function CeoWorkspace() {
  const getSession = useServerFn(getCurrentSession);
  const changeRoleView = useServerFn(switchCeoRoleView);
  const loadData = useServerFn(getCeoWorkspaceData);
  const signOut = useServerFn(logoutCurrentSession);
  const loadWallets = useServerFn(getWallets);
  const loadDriverProfile = useServerFn(getDriverProfile);
  const loadCeoProfile = useServerFn(getCeoProfile);
  const updateCeoProfile = useServerFn(saveCeoProfile);
  const updateCeoPhoto = useServerFn(saveCeoProfilePhoto);
  const updateDriverLink = useServerFn(linkCeoDriverProfile);
  const updateRestaurantLink = useServerFn(linkCeoRestaurantProfile);
  const createPartner = useServerFn(createRestaurant);
  const saveProspect = useServerFn(createCeoProspect);
  const changeProspect = useServerFn(updateCeoProspectStatus);
  const linkProspect = useServerFn(linkCeoProspectPartner);
  const changeDriver = useServerFn(setCeoDriverActive);
  const saveDriverNote = useServerFn(addCeoDriverNote);
  const addDriver = useServerFn(createCeoDriver);
  const saveExpense = useServerFn(createCeoExpense);
  const markSettlement = useServerFn(markCeoSettlementPaid);
  const recordContact = useServerFn(recordCeoContact);
  const sendOrderAlert = useServerFn(sendCeoOrderAlert);
  const [data, setData] = useState<any>(null);
  const [profileForm, setProfileForm] = useState({ name: "", email: "", phone: "", postalAddress: "" });
  const [profileCode, setProfileCode] = useState("");
  const [profilePhotoUrl, setProfilePhotoUrl] = useState<string | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profilePhotoSaving, setProfilePhotoSaving] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [allowedRoles, setAllowedRoles] = useState<string[]>([]);
  const [activeView, setActiveView] = useState<"ceo" | "driver" | "admin" | "restaurant">("ceo");
  const [adminMfaVerified, setAdminMfaVerified] = useState(false);
  const [linkedDriverCode, setLinkedDriverCode] = useState<string | null>(null);
  const [linkedRestaurantCode, setLinkedRestaurantCode] = useState<string | null>(null);
  const [selectedDriverCode, setSelectedDriverCode] = useState("");
  const [selectedRestaurantCode, setSelectedRestaurantCode] = useState("");
  const [driverCandidates, setDriverCandidates] = useState<Array<{ code: string; name: string }>>([]);
  const [restaurantCandidates, setRestaurantCandidates] = useState<Array<{ code: string; name: string }>>([]);
  const [driverLinkSaving, setDriverLinkSaving] = useState(false);
  const [restaurantLinkSaving, setRestaurantLinkSaving] = useState(false);
  const [roleSwitchBusy, setRoleSwitchBusy] = useState(false);
  const [walletSummary, setWalletSummary] = useState<any>(null);
  const [tab, setTab] = useState<TabId>("radar");
  const [loading, setLoading] = useState(true);
  const [walletLoading, setWalletLoading] = useState(false);
  const [error, setError] = useState("");
  const [soundOn, setSoundOn] = useState(false);
  const lastAlertKeys = useRef("");
  const soundWasOn = useRef(false);
  const [driverAvatarUrl, setDriverAvatarUrl] = useState<string | null>(null);
  const [driverCode, setDriverCode] = useState("");
  const [driverNote, setDriverNote] = useState("");
  const [driverFormOpen, setDriverFormOpen] = useState(false);
  const [newDriver, setNewDriver] = useState({ familyName: "", givenName: "", phone: "", quartier: "" });
  const [crmView, setCrmView] = useState<"partners" | "prospects">("partners");
  const [prospectFormOpen, setProspectFormOpen] = useState(false);
  const [prospectForm, setProspectForm] = useState({ establishmentName: "", category: "restauration_locale", specialty: "maquis_restaurants", quartier: "", postalAddress: "", decisionMaker: "", phone: "", estimatedOrdersPerDay: "", visitedBy: "", visitDate: localDate(), notes: "", status: "a_demarcher" });
  const [expenseForm, setExpenseForm] = useState<{ category: ExpenseCategory; description: string; amount: string; incurredOn: string; reference: string }>({ category: "carburant", description: "", amount: "", incurredOn: localDate(), reference: "" });
  const [monthFilter, setMonthFilter] = useState(localDate().slice(0, 7));
  const [search, setSearch] = useState("");
  const [contactFilter, setContactFilter] = useState<"all" | ContactKind>("all");
  const [composer, setComposer] = useState<CeoContact | null>(null);
  const [message, setMessage] = useState("");
  const [template, setTemplate] = useState("libre");
  const [settlementRefs, setSettlementRefs] = useState<Record<string, string>>({});

  const refresh = useCallback(async (silent = false, includeHistory = true) => {
    if (!silent) setLoading(true);
    try {
      const fresh = await loadData({ data: { includeHistory } });
      setData((current: any) => current && !includeHistory ? {
        ...fresh, paidOrders: current.paidOrders, restaurantSales: current.restaurantSales,
        invoices: current.invoices, settlements: current.settlements, payouts: current.payouts,
        expenses: current.expenses, notes: current.notes, interactions: current.interactions,
      } : fresh);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Chargement de l’espace CEO impossible.");
    } finally { if (!silent) setLoading(false); }
  }, [loadData]);

  const refreshWallets = useCallback(async () => {
    if (!data?.user?.code) return;
    setWalletLoading(true);
    try { setWalletSummary(await loadWallets({ data: { code: data.user.code } })); }
    catch (reason) { toast.error(reason instanceof Error ? reason.message : "Les portefeuilles livreurs sont indisponibles."); }
    finally { setWalletLoading(false); }
  }, [data?.user?.code, loadWallets]);

  useEffect(() => {
    let active = true;
    void getSession({ data: {} }).then((session) => {
      if (!active) return;
      if (session.role !== "ceo") { window.location.replace("/"); return; }
      setAllowedRoles(session.allowedRoles ?? ["ceo"]);
      setAdminMfaVerified(session.adminMfaVerified === true);
      setActiveView(session.activeView === "driver" || session.activeView === "admin" || session.activeView === "restaurant" ? session.activeView : "ceo");
      sessionStorage.setItem("vivis-active-view", session.activeView ?? "ceo");
      setLinkedDriverCode(session.linkedDriverCode ?? null);
      setLinkedRestaurantCode(session.linkedRestaurantCode ?? null);
      void refresh();
    }).catch(() => { if (active) window.location.replace("/"); });
    return () => { active = false; };
  }, [getSession, refresh]);
  useEffect(() => {
    if (!data) return;
    const timer = window.setInterval(() => { void refresh(true, false); }, 30000);
    return () => window.clearInterval(timer);
  }, [data, refresh]);
  useEffect(() => { if (tab === "pay" && !walletSummary && !walletLoading) void refreshWallets(); }, [tab, walletSummary, walletLoading, refreshWallets]);
  useEffect(() => {
    if (tab !== "profile" || !data?.user?.code) return;
    let active = true;
    setProfileLoading(true);
    setProfileError("");
    void loadCeoProfile({ data: {} })
      .then((profile) => {
        if (!active) return;
        setProfileCode(profile.code);
        setProfileForm({ name: profile.name, email: profile.email, phone: profile.phone, postalAddress: profile.postalAddress });
        setProfilePhotoUrl(profile.photoUrl);
        setAllowedRoles(profile.allowedRoles ?? ["ceo"]);
        setLinkedDriverCode(profile.linkedDriverCode ?? null);
        setSelectedDriverCode(profile.linkedDriverCode ?? "");
        setDriverCandidates(profile.driverCandidates ?? []);
        setLinkedRestaurantCode(profile.linkedRestaurantCode ?? null);
        setSelectedRestaurantCode(profile.linkedRestaurantCode ?? "");
        setRestaurantCandidates(profile.restaurantCandidates ?? []);
      })
      .catch((reason) => {
        if (active) setProfileError(reason instanceof Error ? reason.message : "Impossible de charger votre profil.");
      })
      .finally(() => { if (active) setProfileLoading(false); });
    return () => { active = false; };
  }, [tab, data?.user?.code, loadCeoProfile]);

  const alerts = useMemo(() => alertItems(data?.orders ?? []), [data?.orders]);
  const activeLinkedDeliveries = useMemo(() => linkedDriverCode
    ? (data?.orders ?? []).filter((order: any) => order.driver_code === linkedDriverCode
      && ["chauffeur_assigne", "retiree", "en_livraison"].includes(order.status)).length
    : 0, [data?.orders, linkedDriverCode]);
  const linkedGpsOrders = useMemo(() => linkedDriverCode
    ? (data?.orders ?? []).filter((order: any) => order.driver_code === linkedDriverCode && order.status === "en_livraison")
      .map((order: any) => ({
        dbId: order.id,
        driverCode: order.driver_code,
        status: order.status,
        gpsTrackingEnabled: order.gps_tracking_enabled,
        restaurantStatus: order.restaurant_delivered_at ? "livree" : null,
      }))
    : [], [data?.orders, linkedDriverCode]);
  const linkedRestaurantId = (data?.contacts ?? []).find((contact: any) => contact.code === linkedRestaurantCode)?.restaurantId as string | undefined;
  const pendingRestaurantOrders = linkedRestaurantId
    ? (data?.orders ?? []).filter((order: any) => order.restaurant_id === linkedRestaurantId
      && (order.status === "restaurant_recue" || order.statut_preparation === "recue")).length
    : 0;
  useEffect(() => {
    const message = sessionStorage.getItem("vivis-role-switch-toast");
    if (!message) return;
    sessionStorage.removeItem("vivis-role-switch-toast");
    toast.success(message);
  }, []);
  useEffect(() => {
    const key = alerts.map((item) => `${item.order.id}:${item.type}`).join("|");
    if (soundOn && key && (key !== lastAlertKeys.current || !soundWasOn.current)) playAlarmTone();
    lastAlertKeys.current = key;
    soundWasOn.current = soundOn;
  }, [alerts, soundOn]);

  const drivers = (data?.contacts ?? []).filter((contact: any) => contact.role === "livreur");
  const selectedDriver = drivers.find((driver: any) => driver.code === driverCode) ?? drivers[0];
  useEffect(() => { if (!driverCode && drivers[0]) setDriverCode(drivers[0].code); }, [driverCode, drivers]);
  useEffect(() => {
    if (!selectedDriver || !data?.user?.code) { setDriverAvatarUrl(null); return; }
    let active = true;
    void loadDriverProfile({ data: { code: data.user.code, driverCode: selectedDriver.code } })
      .then((profile) => { if (active) setDriverAvatarUrl(profile.profilePhotoUrl); })
      .catch(() => { if (active) setDriverAvatarUrl(null); });
    return () => { active = false; };
  }, [data?.user?.code, loadDriverProfile, selectedDriver?.code]);
  const selectedDriverNotes = (data?.notes ?? []).filter((note: any) => note.driver_code === selectedDriver?.code);
  const partners = (data?.restaurants ?? []).filter((restaurant: any) => restaurant.partenaire || restaurant.statut === "actif");
  const ordersForDriver = (data?.orders ?? []).filter((order: any) => order.driver_code === selectedDriver?.code);
  const dayKey = localDate();
  const driverCoursesToday = ordersForDriver.filter((order: any) => (order.delivered_at ?? order.restaurant_delivered_at ?? order.paid_at ?? "").slice(0, 10) === dayKey).length;
  const monthStart = `${dayKey.slice(0, 7)}-01`;
  const monthlyPaidOrders = (data?.paidOrders ?? []).filter((order: any) => order.paid_at?.slice(0, 7) === monthFilter);
  const monthlyExpenses = (data?.expenses ?? []).filter((expense: any) => expense.incurred_on?.slice(0, 7) === monthFilter);
  const monthlyGross = monthlyPaidOrders.reduce((sum: number, order: any) => sum + Number(order.goods ?? 0) + Number(order.fee ?? 0), 0);
  const monthlyFees = monthlyPaidOrders.reduce((sum: number, order: any) => sum + Number(order.fee ?? 0), 0);
  const monthlyNet = monthlyPaidOrders.reduce((sum: number, order: any) => sum + Number(order.commission_vivis ?? 0) + Number(order.delivery_vivis_amount ?? 0), 0);
  const monthlyExpenseTotal = monthlyExpenses.reduce((sum: number, expense: any) => sum + Number(expense.amount ?? 0), 0);
  const driverCoursesMonth = ordersForDriver.filter((order: any) => (order.delivered_at ?? order.restaurant_delivered_at ?? order.paid_at ?? "").slice(0, 10) >= monthStart).length;
  const durations = ordersForDriver.flatMap((order: any) => {
    const start = Date.parse(order.accepted_at ?? order.admin_assigned_at ?? order.created_at);
    const end = Date.parse(order.delivered_at ?? order.restaurant_delivered_at ?? order.paid_at ?? "");
    return Number.isFinite(start) && Number.isFinite(end) && end >= start ? [(end - start) / 60000] : [];
  });
  const averageMinutes = durations.length ? Math.round(durations.reduce((sum: number, value: number) => sum + value, 0) / durations.length) : null;
  const lateDeliveries = durations.filter((minutes: number) => minutes > 35).length;

  const contactDates = new Map<string, string>();
  for (const interaction of data?.interactions ?? []) {
    const key = `${interaction.contact_type}:${interaction.contact_id}`;
    if (!contactDates.has(key)) contactDates.set(key, interaction.contacted_at);
  }
  const restaurantAccessCodes = new Map<string, string[]>();
  for (const account of data?.contacts ?? []) {
    if (!account.restaurantId || !account.code || !["restaurant", "restaurateur", "restaurateur_equipe"].includes(account.role)) continue;
    const codes = restaurantAccessCodes.get(account.restaurantId) ?? [];
    if (!codes.includes(account.code)) codes.push(account.code);
    restaurantAccessCodes.set(account.restaurantId, codes);
  }
  const contacts: CeoContact[] = [
    ...(data?.restaurants ?? []).map((row: any) => ({ id: row.id, kind: "commerce" as const, code: restaurantAccessCodes.get(row.id)?.join(" · "), name: row.business_name || row.nom, phone: row.telephone ?? "", quartier: row.quartier ?? "", badge: "Commerce", subline: `${row.manager_name ? `Gérant : ${row.manager_name} · ` : ""}${businessSpecialtyLabel(row.business_specialty) || businessCategoryLabel(row.business_category) || "Partenaire"}`, active: row.statut === "actif", ...(contactDates.get(`commerce:${row.id}`) ? { lastContact: contactDates.get(`commerce:${row.id}`)! } : {}) })),
    ...(data?.prospects ?? []).map((row: any) => ({ id: row.id, kind: "prospect" as const, name: row.establishment_name, phone: row.phone ?? "", quartier: row.quartier ?? "", badge: "Prospect", subline: `${row.decision_maker || "Contact à renseigner"} · ${statusLabel(row.status)}`, ...((row.last_contact_at ?? contactDates.get(`prospect:${row.id}`)) ? { lastContact: row.last_contact_at ?? contactDates.get(`prospect:${row.id}`)! } : {}) })),
    ...drivers.map((row: any) => ({ id: row.code, kind: "livreur" as const, code: row.code, name: row.driver?.legalName || row.name, phone: row.driver?.phone || row.phone || "", quartier: row.driver?.postalAddress || row.quartier || "", badge: row.active ? row.available ? "En ligne" : "Hors ligne" : "Suspendu", subline: "Livreur VIVIS", active: row.active, ...(contactDates.get(`livreur:${row.code}`) ? { lastContact: contactDates.get(`livreur:${row.code}`)! } : {}) })),
    ...(data?.contacts ?? []).filter((row: any) => ["client", "particulier"].includes(row.role)).map((row: any) => ({ id: row.code, kind: "client" as const, code: row.code, name: row.name, phone: row.phone ?? "", quartier: row.quartier ?? "", badge: "Client", subline: "Client VIVIS", ...(contactDates.get(`client:${row.code}`) ? { lastContact: contactDates.get(`client:${row.code}`)! } : {}) })),
    { id: "ADMIN", kind: "admin", code: data?.user?.code, name: "Administration opérationnelle", phone: data?.supportNumber ?? "", quartier: "Korhogo", badge: "Admin", subline: "Équipe opérationnelle · Support VIVIS", ...(contactDates.get("admin:ADMIN") ? { lastContact: contactDates.get("admin:ADMIN")! } : {}) },
  ];
  const filteredContacts = contacts.filter((contact) => (contactFilter === "all" || contact.kind === contactFilter)
    && `${contact.name} ${contact.code ?? ""} ${contact.phone} ${contact.quartier} ${contact.subline}`.toLocaleLowerCase("fr").includes(search.toLocaleLowerCase("fr")));

  const waHref = (contact: CeoContact, text: string) => {
    const phone = normalizeWhatsapp(contact.phone);
    return phone ? `https://wa.me/${phone}?text=${encodeURIComponent(text)}` : undefined;
  };
  const composeFor = (contact: CeoContact, nextTemplate = "libre") => {
    setComposer(contact); setTemplate(nextTemplate);
    setMessage(nextTemplate === "libre" ? "" : quickMessage(nextTemplate, contact));
  };
  const contactOrderIntervenant = (order: any) => {
    const driver = drivers.find((contact: any) => contact.code === order.driver_code);
    if (driver) {
      composeFor({ id: driver.code, kind: "livreur", name: driver.driver?.legalName || driver.name, phone: driver.driver?.phone || driver.phone || "", quartier: driver.quartier || "Korhogo", badge: "Livreur", subline: `Commande ${order.ref}` }, "retard");
      return;
    }
    const restaurant = data.restaurants.find((row: any) => row.id === order.restaurant_id);
    const restaurantCode = data.contacts.find((contact: any) => contact.restaurantId === order.restaurant_id && ["restaurateur", "restaurant"].includes(contact.role));
    composeFor({ id: restaurant?.id || "ADMIN", kind: "commerce", name: restaurant?.business_name || restaurant?.nom || "Commerce", phone: restaurant?.telephone || restaurantCode?.phone || "", quartier: restaurant?.quartier || "Korhogo", badge: "Commerce", subline: `Commande ${order.ref}` }, "retard");
  };
  const quickMessage = (key: string, contact: CeoContact) => {
    const firstName = contact.name.split(/\s+/)[0] || contact.name;
    if (key === "retard") return `Bonjour ${firstName}, nous faisons le point sur une livraison VIVIS en cours. Pouvez-vous nous confirmer la situation et le délai estimé ?`;
    if (key === "reversement") return `Bonjour ${firstName}, votre reversement VIVIS a été effectué. Merci de nous confirmer sa bonne réception.`;
    if (key === "prospection") return `Bonjour ${firstName}, merci pour votre accueil lors de notre passage. Souhaitez-vous poursuivre l’échange sur un partenariat avec VIVIS à Korhogo ?`;
    if (key === "support") return `Bonjour ${firstName}, nous revenons vers vous au sujet de votre activité sur VIVIS. Comment pouvons-nous vous aider ?`;
    return "";
  };
  const openWhatsApp = (event: FormEvent, contact: CeoContact) => {
    event.preventDefault();
    const url = waHref(contact, message);
    if (!url) { toast.error("Ajoutez un numéro de téléphone à cette fiche avant d’ouvrir WhatsApp."); return; }
    void recordContact({ data: { contactType: contact.kind, contactId: contact.id, contactName: contact.name, templateKey: template } })
      .then(() => { void refresh(true); })
      .catch(() => toast.error("L’historique de contact n’a pas pu être enregistré."));
    window.open(url, "_blank", "noopener,noreferrer");
    setComposer(null);
  };

  const createProspect = async (event: FormEvent) => {
    event.preventDefault();
    try {
      await saveProspect({ data: { ...prospectForm, estimatedOrdersPerDay: prospectForm.estimatedOrdersPerDay ? Number(prospectForm.estimatedOrdersPerDay) : null, visitDate: prospectForm.visitDate || null, status: prospectForm.status as "a_demarcher" | "visite_demo" | "reflexion" | "valide" } });
      setProspectFormOpen(false); setProspectForm((current) => ({ ...current, establishmentName: "", phone: "", decisionMaker: "", notes: "" }));
      await refresh(true); toast.success("Prospect ajouté au pipeline.");
    } catch (reason) { toast.error(reason instanceof Error ? reason.message : "Enregistrement impossible."); }
  };
  const convertProspect = async (prospect: any) => {
    const category = BUSINESS_CATEGORIES.find((item) => item.id === prospect.category) ?? BUSINESS_CATEGORIES[0]!;
    const specialty = category.specialties.find((item) => item.id === prospect.specialty) ?? category.specialties[0]!;
    try {
      const partner = await createPartner({ data: {
        code: data.user.code, name: prospect.establishment_name, managerName: prospect.decision_maker || "Gérant à renseigner",
        businessCategory: category.id as BusinessCategoryId, businessSpecialty: specialty.id,
        postalAddress: prospect.postal_address || "", quartier: prospect.quartier || "", address: prospect.postal_address || "",
        landmark: "", phone: prospect.phone || "", latitude: null, longitude: null,
        commissionPercent: 12, payoutMode: "hebdomadaire",
      } });
      await linkProspect({ data: { id: prospect.id, restaurantId: partner.id } });
      await refresh(true);
      toast.success("Partenaire créé", { description: `Code d’accès : ${partner.accessCode}` });
    } catch (reason) { toast.error(reason instanceof Error ? reason.message : "Conversion impossible."); }
  };
  const addNewDriver = async (event: FormEvent) => {
    event.preventDefault();
    try {
      const result = await addDriver({ data: newDriver });
      setDriverFormOpen(false); setNewDriver({ familyName: "", givenName: "", phone: "", quartier: "" });
      await refresh(true); setDriverCode(result.code);
      toast.success("Livreur créé", { description: `Code d’accès : ${result.accessCode}` });
    } catch (reason) { toast.error(reason instanceof Error ? reason.message : "Création impossible."); }
  };
  const addNote = async (event: FormEvent) => {
    event.preventDefault(); if (!selectedDriver || !driverNote.trim()) return;
    try { await saveDriverNote({ data: { driverCode: selectedDriver.code, note: driverNote.trim() } }); setDriverNote(""); await refresh(true); }
    catch (reason) { toast.error(reason instanceof Error ? reason.message : "Note non enregistrée."); }
  };
  const addExpense = async (event: FormEvent) => {
    event.preventDefault();
    try {
      await saveExpense({ data: { ...expenseForm, category: expenseForm.category, amount: Number(expenseForm.amount) } });
      setExpenseForm((current) => ({ ...current, description: "", amount: "", reference: "" }));
      await refresh(true); toast.success("Charge ajoutée à la comptabilité.");
    } catch (reason) { toast.error(reason instanceof Error ? reason.message : "Charge non enregistrée."); }
  };
  const submitProfile = async (event: FormEvent) => {
    event.preventDefault();
    setProfileSaving(true);
    setProfileError("");
    try {
      const saved = await updateCeoProfile({ data: { profile: profileForm } });
      setProfileCode(saved.code);
      setProfileForm({ name: saved.name, email: saved.email, phone: saved.phone, postalAddress: saved.postalAddress });
      setProfilePhotoUrl(saved.photoUrl);
      const refreshedProfile = await loadCeoProfile({ data: {} }).catch(() => null);
      if (refreshedProfile) {
        setDriverCandidates(refreshedProfile.driverCandidates ?? []);
        setSelectedDriverCode(refreshedProfile.linkedDriverCode ?? "");
        setLinkedDriverCode(refreshedProfile.linkedDriverCode ?? null);
        setRestaurantCandidates(refreshedProfile.restaurantCandidates ?? []);
        setSelectedRestaurantCode(refreshedProfile.linkedRestaurantCode ?? "");
        setLinkedRestaurantCode(refreshedProfile.linkedRestaurantCode ?? null);
        setAllowedRoles(refreshedProfile.allowedRoles ?? ["ceo"]);
      }
      setData((current: any) => current ? { ...current, user: { ...current.user, name: saved.name } } : current);
      toast.success("Profil enregistré.");
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Enregistrement du profil impossible.";
      setProfileError(message);
      toast.error(message);
    } finally { setProfileSaving(false); }
  };
  const uploadCeoPhoto = async (file: File) => {
    setProfilePhotoSaving(true);
    setProfileError("");
    try {
      const photo = await compressCeoProfilePhoto(file);
      const result = await updateCeoPhoto({ data: photo });
      setProfilePhotoUrl(result.url);
      toast.success("Photo de profil mise à jour.");
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Mise à jour de la photo impossible.";
      setProfileError(message);
      toast.error(message);
    } finally { setProfilePhotoSaving(false); }
  };
  const sendAlert = async (order: any) => {
    try { const result = await sendOrderAlert({ data: { orderId: order.id } }); toast.success("Alerte urgente transmise", { description: `${result.notified} appareil(s) notifié(s).` }); }
    catch (reason) { toast.error(reason instanceof Error ? reason.message : "Notification urgente impossible."); }
  };
  const switchView = async (view: SwitchableRole) => {
    setRoleSwitchBusy(true);
    try {
      await changeRoleView({ data: { view } });
      sessionStorage.setItem("vivis-active-view", view);
      sessionStorage.setItem("vivis-role-switch-toast", view === "driver" ? "Basculé en Mode Livreur" : view === "admin" ? "Passé en Espace Admin" : view === "restaurant" ? "Passé en Espace Restaurant" : "Retour sur l’Espace CEO");
      window.location.assign(view === "ceo" ? "/ceo-workspace" : "/");
    } catch (reason) {
      setRoleSwitchBusy(false);
      toast.error(reason instanceof Error ? reason.message : "Changement d’espace impossible.");
    }
  };
  const saveDriverLink = async () => {
    setDriverLinkSaving(true);
    try {
      const result = await updateDriverLink({ data: { driverCode: selectedDriverCode || null } });
      setLinkedDriverCode(result.linkedDriverCode);
      setAllowedRoles(result.allowedRoles);
      toast.success(result.linkedDriverCode ? "Fiche livreur associée." : "Fiche livreur dissociée.");
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : "Association du livreur impossible.");
    } finally { setDriverLinkSaving(false); }
  };
  const saveRestaurantLink = async () => {
    setRestaurantLinkSaving(true);
    try {
      const result = await updateRestaurantLink({ data: { restaurantCode: selectedRestaurantCode || null } });
      setLinkedRestaurantCode(result.linkedRestaurantCode);
      setAllowedRoles(result.allowedRoles);
      toast.success(result.linkedRestaurantCode ? "Fiche commerce associée." : "Fiche commerce dissociée.");
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : "Association du commerce impossible.");
    } finally { setRestaurantLinkSaving(false); }
  };
  const changeStatus = async (prospect: any, status: string) => {
    try { await changeProspect({ data: { id: prospect.id, status: status as "a_demarcher" | "visite_demo" | "reflexion" | "valide" | "converti" } }); await refresh(true); }
    catch (reason) { toast.error(reason instanceof Error ? reason.message : "Statut non modifié."); }
  };
  const settle = async (item: any) => {
    try { await markSettlement({ data: { id: item.id, reference: settlementRefs[item.id] ?? "" } }); await refresh(true); toast.success("Reversement marqué comme payé."); }
    catch (reason) { toast.error(reason instanceof Error ? reason.message : "Reversement non enregistré."); }
  };

  if (loading && !data) return <main className="grid min-h-screen place-items-center bg-[#fff8f3] px-5"><div className="text-center"><RefreshCw className="mx-auto size-7 animate-spin text-[#bd6346]" /><p className="mt-3 text-sm font-semibold text-[#6f5a50]">Ouverture de l’espace CEO…</p></div></main>;
  return (
    <main className="min-h-screen bg-[#fff8f3] text-[#342924]">
      {linkedDriverCode && <DriverGpsTracker code={linkedDriverCode} orders={linkedGpsOrders} />}
      <header className="bg-[#b95e41] text-white shadow-[0_8px_24px_-16px_rgba(100,35,15,.7)]">
        <div className="mx-auto flex max-w-[1480px] flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-7 lg:px-10">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl border border-white/25 bg-white/10"><Building2 className="size-5" /></span>
            <div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-[.2em] text-white/75">VIVIS · Korhogo, Côte d’Ivoire</p><h1 className="truncate font-display text-base font-extrabold tracking-wide sm:text-xl">DIRECTION GÉNÉRALE <span className="text-white/65">•</span> CEO</h1></div>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-2 text-xs font-bold"><span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-200 opacity-75" /><span className="relative inline-flex size-2 rounded-full bg-emerald-200" /></span>Korhogo Live</span>
            <RoleSwitcher
              activeView={activeView}
              allowedRoles={allowedRoles.filter((role) => role !== "admin" || adminMfaVerified)}
              onChange={(view) => void switchView(view)}
              disabled={roleSwitchBusy}
              activeDeliveryCount={activeLinkedDeliveries}
              restaurantBadgeCount={pendingRestaurantOrders}
            />
            <button type="button" onClick={() => setSoundOn((value) => !value)} aria-label={soundOn ? "Désactiver l’alarme sonore" : "Activer l’alarme sonore"} className="grid size-10 place-items-center rounded-full border border-white/20 transition hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">{soundOn ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}</button>
            <button type="button" onClick={() => setTab("radar")} aria-label={`${alerts.length} alerte(s), ouvrir le radar`} className="relative grid size-10 place-items-center rounded-full border border-white/20 transition hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"><Bell className="size-4" />{alerts.length > 0 && <span className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-[#4c261d] px-1 text-[10px] font-bold">{alerts.length}</span>}</button>
            <button type="button" onClick={async () => { await signOut({ data: {} }); window.location.replace("/"); }} className="ml-1 inline-flex rounded-full border border-white/30 px-3 py-2 text-xs font-semibold transition hover:bg-white/10">Déconnexion</button>
          </div>
        </div>
      </header>

      <nav aria-label="Navigation de direction" className="sticky top-0 z-30 border-b border-[#eedbd1] bg-[#fff8f3]/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1480px] gap-1 overflow-x-auto px-3 py-2 sm:px-7 lg:px-10">
          {tabs.map((item) => { const Icon = item.icon; const selected = tab === item.id; return <button key={item.id} type="button" onClick={() => setTab(item.id)} aria-current={selected ? "page" : undefined} className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-3 text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#bd6346] sm:px-4 sm:text-sm ${selected ? "bg-[#b95e41] text-white shadow-sm" : "text-[#795f53] hover:bg-[#f7e9e0] hover:text-[#813e2a]"}`}><Icon className="size-4" />{item.label}</button>; })}
          <Button variant="ghost" size="icon" aria-label="Actualiser les données" onClick={() => void refresh()} className="ml-auto hidden shrink-0 text-[#795f53] sm:inline-flex"><RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} /></Button>
        </div>
      </nav>

      <div className="mx-auto max-w-[1480px] px-4 pb-12 pt-5 sm:px-7 sm:pt-7 lg:px-10">
        {error && <div role="alert" className="mb-5 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"><AlertTriangle className="mt-0.5 size-4 shrink-0" /><div><b>Synchronisation interrompue</b><p className="mt-1">{error}</p><button onClick={() => void refresh()} className="mt-2 font-bold underline">Réessayer</button></div></div>}
        {data && <div className="mb-5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#876e62]"><span>Bienvenue, <b className="text-[#49352d]">{data.user.name}</b> · direction</span><span className="inline-flex items-center gap-1.5"><Clock3 className="size-3.5" />Actualisé à {shortTime(data.updatedAt)} · rafraîchissement 30 s</span></div>}
        {tab === "radar" && data && <section className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-[#ad6248]">Pilotage en temps réel</p><h2 className="mt-1 font-display text-2xl font-extrabold sm:text-3xl">Radar d’activité</h2><p className="mt-1 text-sm text-[#81695e]">Commandes, retards et indicateurs de la journée.</p></div><span className="rounded-full border border-[#eed5c7] bg-white px-3 py-1.5 text-xs font-semibold text-[#89533e]">{new Intl.DateTimeFormat("fr-CI", { dateStyle: "full", timeZone: "Africa/Abidjan" }).format(new Date())}</span></div>
          <PickupSupervisionPanel code={data.user.code} />
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi label="Volume d’affaires" value={fcfa(data.kpis.gross)} icon={TrendingUp} detail={`${data.kpis.ordersToday} commande(s) créée(s) aujourd’hui`} />
            <Kpi label="Revenus nets VIVIS" value={fcfa(data.kpis.net)} icon={CircleDollarSign} detail="Commissions et part livraison enregistrées" />
            <Kpi label="Commandes livrées" value={String(data.kpis.delivered)} icon={Check} detail="Paiements clôturés aujourd’hui" />
            <Kpi label="Livreurs actifs" value={String(data.kpis.activeDrivers)} icon={Bike} detail="Disponibles sur la plateforme" />
          </div>
          <div className={cardClass}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><span className={`grid size-9 place-items-center rounded-xl ${alerts.length ? "bg-red-50 text-red-600" : "bg-emerald-50 text-emerald-700"}`}><ShieldAlert className="size-4" /></span><div><h3 className="font-display font-extrabold">Alertes prioritaires</h3><p className="text-xs text-[#856d61]">Seuils : 5 min sans réponse ou attribution · 35 min en livraison</p></div></div><span className={`rounded-full px-3 py-1 text-xs font-bold ${alerts.length ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700"}`}>{alerts.length ? `${alerts.length} à traiter` : "Tout est sous contrôle"}</span></div>
            {!alerts.length ? <div className="rounded-xl bg-[#faf6f2] px-4 py-5 text-sm text-[#806b61]">Aucune commande n’a dépassé les seuils de suivi.</div> : <div className="space-y-3">{alerts.map((item) => <article key={`${item.order.id}-${item.type}`} className="grid gap-3 rounded-2xl border border-red-100 bg-[#fff8f6] p-3 sm:grid-cols-[1fr_auto] sm:items-center"><div className="flex gap-3"><span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-red-100 text-red-700"><AlertTriangle className="size-4" /></span><div><p className="font-bold text-[#57352c]">{item.title}</p><p className="mt-0.5 text-sm text-[#785c51]">{item.detail} · <b>{item.minutes} min</b></p><p className="mt-1 text-xs text-[#92796e]">{item.order.delivery_quartier || item.order.address || "Korhogo"}{item.order.driver_name ? ` · ${item.order.driver_name}` : ""}</p></div></div><div className="flex flex-wrap gap-2 sm:justify-end"><button type="button" onClick={() => void sendAlert(item.order)} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#b95e41] px-3 text-xs font-bold text-white transition hover:bg-[#a84e33] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#bd6346]"><Bell className="size-3.5" />Sonner l’alerte</button><button type="button" onClick={() => contactOrderIntervenant(item.order)} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#e5c8b8] bg-white px-3 text-xs font-bold text-[#89513b] transition hover:bg-[#fff0e7]"><MessageCircle className="size-3.5" />Contacter sur WhatsApp</button></div></article>)}</div>}
          </div>
          <div className={cardClass}><div className="mb-3 flex items-center justify-between"><div><h3 className="font-display font-extrabold">Commandes récentes</h3><p className="mt-0.5 text-xs text-[#856d61]">Vue consolidée de la plateforme</p></div><span className="text-xs font-semibold text-[#9b7868]">{data.orders.length} lignes</span></div><div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left text-sm"><thead><tr className="border-b border-[#f0e2da] text-[11px] uppercase tracking-wide text-[#91796d]"><th className="px-2 py-2">Commande</th><th className="px-2 py-2">Client</th><th className="px-2 py-2">Statut</th><th className="px-2 py-2">Livreur</th><th className="px-2 py-2 text-right">Montant</th><th className="px-2 py-2">Heure</th></tr></thead><tbody>{data.orders.slice(0, 12).map((order: any) => <tr key={order.id} className="border-b border-[#f5ebe5] last:border-0"><td className="px-2 py-3 font-bold text-[#744734]">{order.ref}</td><td className="px-2 py-3">{order.client_name}</td><td className="px-2 py-3"><span className={`rounded-full px-2 py-1 text-[11px] font-semibold ${order.status === "payee" ? "bg-emerald-50 text-emerald-700" : "bg-[#fff0e7] text-[#95503a]"}`}>{order.status.replaceAll("_", " ")}</span></td><td className="px-2 py-3">{order.driver_name || "À attribuer"}</td><td className="px-2 py-3 text-right font-semibold">{fcfa(Number(order.goods ?? 0) + Number(order.fee ?? 0))}</td><td className="px-2 py-3 text-xs text-[#856d61]">{shortTime(order.created_at)}</td></tr>)}</tbody></table>{data.orders.length === 0 && <p className="py-6 text-center text-sm text-[#856d61]">Aucune commande à afficher.</p>}</div></div>
        </section>}

        {tab === "drivers" && data && <section className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-[#ad6248]">Flotte · Korhogo</p><h2 className="mt-1 font-display text-2xl font-extrabold sm:text-3xl">Fiches livreurs</h2><p className="mt-1 text-sm text-[#81695e]">Dossiers, disponibilité et performance.</p></div><button onClick={() => setDriverFormOpen((value) => !value)} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#b95e41] px-4 text-sm font-bold text-white hover:bg-[#a84e33]"><Plus className="size-4" />Ajouter un livreur</button></div>
          {driverFormOpen && <form onSubmit={addNewDriver} className={`${cardClass} grid gap-3 sm:grid-cols-2 lg:grid-cols-4`}><Field label="Nom"><input required value={newDriver.familyName} onChange={(event) => setNewDriver({ ...newDriver, familyName: event.target.value })} className={fieldClass} /></Field><Field label="Prénoms"><input required value={newDriver.givenName} onChange={(event) => setNewDriver({ ...newDriver, givenName: event.target.value })} className={fieldClass} /></Field><Field label="Téléphone"><input value={newDriver.phone} onChange={(event) => setNewDriver({ ...newDriver, phone: event.target.value })} className={fieldClass} placeholder="07 00 00 00 00" /></Field><Field label="Quartier"><input value={newDriver.quartier} onChange={(event) => setNewDriver({ ...newDriver, quartier: event.target.value })} className={fieldClass} placeholder="Soba, Petit-Paris…" /></Field><div className="flex items-end gap-2 sm:col-span-2 lg:col-span-4"><Button type="submit" className="bg-[#b95e41] hover:bg-[#a84e33]">Créer le compte livreur</Button><Button type="button" variant="outline" onClick={() => setDriverFormOpen(false)}>Annuler</Button></div></form>}
          <div className="grid gap-4 lg:grid-cols-[minmax(240px,.75fr)_minmax(0,1.65fr)]"><div className={`${cardClass} p-3`}><div className="mb-2 flex items-center justify-between px-1"><h3 className="font-display font-extrabold">Équipe livreurs</h3><span className="text-xs text-[#92796e]">{drivers.length}</span></div><div className="space-y-1">{drivers.map((driver: any) => { const selected = driver.code === selectedDriver?.code; const label = !driver.active ? "Suspendu" : driver.available ? "En ligne" : (data.orders.some((order: any) => order.driver_code === driver.code && ["acceptee", "en_preparation", "prete", "chauffeur_assigne", "retiree", "en_livraison"].includes(order.status)) ? "En course" : "Hors ligne"); return <button key={driver.code} onClick={() => setDriverCode(driver.code)} className={`flex w-full items-center gap-3 rounded-xl p-3 text-left transition ${selected ? "bg-[#fff0e7] ring-1 ring-[#e7c5b4]" : "hover:bg-[#faf5f1]"}`}><Initials name={driver.driver?.legalName || driver.name} /><span className="min-w-0 flex-1"><b className="block truncate text-sm">{driver.driver?.legalName || driver.name}</b><small className="block truncate text-[#92796e]">{driver.driver?.phone || driver.phone || "Téléphone absent"}</small></span><span className={`rounded-full px-2 py-1 text-[10px] font-bold ${label === "En ligne" ? "bg-emerald-50 text-emerald-700" : label === "En course" ? "bg-blue-50 text-blue-700" : label === "Suspendu" ? "bg-red-50 text-red-700" : "bg-[#f4eee9] text-[#79645a]"}`}>{label}</span></button>; })}{drivers.length === 0 && <p className="p-3 text-sm text-[#856d61]">Aucun livreur enregistré.</p>}</div></div>
            {selectedDriver && <div className="space-y-4"><div className={cardClass}><div className="flex flex-wrap items-start justify-between gap-3"><div className="flex items-center gap-3"><Initials name={selectedDriver.driver?.legalName || selectedDriver.name} image={driverAvatarUrl} large /><div><h3 className="font-display text-xl font-extrabold">{selectedDriver.driver?.legalName || selectedDriver.name}</h3><p className="mt-0.5 text-xs text-[#856d61]">Code {selectedDriver.code} · {selectedDriver.driver?.phone || selectedDriver.phone || "Téléphone non renseigné"}</p><p className="mt-1 text-[10px] text-[#92796e]">Dernier contact : {contactDates.get(`livreur:${selectedDriver.code}`) ? `${shortDate(contactDates.get(`livreur:${selectedDriver.code}`))} à ${shortTime(contactDates.get(`livreur:${selectedDriver.code}`))}` : "Aucun échange enregistré"}</p></div></div><div className="flex flex-wrap gap-2">{selectedDriver.driver?.phone && <a href={`https://wa.me/${normalizeWhatsapp(selectedDriver.driver.phone)}`} target="_blank" rel="noreferrer" onClick={() => void recordContact({ data: { contactType: "livreur", contactId: selectedDriver.code, contactName: selectedDriver.name, templateKey: "libre" } })} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#e5c8b8] px-3 text-xs font-bold text-[#89513b]"><MessageCircle className="size-3.5" />WhatsApp</a>}<button onClick={async () => { try { await changeDriver({ data: { driverCode: selectedDriver.code, active: !selectedDriver.active } }); await refresh(true); toast.success(selectedDriver.active ? "Compte livreur suspendu." : "Compte livreur activé."); } catch (reason) { toast.error(reason instanceof Error ? reason.message : "Modification impossible."); } }} className={`inline-flex min-h-10 items-center gap-2 rounded-xl px-3 text-xs font-bold ${selectedDriver.active ? "bg-red-50 text-red-700 hover:bg-red-100" : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"}`}><ShieldAlert className="size-3.5" />{selectedDriver.active ? "Suspendre le compte" : "Réactiver le compte"}</button></div></div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Info label="Quartier / adresse" value={selectedDriver.driver?.postalAddress || selectedDriver.quartier || "À compléter"} icon={MapPin} /><Info label="Véhicule" value={[selectedDriver.driver?.vehicleType, selectedDriver.driver?.vehicleModel, selectedDriver.driver?.vehicleColor].filter(Boolean).join(" · ") || "À compléter"} icon={Bike} /><Info label="Immatriculation" value={selectedDriver.driver?.vehicleRegistration || "À compléter"} icon={FileText} /><Info label="CNI / permis" value={[selectedDriver.driver?.identityNumber, selectedDriver.driver?.licenseNumber].filter(Boolean).join(" · ") || "À compléter"} icon={FileText} /><Info label="Contact d’urgence" value={[selectedDriver.driver?.emergencyName, selectedDriver.driver?.emergencyPhone].filter(Boolean).join(" · ") || "À compléter"} icon={UserRound} /></div>
                <DriverPickupDiscipline sessionCode={data.user.code} driverCode={selectedDriver.code} dailyLatePickups={selectedDriver.dailyLatePickups ?? 0} suspendedUntil={selectedDriver.suspendedUntil ?? null} onLift={() => void refresh(true)} />
                <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4"><MiniMetric label="Courses aujourd’hui" value={String(driverCoursesToday)} /><MiniMetric label="Courses ce mois" value={String(driverCoursesMonth)} /><MiniMetric label="Temps moyen" value={averageMinutes === null ? "—" : `${averageMinutes} min`} /><MiniMetric label="Retards > 35 min" value={String(lateDeliveries)} /></div>
                <div className="mt-4"><h4 className="text-xs font-extrabold uppercase tracking-wide text-[#80675c]">Notes internes CEO</h4><form onSubmit={addNote} className="mt-2 flex gap-2"><textarea aria-label="Nouvelle note interne" rows={2} value={driverNote} onChange={(event) => setDriverNote(event.target.value)} maxLength={1200} placeholder="Ajouter une note de suivi…" className={`${fieldClass} mt-0 min-h-11 resize-y`} /><Button type="submit" disabled={!driverNote.trim()} className="shrink-0 self-end bg-[#b95e41] hover:bg-[#a84e33]"><Plus className="size-4" />Ajouter</Button></form><div className="mt-3 space-y-2">{selectedDriverNotes.map((note: any) => <div key={note.id} className="rounded-xl bg-[#faf5f1] p-3"><p className="whitespace-pre-wrap text-sm">{note.note}</p><p className="mt-1 text-[10px] text-[#947d71]">{shortDate(note.created_at)} · CEO</p></div>)}{selectedDriverNotes.length === 0 && <p className="text-xs text-[#90786d]">Aucune note pour ce livreur.</p>}</div></div></div>
            <div className={cardClass}><h3 className="font-display font-extrabold">Paie et historique</h3><p className="mb-3 mt-1 text-xs text-[#856d61]">Le solde est calculé depuis les courses payées et les ajustements enregistrés.</p><p className="text-2xl font-extrabold text-[#a94f34]">{fcfa(walletSummary?.drivers?.find((item: any) => item.code === selectedDriver.code)?.earnings ?? 0)}</p><button onClick={() => { setTab("pay"); void refreshWallets(); }} className="mt-3 text-xs font-bold text-[#9e4e36] underline">Ouvrir la gestion des paiements</button></div></div>}
          </div>
        </section>}

        {tab === "crm" && data && <section className="space-y-5"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-[#ad6248]">Développement commercial</p><h2 className="mt-1 font-display text-2xl font-extrabold sm:text-3xl">Commerces & CRM</h2><p className="mt-1 text-sm text-[#81695e]">Partenaires VIVIS et prospection terrain à Korhogo.</p></div><div className="flex flex-wrap items-center justify-between gap-3"><div className="inline-flex rounded-xl bg-[#f4e8e0] p-1"><button onClick={() => setCrmView("partners")} className={`rounded-lg px-3 py-2 text-xs font-bold ${crmView === "partners" ? "bg-white text-[#85472f] shadow-sm" : "text-[#856d61]"}`}>Partenaires actifs ({partners.length})</button><button onClick={() => setCrmView("prospects")} className={`rounded-lg px-3 py-2 text-xs font-bold ${crmView === "prospects" ? "bg-white text-[#85472f] shadow-sm" : "text-[#856d61]"}`}>Démarchage ({data.prospects.length})</button></div>{crmView === "prospects" && <button onClick={() => setProspectFormOpen((value) => !value)} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#b95e41] px-3 text-xs font-bold text-white"><Plus className="size-4" />Nouveau prospect</button>}</div>
          {crmView === "partners" ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{partners.map((row: any) => <article key={row.id} className={cardClass}><div className="flex items-start justify-between gap-3"><div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-[#fff0e7] text-[#a75235]"><Store className="size-5" /></span><div><h3 className="font-bold">{row.business_name || row.nom}</h3><p className="text-xs text-[#897166]">{businessSpecialtyLabel(row.business_specialty) || businessCategoryLabel(row.business_category) || "Partenaire VIVIS"}</p></div></div><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${row.statut === "actif" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>{row.statut === "actif" ? "Actif" : "En attente"}</span></div><div className="mt-4 grid grid-cols-2 gap-3 text-xs"><div><span className="text-[#91796d]">Gérant</span><b className="mt-1 block">{row.manager_name || "—"}</b></div><div><span className="text-[#91796d]">Quartier</span><b className="mt-1 block">{row.quartier || "—"}</b></div><div><span className="text-[#91796d]">Commission</span><b className="mt-1 block">{((row.taux_commission_bps ?? 0) / 100).toFixed(1)} %</b></div><div><span className="text-[#91796d]">Reversement</span><b className="mt-1 block">{row.mode_reversement || "—"}</b></div><div><span className="text-[#91796d]">Chiffre d’affaires total</span><b className="mt-1 block">{fcfa(data.restaurantSales.find((item: any) => item.restaurantId === row.id)?.gross ?? 0)}</b></div><div className="col-span-2"><span className="text-[#91796d]">GPS</span><b className="mt-1 block">{row.latitude != null && row.longitude != null ? `${row.latitude.toFixed(5)}, ${row.longitude.toFixed(5)}` : "Coordonnées à renseigner"}</b></div></div><div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#f1e5de] pt-3 text-xs text-[#80695e]"><span>{row.telephone || "Téléphone absent"}</span><div className="flex items-center gap-2">{row.telephone && <a href={`https://wa.me/${normalizeWhatsapp(row.telephone)}`} target="_blank" rel="noreferrer" onClick={() => void recordContact({ data: { contactType: "commerce", contactId: row.id, contactName: row.business_name || row.nom, templateKey: "libre" } })} className="font-bold text-[#278250]">WhatsApp</a>}<span>Wave : {row.mobile_money_numero || "—"}</span><span>Dernier contact : {contactDates.get(`commerce:${row.id}`) ? `${shortDate(contactDates.get(`commerce:${row.id}`))} à ${shortTime(contactDates.get(`commerce:${row.id}`))}` : "—"}</span></div></div></article>)}{partners.length === 0 && <Empty message="Aucun partenaire actif n’est disponible." />}</div> : <div className="space-y-3">{prospectFormOpen && <form onSubmit={createProspect} className={`${cardClass} grid gap-3 sm:grid-cols-2 xl:grid-cols-4`}><Field label="Nom de l’établissement"><input required value={prospectForm.establishmentName} onChange={(event) => setProspectForm({ ...prospectForm, establishmentName: event.target.value })} className={fieldClass} /></Field><Field label="Catégorie"><select value={prospectForm.category} onChange={(event) => { const category = BUSINESS_CATEGORIES.find((item) => item.id === event.target.value)!; setProspectForm({ ...prospectForm, category: category.id, specialty: category.specialties[0]?.id ?? "" }); }} className={fieldClass}>{BUSINESS_CATEGORIES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></Field><Field label="Spécialité"><select value={prospectForm.specialty} onChange={(event) => setProspectForm({ ...prospectForm, specialty: event.target.value })} className={fieldClass}>{(BUSINESS_CATEGORIES.find((item) => item.id === prospectForm.category)?.specialties ?? []).map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></Field><Field label="Quartier"><input value={prospectForm.quartier} onChange={(event) => setProspectForm({ ...prospectForm, quartier: event.target.value })} className={fieldClass} /></Field><Field label="Adresse"><input value={prospectForm.postalAddress} onChange={(event) => setProspectForm({ ...prospectForm, postalAddress: event.target.value })} className={fieldClass} /></Field><Field label="Décideur"><input value={prospectForm.decisionMaker} onChange={(event) => setProspectForm({ ...prospectForm, decisionMaker: event.target.value })} className={fieldClass} /></Field><Field label="Téléphone"><input value={prospectForm.phone} onChange={(event) => setProspectForm({ ...prospectForm, phone: event.target.value })} className={fieldClass} /></Field><Field label="Commandes estimées / jour"><input type="number" min="0" value={prospectForm.estimatedOrdersPerDay} onChange={(event) => setProspectForm({ ...prospectForm, estimatedOrdersPerDay: event.target.value })} className={fieldClass} /></Field><Field label="Commercial"><input value={prospectForm.visitedBy} onChange={(event) => setProspectForm({ ...prospectForm, visitedBy: event.target.value })} className={fieldClass} placeholder="Ex. Audrey" /></Field><Field label="Date de visite"><input type="date" value={prospectForm.visitDate} onChange={(event) => setProspectForm({ ...prospectForm, visitDate: event.target.value })} className={fieldClass} /></Field><Field label="Étape pipeline"><select value={prospectForm.status} onChange={(event) => setProspectForm({ ...prospectForm, status: event.target.value })} className={fieldClass}><option value="a_demarcher">À démarcher</option><option value="visite_demo">Visite / démo effectuée</option><option value="reflexion">En réflexion</option><option value="valide">Validé</option></select></Field><Field label="Notes"><input value={prospectForm.notes} onChange={(event) => setProspectForm({ ...prospectForm, notes: event.target.value })} className={fieldClass} /></Field><div className="flex items-end gap-2 xl:col-span-4"><Button type="submit" className="bg-[#b95e41] hover:bg-[#a84e33]">Enregistrer le prospect</Button><Button type="button" variant="outline" onClick={() => setProspectFormOpen(false)}>Annuler</Button></div></form>}
            {data.prospects.map((row: any) => <article key={row.id} className={`${cardClass} flex flex-col gap-3 md:flex-row md:items-center md:justify-between`}><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="font-bold">{row.establishment_name}</h3><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${statusTone(row.status)}`}>{statusLabel(row.status)}</span></div><p className="mt-1 text-xs text-[#80695e]">{businessCategoryLabel(row.category)} · {businessSpecialtyLabel(row.specialty)} · {row.quartier || "Quartier à renseigner"}</p><p className="mt-1 text-xs text-[#907a6f]">{row.decision_maker || "Décideur non renseigné"} · {row.phone || "Téléphone absent"} · {row.estimated_orders_per_day ?? "—"} commandes/jour · Visite {shortDate(row.visit_date)}</p>{(row.last_contact_at || contactDates.get(`prospect:${row.id}`)) && <p className="mt-1 text-[10px] text-[#92796e]">Dernier contact : {shortDate(row.last_contact_at || contactDates.get(`prospect:${row.id}`))} à {shortTime(row.last_contact_at || contactDates.get(`prospect:${row.id}`))}</p>}{row.notes && <p className="mt-2 text-sm text-[#675349]">{row.notes}</p>}</div><div className="flex flex-wrap items-center gap-2"><select aria-label={`Étape du prospect ${row.establishment_name}`} value={row.status} onChange={(event) => void changeStatus(row, event.target.value)} className="min-h-10 rounded-xl border border-[#ead8ce] bg-white px-2 text-xs font-semibold">{[["a_demarcher", "À démarcher"], ["visite_demo", "Visite / démo"], ["reflexion", "En réflexion"], ["valide", "Validé"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>{row.phone && <a href={`https://wa.me/${normalizeWhatsapp(row.phone)}`} target="_blank" rel="noreferrer" onClick={() => void recordContact({ data: { contactType: "prospect", contactId: row.id, contactName: row.establishment_name, templateKey: "prospection" } })} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#e5c8b8] px-3 text-xs font-bold text-[#278250]"><MessageCircle className="size-3.5" />Relancer</a>}{row.status === "valide" && <button onClick={() => void convertProspect(row)} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#b95e41] px-3 text-xs font-bold text-white"><Check className="size-3.5" />Convertir en partenaire</button>}</div></article>)}{data.prospects.length === 0 && <Empty message="Aucun prospect dans le pipeline." />}</div>}
        </section>}

        {tab === "pay" && data && <section className="space-y-5"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-[#ad6248]">Versements et rémunération</p><h2 className="mt-1 font-display text-2xl font-extrabold sm:text-3xl">Paie & reversements</h2><p className="mt-1 text-sm text-[#81695e]">Gains livreurs, paiements consignés et reversements commerçants.</p></div><div className="grid gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(330px,.9fr)]"><div className={cardClass}><h3 className="mb-2 font-display font-extrabold">Paie & gains livreurs</h3><DriverPayments code={data.user.code} summary={walletSummary} refreshSummary={async () => { await refreshWallets(); await refresh(true); }} /></div><div className={`${cardClass} h-fit`}><div className="mb-3 flex items-center justify-between"><div><h3 className="font-display font-extrabold">Reversements commerçants</h3><p className="mt-1 text-xs text-[#856d61]">Périodes calculées à la clôture des commandes payées</p></div><span className="grid size-9 place-items-center rounded-xl bg-[#fff0e7] text-[#a75235]"><Store className="size-4" /></span></div><div className="space-y-2">{data.settlements.map((item: any) => { const restaurant = data.restaurants.find((row: any) => row.id === item.restaurant_id); return <div key={item.id} className="rounded-xl border border-[#f0e2da] p-3"><div className="flex items-start justify-between gap-2"><div><b className="text-sm">{restaurant?.business_name || restaurant?.nom || "Commerce"}</b><p className="mt-0.5 text-[11px] text-[#8b756a]">{shortDate(item.periode_debut)} – {shortDate(item.periode_fin)}</p></div><span className={`rounded-full px-2 py-1 text-[10px] font-bold ${item.statut === "payes" ? "bg-emerald-50 text-emerald-700" : item.statut === "litige" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800"}`}>{item.statut === "payes" ? "Payé" : item.statut === "litige" ? "Litige" : "À reverser"}</span></div><div className="mt-2 flex items-center justify-between border-t border-[#f3e8e2] pt-2"><div><span className="text-[10px] text-[#92796e]">Net à verser</span><b className="block text-sm">{fcfa(item.net_a_verser)}</b></div>{item.statut !== "payes" && item.statut !== "litige" && <div className="flex items-center gap-2"><input aria-label={`Référence du reversement ${restaurant?.nom || "commerce"}`} value={settlementRefs[item.id] ?? ""} onChange={(event) => setSettlementRefs({ ...settlementRefs, [item.id]: event.target.value })} placeholder="Réf. Wave" className="w-28 rounded-lg border border-[#ead8ce] px-2 py-2 text-xs" /><button onClick={() => void settle(item)} className="min-h-9 rounded-lg bg-[#278250] px-2.5 text-[11px] font-bold text-white">Marquer payé</button></div>}</div></div>; })}{data.settlements.length === 0 && <Empty message="Aucun reversement enregistré." />}</div></div></div></section>}

        {tab === "accounts" && data && <section className="space-y-5"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-[#ad6248]">Facturation et pilotage financier</p><h2 className="mt-1 font-display text-2xl font-extrabold sm:text-3xl">Comptabilité & factures</h2><p className="mt-1 text-sm text-[#81695e]">Factures plateforme, volumes encaissés et dépenses opérationnelles.</p></div><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Kpi label="Recettes brutes" value={fcfa(monthlyGross)} icon={TrendingUp} detail={`Période ${monthFilter}`} /><Kpi label="Commissions nettes" value={fcfa(monthlyNet)} icon={CircleDollarSign} detail={`Période ${monthFilter}`} /><Kpi label="Frais de livraison" value={fcfa(monthlyFees)} icon={Bike} detail={`Période ${monthFilter}`} /><Kpi label="Charges saisies" value={fcfa(monthlyExpenseTotal)} icon={Wallet} detail={`Période ${monthFilter}`} /></div><div className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(300px,.7fr)]"><div className={cardClass}><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-display font-extrabold">Factures centralisées</h3><p className="mt-1 text-xs text-[#856d61]">Factures clients FAC-[RESTO] et commissions FAC-VIV</p></div><div className="flex gap-2"><input aria-label="Mois de comptabilité" type="month" value={monthFilter} onChange={(event) => setMonthFilter(event.target.value)} className="rounded-xl border border-[#ead8ce] bg-white px-2 text-xs" /><button onClick={() => exportCsv(data, monthFilter)} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#e5c8b8] px-3 text-xs font-bold text-[#89513b]"><ArrowDownToLine className="size-3.5" />CSV</button><button onClick={() => window.print()} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#b95e41] px-3 text-xs font-bold text-white"><FileText className="size-3.5" />PDF</button></div></div><div className="mt-4 overflow-x-auto"><table className="w-full min-w-[620px] text-left text-xs"><thead><tr className="border-b border-[#f0e2da] text-[10px] uppercase tracking-wide text-[#91796d]"><th className="px-2 py-2">Facture</th><th className="px-2 py-2">Émetteur / client</th><th className="px-2 py-2">Type</th><th className="px-2 py-2">Date</th><th className="px-2 py-2 text-right">Montant</th></tr></thead><tbody>{data.invoices.filter((item: any) => item.issued_at?.slice(0, 7) === monthFilter).map((item: any) => <tr key={item.id} className="border-b border-[#f5ebe5]"><td className="px-2 py-3 font-bold">{item.invoice_number}</td><td className="px-2 py-3">{item.issuer_name} → {item.recipient_name}</td><td className="px-2 py-3">{item.invoice_type === "vivis_delivery" ? "Commission VIVIS" : "Vente commerce"}</td><td className="px-2 py-3">{shortDate(item.issued_at)}</td><td className="px-2 py-3 text-right font-bold">{fcfa(item.total_amount)}</td></tr>)}</tbody></table>{data.invoices.filter((item: any) => item.issued_at?.slice(0, 7) === monthFilter).length === 0 && <p className="py-6 text-center text-sm text-[#856d61]">Aucune facture sur ce mois.</p>}</div><div className="mt-3 rounded-xl bg-[#faf5f1] p-3 text-sm"><div className="flex justify-between"><span>Charges opérationnelles</span><b>{fcfa(data.expenses.filter((row: any) => row.incurred_on?.slice(0, 7) === monthFilter).reduce((sum: number, row: any) => sum + Number(row.amount ?? 0), 0))}</b></div><div className="mt-2 flex justify-between border-t border-[#eadbd2] pt-2 font-extrabold"><span>Résultat net indicatif</span><b className="text-[#a94f34]">{fcfa(monthlyNet - monthlyExpenseTotal)}</b></div></div></div><div className={`${cardClass} h-fit`}><h3 className="font-display font-extrabold">Saisir une dépense</h3><p className="mt-1 text-xs text-[#856d61]">Carburant, communication, matériel et autres charges.</p><form onSubmit={addExpense} className="mt-3 space-y-3"><Field label="Catégorie"><select value={expenseForm.category} onChange={(event) => setExpenseForm({ ...expenseForm, category: event.target.value as ExpenseCategory })} className={fieldClass}><option value="carburant">Carburant</option><option value="communication">Communication</option><option value="materiel">Matériel</option><option value="autre">Autre</option></select></Field><Field label="Libellé"><input required value={expenseForm.description} onChange={(event) => setExpenseForm({ ...expenseForm, description: event.target.value })} className={fieldClass} /></Field><div className="grid grid-cols-2 gap-2"><Field label="Montant FCFA"><input required type="number" min="1" value={expenseForm.amount} onChange={(event) => setExpenseForm({ ...expenseForm, amount: event.target.value })} className={fieldClass} /></Field><Field label="Date"><input type="date" required value={expenseForm.incurredOn} onChange={(event) => setExpenseForm({ ...expenseForm, incurredOn: event.target.value })} className={fieldClass} /></Field></div><Field label="Référence"><input value={expenseForm.reference} onChange={(event) => setExpenseForm({ ...expenseForm, reference: event.target.value })} className={fieldClass} /></Field><Button type="submit" className="w-full bg-[#b95e41] hover:bg-[#a84e33]">Ajouter la charge</Button></form><div className="mt-4 space-y-2 border-t border-[#f0e2da] pt-3">{data.expenses.filter((row: any) => row.incurred_on?.slice(0, 7) === monthFilter).slice(0, 5).map((row: any) => <div key={row.id} className="flex items-center justify-between gap-2 text-xs"><span className="truncate">{row.description} · {shortDate(row.incurred_on)}</span><b className="shrink-0">{fcfa(row.amount)}</b></div>)}</div></div></div></section>}

        {tab === "whatsapp" && data && <section className="space-y-5"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-[#ad6248]">Répertoire de Korhogo</p><h2 className="mt-1 font-display text-2xl font-extrabold sm:text-3xl">WhatsApp & contacts</h2><p className="mt-1 text-sm text-[#81695e]">Contacts partenaires, prospects, livreurs et clients issus de VIVIS.</p></div><div className="grid gap-4"><div className={cardClass}><div className="flex flex-col gap-3 sm:flex-row"><label className="relative flex-1"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#9a8175]" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Nom, téléphone ou quartier…" className={`${fieldClass} mt-0 pl-9`} /></label><span className="self-center text-xs text-[#8b756a]">{filteredContacts.length} contacts</span></div><div className="my-3 flex gap-1 overflow-x-auto pb-1">{[["all", "Tous"], ["commerce", "Commerces"], ["livreur", "Livreurs"], ["prospect", "Prospects"], ["client", "Clients"], ["admin", "Admins"]].map(([key, label]) => <button key={key} onClick={() => setContactFilter(key as "all" | ContactKind)} className={`shrink-0 rounded-full px-3 py-2 text-[11px] font-bold ${contactFilter === key ? "bg-[#b95e41] text-white" : "bg-[#f7eee8] text-[#765f54] hover:bg-[#f0dfd5]"}`}>{label}</button>)}</div><div className="grid gap-2 sm:grid-cols-2">{filteredContacts.map((contact) => <div key={`${contact.kind}-${contact.id}`} className="flex min-w-0 items-center gap-3 rounded-xl border border-[#f0e2da] p-3"><Initials name={contact.name} /><div className="min-w-0 flex-1"><div className="flex items-center gap-1.5"><b className="truncate text-xs">{contact.name}</b><span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold ${contact.kind === "commerce" ? "bg-orange-50 text-orange-800" : contact.kind === "livreur" ? "bg-blue-50 text-blue-800" : contact.kind === "prospect" ? "bg-violet-50 text-violet-800" : contact.kind === "admin" ? "bg-slate-100 text-slate-700" : "bg-emerald-50 text-emerald-800"}`}>{contact.badge}</span></div><p className="mt-0.5 truncate text-[10px] text-[#887166]">{contact.phone ? `+${normalizeWhatsapp(contact.phone) || contact.phone}` : "Numéro absent"} · {contact.quartier || "Korhogo"}</p>{contact.code && <p className="mt-1 inline-flex max-w-full flex-wrap items-center gap-1 rounded-md bg-[#f7eee8] px-1.5 py-1 text-[9px] font-semibold text-[#795646]"><KeyRound aria-hidden="true" className="size-3 shrink-0" />Code d’accès : <span className="break-all font-mono tracking-wide">{contact.code}</span></p>}{contact.lastContact && <p className="mt-1 text-[9px] text-[#988176]">Dernier contact : {shortDate(contact.lastContact)}</p>}</div><button onClick={() => composeFor(contact)} aria-label={`Écrire à ${contact.name} sur WhatsApp`} className="grid size-9 shrink-0 place-items-center rounded-full bg-[#e9f7ee] text-[#278250] transition hover:bg-[#d5f0df]"><MessageCircle className="size-4" /></button></div>)}{filteredContacts.length === 0 && <Empty message="Aucun contact ne correspond à la recherche." />}</div></div>

          </div></section>}

        {tab === "profile" && data && <section className="space-y-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.18em] text-[#ad6248]">Compte et coordonnées</p>
            <h2 className="mt-1 font-display text-2xl font-extrabold sm:text-3xl">Mon profil</h2>
            <p className="mt-1 text-sm text-[#81695e]">Configurez les informations de contact de votre compte CEO.</p>
          </div>
          {profileLoading ? (
            <div className={`${cardClass} flex items-center gap-3 text-sm text-[#80695e]`}><RefreshCw className="size-4 animate-spin text-[#bd6346]" />Chargement de votre profil…</div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-[minmax(240px,.7fr)_minmax(0,1.3fr)]">
              <aside className={`${cardClass} h-fit`}>
                <div className="flex items-center gap-3">
                  {profilePhotoUrl ? <img src={profilePhotoUrl} alt={`Photo de ${profileForm.name || data.user.name}`} className="size-14 shrink-0 rounded-full object-cover ring-2 ring-[#f0dfd5] sm:size-16" /> : <Initials name={profileForm.name || data.user.name} large />}
                  <div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#ad6248]">Direction générale</p><h3 className="mt-1 truncate font-display text-lg font-extrabold">{profileForm.name || data.user.name}</h3></div>
                </div>
                <label className={`mt-4 inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl bg-[#b95e41] px-3 text-xs font-bold text-white transition hover:bg-[#a84e33] ${profilePhotoSaving ? "pointer-events-none opacity-70" : ""}`}>
                  {profilePhotoSaving ? "Envoi de la photo…" : profilePhotoUrl ? "Modifier ma photo" : "Ajouter ma photo"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    disabled={profilePhotoSaving}
                    onChange={(event) => {
                      const input = event.currentTarget;
                      const file = input.files?.[0];
                      if (file) void uploadCeoPhoto(file);
                      input.value = "";
                    }}
                  />
                </label>
                <p className="mt-2 text-[10px] text-[#90786d]">JPG, PNG ou WebP · 12 Mo maximum</p>
                <div className="mt-4 space-y-2 border-t border-[#f0e2da] pt-3 text-xs">
                  <p className="flex items-center justify-between gap-3"><span className="text-[#90786d]">Rôle</span><b className="rounded-full bg-[#fff0e7] px-2.5 py-1 text-[#934d35]">CEO</b></p>
                  <p className="flex items-center justify-between gap-3"><span className="text-[#90786d]">Code du compte</span><code className="break-all font-bold text-[#49352d]">{profileCode || data.user.code}</code></p>
                </div>
                <p className="mt-3 text-[11px] leading-5 text-[#8a7267]">Le code du compte est conservé pour ne pas interrompre votre accès.</p>
              </aside>

              <form onSubmit={submitProfile} className={`${cardClass} space-y-4`}>
                <div><h3 className="font-display font-extrabold">Informations personnelles</h3><p className="mt-1 text-xs text-[#856d61]">Ces coordonnées servent aux échanges professionnels VIVIS.</p></div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Nom complet"><input required minLength={2} maxLength={120} autoComplete="name" value={profileForm.name} onChange={(event) => setProfileForm({ ...profileForm, name: event.target.value })} className={fieldClass} /></Field>
                  <Field label="E-mail de contact"><input type="email" maxLength={254} autoComplete="email" value={profileForm.email} onChange={(event) => setProfileForm({ ...profileForm, email: event.target.value })} className={fieldClass} placeholder="nom@exemple.com" /></Field>
                  <Field label="Téléphone"><input type="tel" maxLength={32} autoComplete="tel" value={profileForm.phone} onChange={(event) => setProfileForm({ ...profileForm, phone: event.target.value })} className={fieldClass} placeholder="+225 …" /></Field>
                  <Field label="Adresse / quartier"><input maxLength={180} autoComplete="street-address" value={profileForm.postalAddress} onChange={(event) => setProfileForm({ ...profileForm, postalAddress: event.target.value })} className={fieldClass} placeholder="Korhogo, quartier…" /></Field>
                </div>
                {profileError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">{profileError}</p>}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#f0e2da] pt-3">
                  <p className="max-w-md text-[11px] leading-5 text-[#8a7267]">Les modifications sont enregistrées sur votre compte CEO.</p>
                  <Button type="submit" disabled={profileSaving || profileLoading} className="bg-[#b95e41] hover:bg-[#a84e33]"><Save className="mr-2 size-4" />{profileSaving ? "Enregistrement…" : "Enregistrer le profil"}</Button>
                </div>
              </form>

              <section className={`${cardClass} space-y-3`} aria-labelledby="ceo-driver-link-heading">
                <div>
                  <h3 id="ceo-driver-link-heading" className="font-display font-extrabold">Accès à l’espace livreur</h3>
                  <p className="mt-1 text-xs text-[#856d61]">Associez une fiche active dont le téléphone correspond à celui de votre profil CEO. La session gardera la course et le portefeuille de cette fiche.</p>
                </div>
                <Field label="Fiche livreur">
                  <select value={selectedDriverCode} onChange={(event) => setSelectedDriverCode(event.target.value)} className={fieldClass}>
                    <option value="">Aucune fiche associée</option>
                    {driverCandidates.map((driver) => <option key={driver.code} value={driver.code}>{driver.name} · {driver.code}</option>)}
                    {linkedDriverCode && !driverCandidates.some((driver) => driver.code === linkedDriverCode) && <option value={linkedDriverCode}>{linkedDriverCode} · fiche actuelle</option>}
                  </select>
                </Field>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-[11px] text-[#8a7267]">{linkedDriverCode ? `Fiche liée : ${linkedDriverCode}` : "Aucune fiche livreur n’est liée."}</p>
                  <Button type="button" disabled={driverLinkSaving || profileLoading || selectedDriverCode === (linkedDriverCode ?? "")} onClick={() => void saveDriverLink()} className="bg-[#b95e41] hover:bg-[#a84e33]">
                    <Bike className="mr-2 size-4" />{driverLinkSaving ? "Association…" : "Enregistrer la fiche"}
                  </Button>
                </div>
              </section>

              <section className={`${cardClass} space-y-3`} aria-labelledby="ceo-restaurant-link-heading">
                <div>
                  <h3 id="ceo-restaurant-link-heading" className="font-display font-extrabold">Accès à l’espace Restaurant</h3>
                  <p className="mt-1 text-xs text-[#856d61]">Associez la fiche active du commerce dont le téléphone correspond à celui de votre profil CEO.</p>
                </div>
                <Field label="Fiche commerce">
                  <select value={selectedRestaurantCode} onChange={(event) => setSelectedRestaurantCode(event.target.value)} className={fieldClass}>
                    <option value="">Aucune fiche associée</option>
                    {restaurantCandidates.map((restaurant) => <option key={restaurant.code} value={restaurant.code}>{restaurant.name} · {restaurant.code}</option>)}
                    {linkedRestaurantCode && !restaurantCandidates.some((restaurant) => restaurant.code === linkedRestaurantCode) && <option value={linkedRestaurantCode}>{linkedRestaurantCode} · fiche actuelle</option>}
                  </select>
                </Field>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-[11px] text-[#8a7267]">{linkedRestaurantCode ? `Fiche liée : ${linkedRestaurantCode}` : "Aucune fiche commerce n’est liée."}</p>
                  <Button type="button" disabled={restaurantLinkSaving || profileLoading || selectedRestaurantCode === (linkedRestaurantCode ?? "")} onClick={() => void saveRestaurantLink()} className="bg-[#b95e41] hover:bg-[#a84e33]">
                    <Store className="mr-2 size-4" />{restaurantLinkSaving ? "Association…" : "Enregistrer la fiche"}
                  </Button>
                </div>
              </section>
              {allowedRoles.includes("admin") && !adminMfaVerified && (
                <section className={`${cardClass} flex flex-wrap items-center justify-between gap-3`} aria-labelledby="ceo-admin-mfa-heading">
                  <div>
                    <h3 id="ceo-admin-mfa-heading" className="font-display font-extrabold">Activer l’accès Admin</h3>
                    <p className="mt-1 text-xs text-[#856d61]">Validez votre session administrateur par 2FA pour afficher cet espace dans le sélecteur.</p>
                  </div>
                  <Button type="button" onClick={() => window.location.assign("/?admin=login")} className="bg-[#b95e41] hover:bg-[#a84e33]">
                    <ShieldCheck className="mr-2 size-4" />Vérifier par 2FA
                  </Button>
                </section>
              )}
            </div>
          )}
        </section>}
      </div>
      <Dialog open={composer !== null} onOpenChange={(open) => { if (!open) setComposer(null); }}>
        <DialogContent className="max-h-[92dvh] w-[calc(100vw-1rem)] max-w-xl overflow-y-auto rounded-3xl border-[#f0dfd5] bg-white p-5 text-[#342924] sm:p-6">
          {composer && <>
            <DialogHeader className="text-left">
              <DialogTitle className="font-display text-xl font-extrabold">Préparer un message WhatsApp</DialogTitle>
              <DialogDescription>Choisissez un modèle ou écrivez votre message avant d’ouvrir la discussion.</DialogDescription>
            </DialogHeader>
            <div className="rounded-xl bg-[#faf5f1] p-3">
              <p className="text-sm font-bold">{composer.name}</p>
              <p className="mt-1 text-xs text-[#80695e]">{composer.badge} · {composer.phone ? '+' + (normalizeWhatsapp(composer.phone) || composer.phone) : "Numéro à renseigner"}</p>
              {composer.code && <p className="mt-1 text-xs text-[#80695e]">Code d’accès : <code className="font-mono font-bold tracking-wide text-[#795646]">{composer.code}</code></p>}
            </div>
            <form id="ceo-whatsapp-message-form" onSubmit={(event) => openWhatsApp(event, composer)} className="space-y-3">
              <Field label="Modèle rapide">
                <select value={template} onChange={(event) => { setTemplate(event.target.value); setMessage(quickMessage(event.target.value, composer)); }} className={fieldClass}>
                  <option value="libre">Message libre</option>
                  <option value="retard">Relance retard / commande</option>
                  <option value="reversement">Confirmation reversement Wave</option>
                  <option value="prospection">Suivi prospection commerciale</option>
                  <option value="support">Support / assistance</option>
                </select>
              </Field>
              <Field label="Message">
                <textarea rows={6} value={message} onChange={(event) => setMessage(event.target.value)} maxLength={1200} className={fieldClass + " resize-y"} placeholder="Saisissez votre message ici…" />
              </Field>
              <p className="text-right text-[11px] text-[#8b756a]">{message.length}/1200 caractères</p>
            </form>
            <DialogFooter className="gap-2 sm:gap-2">
              <Button type="button" variant="outline" onClick={() => setComposer(null)}>Annuler</Button>
              <Button type="submit" form="ceo-whatsapp-message-form" className="bg-[#25a45a] text-white hover:bg-[#188749]"><Send className="mr-2 size-4" />Ouvrir WhatsApp</Button>
            </DialogFooter>
          </>}
        </DialogContent>
      </Dialog>
      <div className="pb-[env(safe-area-inset-bottom)] text-center text-[10px] text-[#997f72]">VIVIS · Direction générale · Korhogo</div>
    </main>
  );
}

function Kpi({ label, value, detail, icon: Icon }: { label: string; value: string; detail: string; icon: typeof Activity }) {
  return <article className={`${cardClass} flex min-h-[132px] flex-col justify-between`}><div className="flex items-center justify-between gap-2"><span className="text-xs font-bold text-[#80675c]">{label}</span><span className="grid size-9 place-items-center rounded-xl bg-[#fff0e7] text-[#a75235]"><Icon className="size-4" /></span></div><div><p className="mt-3 truncate font-display text-xl font-extrabold tracking-tight text-[#49352d] sm:text-2xl">{value}</p><p className="mt-1 line-clamp-2 text-[10px] leading-4 text-[#8a7267]">{detail}</p></div></article>;
}
function Field({ label, children }: { label: string; children: ReactNode }) { return <label className="block text-xs font-bold text-[#775f54]">{label}{children}</label>; }
function Initials({ name, large = false, image }: { name: string; large?: boolean; image?: string | null }) { const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toLocaleUpperCase("fr") || "V"; return <span className={`grid shrink-0 place-items-center overflow-hidden rounded-full bg-[#f5e6dc] font-display font-extrabold text-[#925039] ${large ? "size-14 text-lg" : "size-9 text-xs"}`}>{image ? <img src={image} alt="" className="size-full object-cover" /> : initials}</span>; }
function Info({ label, value, icon: Icon }: { label: string; value: string; icon: typeof MapPin }) { return <div className="flex min-w-0 items-start gap-2 rounded-xl bg-[#faf5f1] p-3"><Icon className="mt-0.5 size-4 shrink-0 text-[#ae654b]" /><div className="min-w-0"><span className="block text-[10px] text-[#90786d]">{label}</span><b className="mt-1 block truncate text-xs">{value}</b></div></div>; }
function MiniMetric({ label, value }: { label: string; value: string }) { return <div className="rounded-xl bg-[#faf5f1] p-3"><span className="block text-[10px] text-[#90786d]">{label}</span><b className="mt-1 block font-display text-lg">{value}</b></div>; }
function Empty({ message }: { message: string }) { return <div className="col-span-full rounded-xl bg-[#faf5f1] px-4 py-6 text-center text-sm text-[#80695e]">{message}</div>; }
function exportCsv(data: any, month: string) {
  const invoiceRows = data.invoices.filter((item: any) => item.issued_at?.slice(0, 7) === month)
    .map((item: any) => ["Facture", item.invoice_number, item.invoice_type, item.issuer_name, item.recipient_name, item.issued_at, "", item.total_amount]);
  const orderRows = (data.paidOrders ?? []).filter((item: any) => item.paid_at?.slice(0, 7) === month)
    .map((item: any) => ["Commande payée", item.ref, item.type_commande, "VIVIS", "Client / commerce", item.paid_at, Number(item.goods ?? 0) + Number(item.fee ?? 0), Number(item.commission_vivis ?? 0) + Number(item.delivery_vivis_amount ?? 0)]);
  const expenseRows = data.expenses.filter((item: any) => item.incurred_on?.slice(0, 7) === month)
    .map((item: any) => ["Dépense", item.id, item.category, item.description, "VIVIS", item.incurred_on, -Number(item.amount ?? 0), -Number(item.amount ?? 0)]);
  const header = ["Enregistrement", "Référence", "Type / catégorie", "Émetteur / libellé", "Destinataire", "Date", "Volume FCFA", "Net / total FCFA"];
  const escape = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
  const content = [header, ...invoiceRows, ...orderRows, ...expenseRows].map((row) => row.map(escape).join(";")).join("\r\n");
  const blob = new Blob([`\ufeff${content}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob); const link = document.createElement("a");
  link.href = url; link.download = `vivis-comptabilite-${month}.csv`; link.click(); URL.revokeObjectURL(url);
}
