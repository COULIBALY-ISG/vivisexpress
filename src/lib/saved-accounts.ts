export type SavedConnectionType = "client_email" | "client_phone" | "code_vivis";
export type SavedAccountRole =
  | "Client"
  | "Livreur"
  | "Restaurant"
  | "Équipe restaurant"
  | "Admin"
  | "Distributeur"
  | "Fournisseur";

export type SavedAccount = {
  id: string;
  nom: string;
  typeConnexion: SavedConnectionType;
  identifiant: string;
  role: SavedAccountRole;
  authProvider?: "google";
};

export const SAVED_ACCOUNTS_KEY = "vivis_saved_accounts";

type SavedAccountInput = Omit<SavedAccount, "id" | "identifiant" | "role"> & {
  identifiant: string;
  role: SavedAccountRole | string;
};

const connectionTypes = new Set<SavedConnectionType>([
  "client_email",
  "client_phone",
  "code_vivis",
]);
const savedRoles = new Set<SavedAccountRole>([
  "Client",
  "Livreur",
  "Restaurant",
  "Équipe restaurant",
  "Admin",
  "Distributeur",
  "Fournisseur",
]);

function getStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function normalizeSavedIdentifier(type: SavedConnectionType, identifier: string) {
  const trimmed = identifier.trim();
  if (type === "client_email") return trimmed.toLocaleLowerCase("en-US");
  if (type === "client_phone") {
    const digits = trimmed.replace(/\D/g, "");
    return trimmed.startsWith("+") ? `+${digits}` : digits;
  }
  return trimmed.toUpperCase();
}

export function savedRoleLabel(role: string): SavedAccountRole | null {
  switch (role.toLowerCase()) {
    case "client":
    case "particulier":
      return "Client";
    case "livreur":
      return "Livreur";
    case "restaurant":
    case "restaurateur":
      return "Restaurant";
    case "restaurateur_equipe":
      return "Équipe restaurant";
    case "admin":
    case "administrateur":
      return "Admin";
    case "distributeur":
      return "Distributeur";
    case "fournisseur":
      return "Fournisseur";
    default:
      return null;
  }
}

export function createSavedAccount(input: SavedAccountInput): SavedAccount | null {
  if (input.typeConnexion === "code_vivis") return null;
  const identifiant = normalizeSavedIdentifier(input.typeConnexion, input.identifiant);
  const role = savedRoleLabel(input.role);
  const nom = input.nom.trim();
  if (
    !connectionTypes.has(input.typeConnexion)
    || !role
    || !nom
    || !identifiant
    || identifiant.length > 200
  ) return null;

  return {
    id: `${input.typeConnexion}:${identifiant}`,
    nom: nom.slice(0, 100),
    typeConnexion: input.typeConnexion,
    identifiant,
    role,
    ...(input.authProvider === "google" ? { authProvider: "google" as const } : {}),
  };
}

function isSavedAccount(value: unknown): value is SavedAccount {
  if (!value || typeof value !== "object") return false;
  const account = value as Partial<SavedAccount>;
  return typeof account.id === "string"
    && typeof account.nom === "string"
    && connectionTypes.has(account.typeConnexion as SavedConnectionType)
    && typeof account.identifiant === "string"
    && savedRoles.has(account.role as SavedAccountRole)
    && (account.authProvider === undefined || account.authProvider === "google");
}

export function readSavedAccounts(): SavedAccount[] {
  const storage = getStorage();
  if (!storage) return [];
  let raw: string | null;
  try {
    raw = storage.getItem(SAVED_ACCOUNTS_KEY);
  } catch {
    return [];
  }
  if (!raw) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    try { storage.removeItem(SAVED_ACCOUNTS_KEY); } catch { /* storage may be blocked */ }
    return [];
  }
  if (!Array.isArray(parsed)) {
    try { storage.removeItem(SAVED_ACCOUNTS_KEY); } catch { /* storage may be blocked */ }
    return [];
  }
  const accounts = parsed.filter((account): account is SavedAccount =>
    isSavedAccount(account) && account.typeConnexion !== "code_vivis",
  );
  if (accounts.length !== parsed.length) {
    try { storage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(accounts)); } catch { /* Keep readable accounts even if cleanup cannot be saved. */ }
  }
  return accounts;
}

export function rememberSavedAccount(input: SavedAccountInput): SavedAccount[] {
  const next = createSavedAccount(input);
  const current = readSavedAccounts();
  if (!next) return current;
  const accounts = [next, ...current.filter((account) => account.id !== next.id)];
  try { getStorage()?.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(accounts)); } catch { /* storage may be full or blocked */ }
  return accounts;
}

export function forgetSavedAccount(id: string): SavedAccount[] {
  const accounts = readSavedAccounts().filter((account) => account.id !== id);
  try { getStorage()?.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(accounts)); } catch { /* storage may be blocked */ }
  return accounts;
}
