export type Role = "admin" | "ceo" | "distributeur" | "fournisseur" | "livreur" | "client" | "restaurant" | "restaurateur" | "restaurateur_equipe" | "particulier";

export type Product = { id: string; name: string; price: number; unit: string };
export const PRODUCTS: Product[] = [
  { id: "p1", name: "Bière Flag 65cl", price: 9000, unit: "casier" },
  { id: "p2", name: "Coca-Cola 33cl", price: 7200, unit: "pack 24" },
  { id: "p3", name: "Eau Awa 1.5L", price: 3000, unit: "pack 6" },
  { id: "p4", name: "Riz parfumé 25kg", price: 17500, unit: "sac" },
  { id: "p5", name: "Huile Dinor 5L", price: 6500, unit: "bidon" },
];

export type Depot = { id: string; name: string; x: number; y: number; stock: Record<string, number>; threshold: number };
export const DEPOTS: Depot[] = [
  { id: "d1", name: "Entrepôt Central", x: 50, y: 48, stock: { p1: 120, p2: 80, p3: 200, p4: 40, p5: 60 }, threshold: 20 },
  { id: "d2", name: "Dépôt Soba", x: 28, y: 30, stock: { p1: 25, p2: 18, p3: 60, p4: 12, p5: 22 }, threshold: 15 },
  { id: "d3", name: "Dépôt Petit-Paris", x: 72, y: 66, stock: { p1: 40, p2: 30, p3: 14, p4: 9, p5: 30 }, threshold: 15 },
];

export type Tier = { max: number; fee: number };
export const DEFAULT_TIERS: Tier[] = [
  { max: 25000, fee: 1000 },
  { max: 75000, fee: 2000 },
  { max: 150000, fee: 3000 },
  { max: Infinity, fee: 5000 },
];

export const deliveryFee = (amount: number, tiers: Tier[]) =>
  (tiers.find((t) => amount <= t.max) ?? tiers[tiers.length - 1]!).fee;

/** Bons de commande : 10% distributeur, puis le reste suit le partage configuré. */
export const splitFee = (fee: number, driverShare: number) => {
  const distributor = Math.round(fee * 0.1);
  const rest = fee - distributor;
  const driver = Math.round(rest * driverShare);
  return { distributor, vivis: rest - driver, driver };
};

/** Hors bon : les frais suivent le partage configuré entre VIVIS et le livreur. */
export const splitOrderFee = (fee: number, driverShare: number, kind?: OrderKind) => {
  if (kind === "bon") return splitFee(fee, driverShare);
  const driver = Math.round(fee * driverShare);
  return { distributor: 0, vivis: fee - driver, driver };
};

export type Line = { productId: string; qty: number };
export type OrderKind = "course" | "catalogue" | "bon" | "repas" | "restaurant" | "colis";
export type PaymentMethod = "especes" | "wave" | "orange_money" | "mtn_momo" | "moov_money";
export type PaymentTiming = "prepayes" | "livraison";
export type CustomerDeliveryLocation = { address: string; lat: number | null; lng: number | null };
export type OrderInvoiceLine = {
  name: string;
  quantity: number;
  unitPrice?: number;
  optionsPrice?: number;
  lineTotal: number;
  options?: string[];
};

export type OrderInvoice = {
  id: string;
  invoice_type: "restaurant_customer" | "vivis_delivery";
  invoice_number: string;
  issued_at: string;
  issuer_name: string;
  issuer_code: string | null;
  issuer_address: string | null;
  issuer_phone: string | null;
  recipient_name: string;
  recipient_phone: string | null;
  order_ref: string;
  delivery_neighborhood: string | null;
  line_items: OrderInvoiceLine[];
  goods_amount: number;
  delivery_fee: number;
  total_amount: number;
  currency: string;
  fne_status?: "disabled" | "configuration_required" | "submitted" | "certified" | "error";
  fne_number?: string | null;
  fne_qr_code_url?: string | null;
  fne_certified_at?: string | null;
};

export function normalizeOrderInvoiceLines(value: unknown): OrderInvoiceLine[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
    const line = entry as Record<string, unknown>;
    const number = (key: string) => {
      const candidate = line[key];
      return typeof candidate === "number" && Number.isFinite(candidate) ? candidate : null;
    };
    const quantity = number("quantity");
    const lineTotal = number("lineTotal");
    if (quantity === null || lineTotal === null || typeof line["name"] !== "string") return [];
    const unitPrice = number("unitPrice");
    const optionsPrice = number("optionsPrice");
    const options = Array.isArray(line["options"])
      ? line["options"].filter((option): option is string => typeof option === "string")
      : undefined;
    return [{
      name: line["name"],
      quantity,
      lineTotal,
      ...(unitPrice !== null ? { unitPrice } : {}),
      ...(optionsPrice !== null ? { optionsPrice } : {}),
      ...(options?.length ? { options } : {}),
    }];
  });
}
export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  especes: "Espèces",
  wave: "Wave",
  orange_money: "Orange Money",
  mtn_momo: "MTN MoMo",
  moov_money: "Moov Money",
};

export const paymentDescription = (
  timing?: PaymentTiming | null,
  method?: PaymentMethod | null,
) => {
  if (!method) return null;
  const label = PAYMENT_METHOD_LABELS[method];
  return timing === "prepayes" ? `Direct au restaurant · ${label}` : `À la livraison · ${label}`;
};

export type Order = {
  id: string;
  client: string;
  depotId: string;
  lines: Line[];
  mode: "bloquee" | "modifiable";
  status: "bon" | "en_attente" | "en_livraison" | "livree" | "payee" | "annulee";
  fee?: number;
  paidAt?: string;
  createdAt?: string;
  archivedAt?: string | null;
  rawStatus?: string;
  cancelReason?: string | null;
  deliveryQuartier?: string | null;
  deliveryAddressLabel?: string | null;
  deliveryLandmark?: string | null;
  receivedAt?: string | null;
  acceptedAt?: string | null;
  adminAssignedAt?: string | null;
  readyAt?: string | null;
  pickedUpAt?: string | null;
  closedAt?: string | null;
  rating?: number | null;
  review?: string | null;
  restaurantId?: string | null;
  restaurantDeliveredAt?: string | null;
  restaurantItems?: {
    dishId: string;
    name: string;
    quantity: number;
    unitPrice?: number;
    optionsPrice?: number;
    photoUrl?: string | null;
  }[];
  restaurantReviews?: { dishId: string | null; rating: number; review: string | null }[];
  refusals?: { driver: string; reason: string; at: string }[];
  driverCode?: string | null;
  dbId?: string;
  driver?: string | null;
  restaurantName?: string | null;
  restaurantLat?: number | null;
  restaurantLng?: number | null;
  deliveredAt?: string | null;
  goods?: number;
  description?: string | null;
  address?: string | null;
  lat?: number | null;
  lng?: number | null;
  kind?: OrderKind;
  sourceType?: "app" | "external_api";
  externalOrderRef?: string | null;
  restaurantStatus?: string | null;
  deliveryConfirmationCode?: string | null;
  restaurantCommission?: number;
  restaurantNet?: number;
  driverEarning?: number | null;
  vivisDeliveryEarning?: number | null;
  distributorEarning?: number | null;
  driverSharePercent?: number | null;
  pickupAddress?: string | null;
  pickupContact?: string | null;
  parcelDirection?: "send" | "receive" | null;
  pickupScheduledAt?: string | null;
  deliveryContact?: string | null;
  paymentMode?: PaymentTiming | null;
  paymentMethod?: PaymentMethod | null;
  paymentStatus?: string | null;
  paymentReference?: string | null;
  invoices?: OrderInvoice[];
  gpsTrackingEnabled?: boolean;
  driverLat?: number | null;
  driverLng?: number | null;
  driverLocationUpdatedAt?: string | null;
  gpsTrack?: { lat: number; lng: number; capturedAt: string }[];
};

export const fcfa = (n: number) => new Intl.NumberFormat("fr-FR").format(Math.round(n)) + " F";
export const orderTotal = (lines: Line[], products: Product[] = PRODUCTS) =>
  lines.reduce((s, l) => s + (products.find((p) => p.id === l.productId)?.price ?? 0) * l.qty, 0);

export const KIND_LABELS: Record<OrderKind, string> = {
  bon: "Provisions", repas: "Repas", restaurant: "Restaurant", colis: "Colis", catalogue: "Catalogue", course: "Course",
};

export type CustomerSpendingOrder = {
  status: Order["status"];
  goods?: number | null;
  fee?: number | null;
  kind?: string | null;
  createdAt?: string | null;
  paidAt?: string | null;
};

export type CustomerSpendingStats = {
  paid: number;
  total: number;
  average: number;
  last7Days: number;
  byKind: { kind: OrderKind; label: string; count: number; amount: number }[];
  byDay: { day: string; amount: number }[];
};

const isOrderKind = (kind: string | null | undefined): kind is OrderKind =>
  typeof kind === "string" && Object.prototype.hasOwnProperty.call(KIND_LABELS, kind);

const spendingDateKey = (value: string | null | undefined) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
};

export const customerSpendingStats = (
  orders: CustomerSpendingOrder[],
  now = new Date(),
): CustomerSpendingStats => {
  const paidOrders = orders.filter((order) => order.status === "payee");
  const byKind = new Map<OrderKind, { count: number; amount: number }>();
  const byDay = new Map<string, number>();
  const total = paidOrders.reduce((sum, order) => sum + (order.goods ?? 0) + (order.fee ?? 0), 0);

  for (const order of paidOrders) {
    const kind = isOrderKind(order.kind) ? order.kind : "course";
    const kindSummary = byKind.get(kind) ?? { count: 0, amount: 0 };
    kindSummary.count += 1;
    kindSummary.amount += (order.goods ?? 0) + (order.fee ?? 0);
    byKind.set(kind, kindSummary);

    const dateKey = spendingDateKey(order.paidAt ?? order.createdAt);
    if (dateKey) byDay.set(dateKey, (byDay.get(dateKey) ?? 0) + (order.goods ?? 0) + (order.fee ?? 0));
  }

  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today);
    date.setUTCDate(today.getUTCDate() - (6 - index));
    return {
      day: date.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", timeZone: "UTC" }),
      amount: byDay.get(date.toISOString().slice(0, 10)) ?? 0,
    };
  });

  return {
    paid: paidOrders.length,
    total,
    average: paidOrders.length ? Math.round(total / paidOrders.length) : 0,
    last7Days: days.reduce((sum, day) => sum + day.amount, 0),
    byKind: [...byKind].map(([kind, summary]) => ({
      kind,
      label: KIND_LABELS[kind],
      ...summary,
    })).sort((a, b) => b.amount - a.amount),
    byDay: days,
  };
};

export type DriverStats = {
  paid: number;
  ongoing: number;
  earnings: number;
  pending: number;
  goods: number;
  average: number;
  byKind: { kind: OrderKind; label: string; count: number; earnings: number }[];
  byDay: { day: string; earnings: number }[];
};

/** Gains d'un livreur : uniquement ses propres commandes, sur les frais enregistrés. */
export const driverStats = (orders: Order[], driverShare: number, code: string, now = new Date()): DriverStats => {
  const mine = orders.filter((o) => o.driverCode === code);
  const paid = mine.filter((o) => o.status === "payee");
  const ongoing = mine.filter((o) => o.status === "en_livraison");
  const gain = (o: Order) => o.status === "payee" && o.driverEarning != null
    ? o.driverEarning
    : splitOrderFee(o.fee ?? 0, driverShare, o.kind).driver;
  const earnings = paid.reduce((s, o) => s + gain(o), 0);
  const kinds = [...new Set(paid.map((o) => o.kind ?? "course"))];
  const abidjanDateKey = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Abidjan",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const abidjanDayLabel = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Africa/Abidjan",
    day: "2-digit",
    month: "2-digit",
  });
  const [currentYear = 0, currentMonth = 1, currentDay = 1] = abidjanDateKey.format(now).split("-").map(Number);
  return {
    paid: paid.length,
    ongoing: ongoing.length,
    earnings,
    pending: ongoing.reduce((s, o) => s + gain(o), 0),
    goods: paid.reduce((s, o) => s + (o.goods ?? 0), 0),
    average: paid.length ? Math.round(earnings / paid.length) : 0,
    byKind: kinds
      .map((kind) => {
        const rows = paid.filter((o) => (o.kind ?? "course") === kind);
        return { kind, label: KIND_LABELS[kind] ?? kind, count: rows.length, earnings: rows.reduce((s, o) => s + gain(o), 0) };
      })
      .sort((a, b) => b.earnings - a.earnings),
    byDay: Array.from({ length: 7 }, (_, i) => {
      const d = new Date(Date.UTC(currentYear, currentMonth - 1, currentDay - (6 - i)));
      const key = abidjanDateKey.format(d);
      return {
        day: abidjanDayLabel.format(d),
        earnings: paid.filter((o) => {
          const date = o.paidAt ?? o.deliveredAt ?? o.createdAt;
          return date && abidjanDateKey.format(new Date(date)) === key;
        }).reduce((s, o) => s + gain(o), 0),
      };
    }),
  };
};

export const SEED_ORDERS: Order[] = [
  { id: "CMD-1042", client: "Maquis Le Poro", depotId: "d1", lines: [{ productId: "p1", qty: 4 }, { productId: "p3", qty: 5 }], mode: "modifiable", status: "en_livraison" },
  { id: "CMD-1043", client: "Restaurant Sénoufo", depotId: "d2", lines: [{ productId: "p4", qty: 3 }, { productId: "p5", qty: 2 }], mode: "bloquee", status: "en_livraison" },
  { id: "CMD-1044", client: "Maquis Le Poro", depotId: "d3", lines: [{ productId: "p2", qty: 2 }], mode: "bloquee", status: "en_attente" },
];

export const HISTORY = [
  { m: "Mai", ca: 2.1, ret: 0.012, vivis: 0.032, liv: 0.064 },
  { m: "Juin", ca: 2.6, ret: 0.015, vivis: 0.04, liv: 0.081 },
  { m: "Juil", ca: 3.0, ret: 0.018, vivis: 0.048, liv: 0.096 },
  { m: "Août", ca: 2.8, ret: 0.017, vivis: 0.045, liv: 0.09 },
  { m: "Sept", ca: 3.6, ret: 0.022, vivis: 0.058, liv: 0.117 },
  { m: "Oct", ca: 4.2, ret: 0.026, vivis: 0.069, liv: 0.138 },
];
