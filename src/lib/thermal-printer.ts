export type PrinterConnectionType = "bluetooth" | "usb" | "system";
export type ThermalPaperWidth = "58mm" | "80mm";

export type SharedPrinterPreferences = {
  paperWidth: ThermalPaperWidth;
  autoPrint: boolean;
  updatedAt?: string | null;
  inherited?: boolean;
};

export type LocalPrinterPreferences = {
  connectionType: PrinterConnectionType;
  deviceName: string | null;
  deviceId: string | null;
  vendorId?: number | null;
  productId?: number | null;
};

export type ReceiptItem = {
  name: string;
  quantity: number;
  unitPrice?: number | null;
  optionsPrice?: number | null;
};

export type RestaurantReceipt = {
  reference: string;
  restaurantName: string;
  restaurantPhone?: string | null;
  restaurantAddress?: string | null;
  clientName: string;
  clientPhone?: string | null;
  deliveryAddressLabel?: string | null;
  neighborhood?: string | null;
  deliveryLandmark?: string | null;
  deliveryLatitude?: number | null;
  deliveryLongitude?: number | null;
  deliveryAddress?: string | null;
  createdAt: string;
  items: ReceiptItem[];
  goods: number;
  deliveryFee: number;
  paymentLabel: string;
  paymentStatus: string;
};

export type RestaurantOrderDetailsForReceipt = {
  reference: string;
  restaurant?: { name: string | null; phone: string | null; address: string | null } | null;
  clientName: string;
  deliveryContact: string | null;
  addressLabel: string | null;
  neighborhood: string | null;
  landmark: string | null;
  latitude: number | null;
  longitude: number | null;
  address: string | null;
  createdAt: string;
  items: { name: string; quantity: number; unitPrice?: number; optionsPrice?: number }[];
  goods: number | null;
  fee: number | null;
  paymentMode: string;
  paymentMethod: string | null;
  paymentStatus: string;
};

export function createRestaurantReceipt(details: RestaurantOrderDetailsForReceipt): RestaurantReceipt {
  const methodLabels: Record<string, string> = { wave: "Wave", orange_money: "Orange Money", mtn_momo: "MTN MoMo", moov_money: "Moov Money", especes: "Espèces" };
  const method = details.paymentMethod ? methodLabels[details.paymentMethod] : null;
  return {
    reference: details.reference,
    restaurantName: details.restaurant?.name || "Restaurant partenaire",
    ...(details.restaurant?.phone ? { restaurantPhone: details.restaurant.phone } : {}),
    restaurantAddress: details.restaurant?.address || "Korhogo",
    clientName: details.clientName,
    clientPhone: details.deliveryContact,
    deliveryAddressLabel: details.addressLabel,
    neighborhood: details.neighborhood,
    deliveryLandmark: details.landmark,
    deliveryLatitude: details.latitude,
    deliveryLongitude: details.longitude,
    deliveryAddress: details.address,
    createdAt: details.createdAt,
    items: details.items.map((item) => ({
      name: item.name,
      quantity: item.quantity,
      ...(item.unitPrice === undefined ? {} : { unitPrice: item.unitPrice }),
      ...(item.optionsPrice === undefined ? {} : { optionsPrice: item.optionsPrice }),
    })),
    goods: details.goods ?? 0,
    deliveryFee: details.fee ?? 0,
    paymentLabel: method
      ? `${details.paymentMode === "prepayes" ? "Direct au restaurant" : "À la livraison"} · ${method}`
      : details.paymentMode.replaceAll("_", " "),
    paymentStatus: details.paymentStatus === "payes" ? "PAYÉ" : "À ENCAISSER",
  };
}

const LOCAL_KEY_PREFIX = "vivis_thermal_printer_v1:";
const DEFAULT_LOCAL: LocalPrinterPreferences = {
  connectionType: "system",
  deviceName: null,
  deviceId: null,
  vendorId: null,
  productId: null,
};

type BleCharacteristic = {
  writeValueWithoutResponse?: (value: BufferSource) => Promise<void>;
  writeValue: (value: BufferSource) => Promise<void>;
};
type BleDevice = {
  id: string;
  name?: string | null;
  gatt?: {
    connected: boolean;
    connect: () => Promise<{
      getPrimaryService: (service: string) => Promise<{
        getCharacteristic: (characteristic: string) => Promise<BleCharacteristic>;
      }>;
    }>;
  };
  addEventListener: (name: string, callback: () => void, options?: { once?: boolean }) => void;
};
type BluetoothNavigator = Navigator & {
  bluetooth?: {
    requestDevice: (options: unknown) => Promise<BleDevice>;
  };
};
type UsbEndpoint = { endpointNumber: number; direction: "in" | "out"; type: string };
type UsbInterface = { interfaceNumber: number; alternate: { interfaceClass: number; endpoints: UsbEndpoint[] } };
type UsbDevice = {
  productName?: string;
  vendorId: number;
  productId: number;
  opened: boolean;
  configuration: { interfaces: UsbInterface[] } | null;
  open: () => Promise<void>;
  selectConfiguration: (configuration: number) => Promise<void>;
  claimInterface: (interfaceNumber: number) => Promise<void>;
  transferOut: (endpointNumber: number, data: BufferSource) => Promise<{ status: string }>;
  close: () => Promise<void>;
};
type UsbNavigator = Navigator & {
  usb?: { requestDevice: (options: unknown) => Promise<UsbDevice> };
};

const BLE_SERVICE_UUID = "000018f0-0000-1000-8000-00805f9b34fb";
const BLE_WRITE_CHARACTERISTIC_UUID = "00002af1-0000-1000-8000-00805f9b34fb";
let activeBle: { device: BleDevice; characteristic: BleCharacteristic } | null = null;
let activeUsb: { device: UsbDevice; endpoint: number } | null = null;

export function localPrinterKey(accountCode: string) {
  return `${LOCAL_KEY_PREFIX}${accountCode.trim().toUpperCase()}`;
}

export function readLocalPrinterPreferences(accountCode: string): LocalPrinterPreferences {
  if (typeof window === "undefined") return DEFAULT_LOCAL;
  try {
    const raw = window.localStorage.getItem(localPrinterKey(accountCode));
    if (!raw) return DEFAULT_LOCAL;
    const value = JSON.parse(raw) as Partial<LocalPrinterPreferences>;
    return {
      connectionType: value.connectionType === "bluetooth" || value.connectionType === "usb" ? value.connectionType : "system",
      deviceName: typeof value.deviceName === "string" ? value.deviceName : null,
      deviceId: typeof value.deviceId === "string" ? value.deviceId : null,
      vendorId: typeof value.vendorId === "number" ? value.vendorId : null,
      productId: typeof value.productId === "number" ? value.productId : null,
    };
  } catch {
    return DEFAULT_LOCAL;
  }
}

export function saveLocalPrinterPreferences(accountCode: string, value: LocalPrinterPreferences) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(localPrinterKey(accountCode), JSON.stringify(value));
}

export function isDirectPrinterSupported(type: PrinterConnectionType) {
  if (typeof navigator === "undefined") return false;
  if (type === "bluetooth") return Boolean((navigator as BluetoothNavigator).bluetooth && window.isSecureContext);
  if (type === "usb") return Boolean((navigator as UsbNavigator).usb && window.isSecureContext);
  return true;
}

export function isDirectPrinterConnected(type: PrinterConnectionType) {
  return type === "bluetooth" ? Boolean(activeBle?.device.gatt?.connected) : type === "usb" ? Boolean(activeUsb?.device.opened) : false;
}

export async function connectBluetoothPrinter() {
  const bluetooth = (navigator as BluetoothNavigator).bluetooth;
  if (!bluetooth || !window.isSecureContext) {
    throw new Error("Bluetooth direct indisponible dans ce navigateur. Utilisez l’impression système ou Chrome/Edge compatible.");
  }
  const device = await bluetooth.requestDevice({
    filters: [{ services: [BLE_SERVICE_UUID] }],
    optionalServices: [BLE_SERVICE_UUID],
  });
  if (!device.gatt) throw new Error("Cette imprimante n’expose pas de service Bluetooth BLE compatible.");
  const server = await device.gatt.connect();
  const service = await server.getPrimaryService(BLE_SERVICE_UUID);
  const characteristic = await service.getCharacteristic(BLE_WRITE_CHARACTERISTIC_UUID);
  activeBle = { device, characteristic };
  device.addEventListener("gattserverdisconnected", () => {
    if (activeBle?.device.id === device.id) activeBle = null;
  });
  return { deviceId: device.id, deviceName: device.name || "Imprimante BLE" };
}

export async function connectUsbPrinter() {
  const usb = (navigator as UsbNavigator).usb;
  if (!usb || !window.isSecureContext) {
    throw new Error("USB direct indisponible dans ce navigateur. Utilisez l’impression système ou un navigateur Chromium compatible.");
  }
  const device = await usb.requestDevice({ filters: [{ classCode: 7 }] });
  if (!device.opened) await device.open();
  if (!device.configuration) await device.selectConfiguration(1);
  const printerInterface = device.configuration?.interfaces.find((item) => item.alternate.interfaceClass === 7);
  const interfaceToClaim = printerInterface ?? device.configuration?.interfaces.find((item) => item.alternate.endpoints.some((endpoint) => endpoint.direction === "out" && endpoint.type === "bulk"));
  const endpoint = interfaceToClaim?.alternate.endpoints.find((item) => item.direction === "out" && item.type === "bulk");
  if (!interfaceToClaim || !endpoint) {
    await device.close().catch(() => undefined);
    throw new Error("Interface USB d’impression ESC/POS introuvable sur cet appareil.");
  }
  await device.claimInterface(interfaceToClaim.interfaceNumber);
  activeUsb = { device, endpoint: endpoint.endpointNumber };
  return { deviceName: device.productName || "Imprimante USB", vendorId: device.vendorId, productId: device.productId };
}

function transliterate(text: string) {
  return text
    .replace(/[œŒ]/g, (value) => value === "œ" ? "oe" : "OE")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E]/g, "?");
}

function formatMoney(amount: number) {
  return `${new Intl.NumberFormat("fr-FR").format(Math.max(0, Math.round(amount)))} F`;
}

function columns(width: ThermalPaperWidth) {
  return width === "80mm" ? 48 : 32;
}

function splitLongLine(value: string, max: number) {
  const normalized = transliterate(value);
  if (!normalized) return [""];
  const lines: string[] = [];
  for (let offset = 0; offset < normalized.length; offset += max) lines.push(normalized.slice(offset, offset + max));
  return lines;
}

function receiptText(receipt: RestaurantReceipt, width: ThermalPaperWidth) {
  const max = columns(width);
  const separator = "-".repeat(max);
  const centered = (value: string) => {
    const text = transliterate(value).slice(0, max);
    const left = Math.max(0, Math.floor((max - text.length) / 2));
    return `${" ".repeat(left)}${text}`;
  };
  const pair = (leftValue: string, rightValue: string) => {
    const right = transliterate(rightValue).slice(-Math.floor(max * 0.42));
    const left = transliterate(leftValue).slice(0, Math.max(0, max - right.length - 1));
    return `${left}${" ".repeat(Math.max(1, max - left.length - right.length))}${right}`;
  };
  const rows = [
    centered("VIVIS EXPRESS"),
    centered("TICKET DE COMMANDE"),
    centered(receipt.restaurantName || "Restaurant partenaire"),
    ...splitLongLine([receipt.restaurantAddress, "Korhogo"].filter(Boolean).join(" · "), max),
    ...(receipt.restaurantPhone ? splitLongLine(`Tel: ${receipt.restaurantPhone}`, max) : []),
    separator,
    ...splitLongLine(`Commande: ${receipt.reference}`, max),
    ...splitLongLine(`Date: ${new Intl.DateTimeFormat("fr-FR", { timeZone: "Africa/Abidjan", dateStyle: "short", timeStyle: "short" }).format(new Date(receipt.createdAt))}`, max),
    ...splitLongLine(`Client: ${receipt.clientName || "Client"}`, max),
    ...(receipt.deliveryAddressLabel ? splitLongLine(`Libelle: ${receipt.deliveryAddressLabel}`, max) : []),
    ...(receipt.neighborhood ? splitLongLine(`Quartier: ${receipt.neighborhood}`, max) : []),
    ...(receipt.deliveryLandmark ? splitLongLine(`Repere: ${receipt.deliveryLandmark}`, max) : !receipt.deliveryAddressLabel && receipt.deliveryAddress ? splitLongLine(`Adresse: ${receipt.deliveryAddress}`, max) : []),
    ...(receipt.deliveryLatitude != null && receipt.deliveryLongitude != null ? splitLongLine(`GPS: ${receipt.deliveryLatitude.toFixed(5)}, ${receipt.deliveryLongitude.toFixed(5)}`, max) : []),
    separator,
    "ARTICLES",
    ...receipt.items.flatMap((item) => {
      const lineTotal = item.unitPrice == null
        ? null
        : item.quantity * (item.unitPrice + (item.optionsPrice ?? 0));
      const name = `${item.quantity}x ${item.name}`;
      return lineTotal === null
        ? splitLongLine(name, max)
        : [pair(name, formatMoney(lineTotal)), ...splitLongLine(name, max).slice(1)];
    }),
    pair("Livraison", formatMoney(receipt.deliveryFee)),
    separator,
    pair("TOTAL COMMANDE", formatMoney(receipt.goods + receipt.deliveryFee)),
    separator,
    ...splitLongLine(`Paiement: ${receipt.paymentLabel}`, max),
    ...splitLongLine(`Statut: ${receipt.paymentStatus}`, max),
    "",
    centered("Merci de votre confiance !"),
    centered("VIVIS EXPRESS · IMPACT SAFI GROUP"),
    "",
    "",
    "",
  ];
  return rows.join("\n");
}

function escPosBytes(text: string) {
  const encoder = new TextEncoder();
  const parts: number[] = [0x1b, 0x40, 0x1b, 0x61, 0x01, 0x1b, 0x45, 0x01];
  const header = encoder.encode("VIVIS EXPRESS\n");
  parts.push(...header, 0x1b, 0x45, 0x00, 0x1b, 0x61, 0x00);
  parts.push(...encoder.encode(text.replace(/^VIVIS EXPRESS\n/, "")));
  parts.push(0x1b, 0x64, 0x03);
  return Uint8Array.from(parts);
}

export function buildEscPosReceipt(receipt: RestaurantReceipt, width: ThermalPaperWidth) {
  return escPosBytes(receiptText(receipt, width));
}

async function writeChunks(write: (chunk: ArrayBuffer) => Promise<void>, bytes: Uint8Array) {
  for (let offset = 0; offset < bytes.length; offset += 20) {
    const chunk = bytes.subarray(offset, offset + 20);
    const buffer = new ArrayBuffer(chunk.byteLength);
    new Uint8Array(buffer).set(chunk);
    await write(buffer);
    if (offset + 20 < bytes.length) await new Promise((resolve) => window.setTimeout(resolve, 35));
  }
}

export async function printToConnectedPrinter(receipt: RestaurantReceipt, width: ThermalPaperWidth, type: PrinterConnectionType) {
  const bytes = buildEscPosReceipt(receipt, width);
  if (type === "bluetooth" && activeBle?.device.gatt?.connected) {
    const characteristic = activeBle.characteristic;
    await writeChunks(async (chunk) => {
      if (characteristic.writeValueWithoutResponse) await characteristic.writeValueWithoutResponse(chunk);
      else await characteristic.writeValue(chunk);
    }, bytes);
    return activeBle.device.name || "Imprimante BLE";
  }
  if (type === "usb" && activeUsb?.device.opened) {
    await writeChunks(async (chunk) => {
      const response = await activeUsb!.device.transferOut(activeUsb!.endpoint, chunk);
      if (response.status !== "ok") throw new Error("L’imprimante USB n’a pas accepté le ticket.");
    }, bytes);
    return activeUsb.device.productName || "Imprimante USB";
  }
  throw new Error("Aucune imprimante directe n’est connectée.");
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[character] ?? character);
}

export function printViaSystem(printWindow: Window, receipt: RestaurantReceipt, width: ThermalPaperWidth) {
  const rows = receipt.items.map((item) => {
    const total = item.unitPrice == null ? null : item.quantity * (item.unitPrice + (item.optionsPrice ?? 0));
    return `<div class="line"><span>${escapeHtml(`${item.quantity} × ${item.name}`)}</span><strong>${total == null ? "—" : escapeHtml(formatMoney(total))}</strong></div>`;
  }).join("");
  const date = new Intl.DateTimeFormat("fr-FR", { timeZone: "Africa/Abidjan", dateStyle: "short", timeStyle: "short" }).format(new Date(receipt.createdAt));
  const paper = width === "80mm" ? "80mm" : "58mm";
  printWindow.document.open();
  printWindow.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ticket ${escapeHtml(receipt.reference)}</title><style>
    @page{size:${paper} auto;margin:0}*{box-sizing:border-box}html,body{margin:0;padding:0;width:${paper};background:#fff;color:#111;font-family:"Courier New",monospace;font-size:11px}main{width:${paper};padding:4mm 3mm;overflow-wrap:anywhere}.center{text-align:center}.bold{font-weight:700}.rule{border:0;border-top:1px dashed #333;margin:8px 0}.line{display:flex;align-items:flex-start;justify-content:space-between;gap:5px;margin:4px 0}.line span{flex:1;min-width:0}.line strong{white-space:nowrap}.total{font-size:14px;font-weight:700}.small{font-size:10px;margin:3px 0}.brand{font-size:14px;font-weight:700}@media print{html,body{width:${paper};margin:0}main{padding:3mm}}
  </style></head><body><main><header class="center"><div class="brand">VIVIS EXPRESS</div><div class="bold">TICKET DE COMMANDE</div><div class="bold">${escapeHtml(receipt.restaurantName || "Restaurant partenaire")}</div><div>${escapeHtml([receipt.restaurantAddress, "Korhogo"].filter(Boolean).join(" · "))}</div>${receipt.restaurantPhone ? `<div>${escapeHtml(receipt.restaurantPhone)}</div>` : ""}</header><hr class="rule"><div class="small"><b>Commande :</b> ${escapeHtml(receipt.reference)}</div><div class="small"><b>Date :</b> ${escapeHtml(date)}</div><div class="small"><b>Client :</b> ${escapeHtml(receipt.clientName || "Client")}</div>${receipt.clientPhone ? `<div class="small"><b>Téléphone :</b> ${escapeHtml(receipt.clientPhone)}</div>` : ""}${receipt.deliveryAddressLabel ? `<div class="small"><b>Adresse :</b> ${escapeHtml(receipt.deliveryAddressLabel)}</div>` : ""}${receipt.neighborhood ? `<div class="small"><b>Quartier :</b> ${escapeHtml(receipt.neighborhood)}</div>` : ""}${receipt.deliveryLandmark ? `<div class="small"><b>Repère :</b> ${escapeHtml(receipt.deliveryLandmark)}</div>` : !receipt.deliveryAddressLabel && receipt.deliveryAddress ? `<div class="small"><b>Adresse :</b> ${escapeHtml(receipt.deliveryAddress)}</div>` : ""}${receipt.deliveryLatitude != null && receipt.deliveryLongitude != null ? `<div class="small"><b>GPS :</b> ${receipt.deliveryLatitude.toFixed(5)}, ${receipt.deliveryLongitude.toFixed(5)}</div>` : ""}<hr class="rule"><div class="bold small">ARTICLES</div>${rows}<div class="line"><span>Livraison</span><strong>${escapeHtml(formatMoney(receipt.deliveryFee))}</strong></div><hr class="rule"><div class="line total"><span>TOTAL COMMANDE</span><strong>${escapeHtml(formatMoney(receipt.goods + receipt.deliveryFee))}</strong></div><hr class="rule"><div class="small"><b>Paiement :</b> ${escapeHtml(receipt.paymentLabel)}</div><div class="small"><b>Statut :</b> ${escapeHtml(receipt.paymentStatus)}</div><footer class="center small" style="margin-top:12px">Merci de votre confiance !<br>VIVIS EXPRESS · IMPACT SAFI GROUP</footer></main><script>window.addEventListener('load',()=>{setTimeout(()=>window.print(),250)})</script></body></html>`);
  printWindow.document.close();
}
