import { toast } from "sonner";
import { createFileRoute } from "@tanstack/react-router";
import { APP_URL } from "@/lib/app-url";
import { Fragment, lazy, Suspense, useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { useServerFn } from "@tanstack/react-start";
import {
  acceptOrder,
  assignOrderToDriver,
  listActiveOrders,
  createCourse,
  getClientSpending,
  getAdminCommandDashboard,
  getAdminIndicatorDetails,
  createOrder,
  createParcel,
  confirmParcelDeliveryStep,
  createPurchaseOrder,
  issueInvoice,
  listOrders,
  getCustomerDeliveryDriver,
  listOrderNotifications,
  listHistoryActions,
  markPaid,
  getWallets,
  getDriverRatingSummary,
  getMetricsResetAt,
  resetAdminCounters,
  getDeliverySettings,
  getDriverAvailability,
  saveDeliverySettings,
  setDriverAvailability,
  setHistoryAction,
  rateOrder,
  rateRestaurantOrder,
  refuseOrder,
  REFUSAL_REASONS,
  type AdminIndicatorDetails,
  type OrderNotificationEvent,
} from "@/lib/orders.functions";
import {
  getCustomerDeliveryLocation,
  saveCustomerDeliveryLocation,
  setOrderGpsTracking,
} from "@/lib/location.functions";
import {
  createCode,
  deleteCode,
  beginAdminAuthenticationAttempt,
  completeAdminPasswordAttempt,
  failAdminAuthenticationAttempt,
  ensureCustomerAccount,
  completeAdminMfaLogin,
  getCurrentSession,
  listCodes,
  loginWithCode,
  logoutCurrentSession,
  switchCeoRoleView,
  regenerateAllAccessCodes,
  regenerateAccessCode,
  revealAccessCode,
  setCodeActive,
} from "@/lib/access.functions";
import {
  getDriverProfile,
  listDriverCodes,
  saveDriverAvatar,
  saveDriverProfile,
  uploadDriverDocument,
  type DriverProfile,
} from "@/lib/driver-profiles.functions";
import { Button } from "@/components/ui/button";
import { RoleSwitcher, type SwitchableRole } from "@/components/role-switcher";
import { DriverGpsTracker } from "@/components/driver-gps-tracker";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { ThemeToggle } from "@/components/app-theme";
import { AppVersionFooter } from "@/components/app-version";
import { PublicHomeDecorations } from "@/components/public-home-decorations";
import { PublicHomeHero } from "@/components/public-home-hero";
import { PublicHeroAdmin } from "@/components/public-hero-admin";
import { PublicServices } from "@/components/public-services";
import { StartupSplash } from "@/components/startup-splash";
import { VivisSplashScreen } from "@/components/VivisSplashScreen";
import { AccordionGroup, AccordionSection, ManagementMenuGrid, type ManagementMenuTone } from "@/components/accordion-section";
import { ClientAccountAuth } from "@/components/client-account-auth";
import { focusFirstInvalidField, FormFieldFeedback, FormValidationSummary, type FormValidationIssue } from "@/components/form-feedback";
import { SavedAccountsPanel } from "@/components/saved-accounts-panel";
import { ClientProfilePage } from "@/components/client-profile";
import { ClientAddresses } from "@/components/client-addresses";
import { listClientAddresses, saveClientAddress, type ClientAddress } from "@/lib/client-addresses.functions";
import { FneIssuerSettings, LegalAccountControls, LegalConsentGate } from "@/components/legal-account-controls";
import { CustomerSignupWizard } from "@/components/customer-signup-wizard";
import { getCustomerProfile } from "@/lib/customer-profile.functions";
import { Inventory } from "@/components/inventory";
import { MenuImportDialog } from "@/components/menu-import-dialog";
import { Wallets } from "@/components/wallets";
import { AddressBook } from "@/components/address-book";
import { DeliveryPricingAdmin } from "@/components/delivery-pricing-admin";
import { DriverPayments } from "@/components/driver-payments";
import { RestaurantHistory } from "@/components/restaurant-history";
import { RestaurantApiIntegration } from "@/components/restaurant-api-integration";
import { OrderInvoiceActions } from "@/components/order-invoice-actions";
import { DriverPickupDiscipline, PickupSupervisionPanel, PickupWaitTimer } from "@/components/pickup-supervision";
import { ThermalPrinterSettings, ThermalTicketButton } from "@/components/thermal-printer";
import { OrderGpsMap } from "@/components/order-gps-map";
import { KorhogoMap, type MapCoordinate } from "@/components/korhogo-map";
import { getThermalPrinterSettings } from "@/lib/thermal-printer.functions";
import { createRestaurantReceipt, isDirectPrinterConnected, printToConnectedPrinter, readLocalPrinterPreferences } from "@/lib/thermal-printer";
import {
  getWhatsAppSupportSettings,
  listActiveDeliveryNeighborhoods,
  quoteDeliveryZoneRate,
  saveWhatsAppSupportSettings,
  type WhatsAppSupportSettings,
} from "@/lib/admin-operations.functions";
import { isNightDelivery, normalizeNeighborhood, type DeliveryRateQuote } from "@/lib/delivery-pricing";
import type { WalletSummary } from "@/lib/wallets";
import { composeDeliveryAddress, splitDeliveryAddress } from "@/lib/delivery-address";
import { nearestAddressLabel, reverseGeocodeKorhogo } from "@/lib/korhogo-geocoding";
import { clearRestaurantCart, readRestaurantCart, writeRestaurantCart } from "@/lib/restaurant-cart";
import { forgetSavedAccount, normalizeSavedIdentifier, readSavedAccounts, rememberSavedAccount, type SavedAccount, type SavedConnectionType } from "@/lib/saved-accounts";
import { ResponsiveStorageImage } from "@/components/responsive-storage-image";
import { getInventory, listSupplierStockNotifications, type SupplierStockEvent } from "@/lib/inventory.functions";
import { History, KeyRound, Copy, Send, Navigation, ClipboardList, Plus, Trash2, FileText, UserRound, MoreHorizontal, Archive, EyeOff } from "lucide-react";
import { enablePush, listenForForegroundPush } from "@/lib/push-client";
import {
  createRestaurant,
  createRestaurantOrder,
  confirmRestaurantDeliveryStep,
  confirmRestaurantPayment,
  getRestaurantOrderDetails,
  getRestaurantSales,
  getRestaurantDashboardSummary,
  getRestaurantSettlements,
  getRestaurantMenu,
  getRestaurantShowcase,
  getRestaurantProfile,
  listAdminRestaurants,
  setRestaurantPartner,
  setRestaurantBusinessCategory,
  listRestaurantMenu,
  listRestaurantOrders,
  listRestaurantPlacedOrders,
  restaurantAction,
  saveRestaurantProfile,
  saveRestaurantOption,
  saveRestaurantDish,
  setRestaurantDishArchived,
  setRestaurantDishAvailable,
  setRestaurantOptionAvailable,
  updateRestaurantOption,
  deleteRestaurantOption,
  setRestaurantOpen,
  toggleRestaurantDishLike,
  updateRestaurantAdmin,
} from "@/lib/restaurant.functions";
import { registerPushToken } from "@/lib/push.functions";
import { getNotificationReadState, listAdminSignupNotifications, markNotificationsRead, type AdminSignupEvent } from "@/lib/notifications.functions";
import { getOnlineUserCount, getOnlineUsers, heartbeatUserPresence, type OnlinePresenceUser } from "@/lib/presence.functions";
import { supabase } from "@/integrations/supabase/client";
import { SecretVisibilityButton } from "@/components/secret-visibility-button";
import vivisLogo from "@/assets/vivis-logo.png";
import { restaurantCategoryLabel } from "@/lib/restaurant-categories";
import { BUSINESS_CATEGORIES, BUSINESS_SPECIALTY_CUSTOM_VALUE, businessCategoryLabel, businessSpecialtyLabel, businessSpecialtyPlaceholder, isBusinessSpecialtyForCategory, isValidBusinessSpecialtyInput, resolveBusinessSpecialtyValue, type BusinessCategoryId } from "@/lib/business-categories";
import { Bell, BarChart3, Bike, Boxes, CakeSlice, CalendarDays, Check, CheckCircle2, ChevronDown, ChevronRight, Clock3, CookingPot, CupSoda, Drumstick, Heart, ImagePlus, LifeBuoy, LogOut, MapPin, MessageCircle, Package, Phone, Pizza, Plug, Receipt, Salad, Sandwich, Search, Settings, ShoppingBag, ShoppingCart, Truck, UtensilsCrossed, UsersRound, Wallet, Lock, Pencil, Upload, X, CircleDollarSign, Star, type LucideIcon } from "lucide-react";
import {
  DEFAULT_TIERS, DEPOTS, PAYMENT_METHOD_LABELS, PRODUCTS, deliveryFee, driverStats, fcfa,
  orderTotal, paymentDescription, splitFee, splitOrderFee,
  type CustomerDeliveryLocation, type Depot, type Order, type OrderInvoice, type PaymentMethod, type PaymentTiming, type Product, type Role, type Tier,
} from "@/lib/vivis";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "VIVIS — Livraison B2B2C à Korhogo" },
      { name: "description", content: "Commandes, livraisons, stocks et paiement Wave pour distributeurs, fournisseurs, livreurs et maquis de Korhogo." },
      { property: "og:title", content: "VIVIS — Livraison B2B2C à Korhogo" },
      { property: "og:description", content: "Commandes, livraisons, stocks et paiement Wave en une seule app." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: App,
});

function WhatsAppSupportLink({ phoneNumber, message, children, className, managementTone }: { phoneNumber: string; message: string; children: React.ReactNode; className: string; managementTone?: ManagementMenuTone }) {
  const number = phoneNumber.replace(/\D/g, "");
  if (!number) return null;
  return (
    <a
      href={`https://wa.me/${number}?text=${encodeURIComponent(message)}`}
      target="_blank"
      rel="noopener noreferrer"
      data-tone={managementTone}
      className={className}
    >
      <span aria-hidden="true" className={managementTone ? "management-menu-icon-wrap" : "inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-[#25D366] text-white"}>
        <Phone className={managementTone ? "management-menu-icon" : "size-3"} />
      </span>
      {children}
    </a>
  );
}

type Store = ReturnType<typeof useStore>;
type AppUser = {
  role: Role;
  name: string;
  code: string;
  allowedRoles?: string[];
  activeView?: "ceo" | "driver" | "admin" | "restaurant" | null;
  adminMfaVerified?: boolean;
  linkedDriverCode?: string | null;
  linkedRestaurantCode?: string | null;
  linkedRestaurantId?: string | null;
  accountAuthenticated?: true;
  loginType?: SavedConnectionType;
  loginIdentifier?: string;
  authProvider?: "google";
};
type LoginStartMode = "account-login" | "code" | "admin";

function connectionFromAuthUser(user: { email?: string | null; phone?: string | null; app_metadata?: Record<string, unknown> }): Pick<AppUser, "loginType" | "loginIdentifier" | "authProvider"> {
  const providerValue = user.app_metadata?.["provider"];
  const provider = typeof providerValue === "string" ? providerValue : "";
  const usePhone = provider === "phone" || (!provider && Boolean(user.phone) && !user.email);
  if (usePhone) {
    return {
      loginType: "client_phone" as const,
      loginIdentifier: user.phone ?? "",
    };
  }
  return {
    loginType: "client_email" as const,
    loginIdentifier: user.email ?? "",
    ...(provider === "google" ? { authProvider: "google" as const } : {}),
  };
}

function requestErrorMessage(reason: unknown, fallback: string) {
  if (!(reason instanceof Error)) return fallback;
  const message = reason.message.trim();
  if (!message || /^(?:<!doctype\s+html|<html\b)/i.test(message) || message === "HTTPError") {
    return fallback;
  }
  return message;
}

function adminLoginErrorMessage(reason: unknown) {
  const message = reason instanceof Error ? reason.message : "";
  if (/invalid login credentials/i.test(message)) {
    return "Adresse e-mail ou mot de passe incorrect. Vérifiez que ce compte administrateur existe et que son e-mail est confirmé dans le projet Supabase connecté.";
  }
  if (/invalid_format|invalid email address|format[\"']?\s*:\s*[\"']email/i.test(message)) {
    return "L’adresse e-mail saisie n’est pas valide. Vérifiez qu’elle est complète (ex. nom@domaine.com), puis réessayez.";
  }
  return requestErrorMessage(reason, "Connexion administrateur impossible.");
}

function createClientRequestKey() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16);
    return (character === "x" ? random : (random & 0x3) | 0x8).toString(16);
  });
}

function useStore() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoaded, setOrdersLoaded] = useState(false);
  const [orderSyncError, setOrderSyncError] = useState("");
  const [depots, setDepots] = useState<Depot[]>(DEPOTS);
  const [products, setProducts] = useState<Product[]>(PRODUCTS);
  const [inventoryLoading, setInventoryLoading] = useState(true);
  const [inventoryError, setInventoryError] = useState("");
  const [tiers, setTiers] = useState<Tier[]>(DEFAULT_TIERS);
  const [driverShare, setDriverShare] = useState(0.7);
  const [ledger, setLedger] = useState({ distributor: 0, vivis: 0, driver: 0, ca: 0 });
  const [alerts, setAlerts] = useState<string[]>([]);

  const confirmWave = (o: Order) => {
    const goods = o.description ? o.goods ?? 0 : orderTotal(o.lines, products);
    const fee = o.description ? o.fee ?? 0 : deliveryFee(goods, tiers);
    const currentSplit = splitOrderFee(fee, driverShare, o.kind);
    const s = o.driverEarning != null
      ? {
          driver: o.driverEarning,
          vivis: o.vivisDeliveryEarning ?? 0,
          distributor: o.distributorEarning ?? 0,
        }
      : currentSplit;
    const newAlerts: string[] = [];
    setDepots((ds) => ds.map((d) => {
      if (d.id !== o.depotId) return d;
      const stock = { ...d.stock };
      o.lines.forEach((l) => {
        stock[l.productId] = Math.max(0, (stock[l.productId] ?? 0) - l.qty);
        if ((stock[l.productId] ?? 0) <= d.threshold) newAlerts.push(`${d.name} : ${products.find((p) => p.id === l.productId)?.name} à ${stock[l.productId]} unités`);
      });
      return { ...d, stock };
    }));
    setAlerts((a) => [...newAlerts, ...a]);
    setLedger((l) => ({
      distributor: l.distributor + s.distributor,
      vivis: l.vivis + s.vivis + (o.restaurantCommission ?? 0),
      driver: l.driver + s.driver,
      ca: l.ca + goods,
    }));
    setOrders((os) => os.map((x) => (x.id === o.id ? { ...o, status: "payee", fee } : x)));
  };

  return { products, setProducts, inventoryLoading, setInventoryLoading, inventoryError, setInventoryError, orders, setOrders, ordersLoaded, setOrdersLoaded, orderSyncError, setOrderSyncError, depots, setDepots, tiers, setTiers, driverShare, setDriverShare, ledger, setLedger, alerts, setAlerts, confirmWave };
}

function App() {
  const store = useStore();
  const [user, setUser] = useState<AppUser | null>(null);
  const [checking, setChecking] = useState(true);
  const [passwordRecoveryOpen, setPasswordRecoveryOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [signupOpen, setSignupOpen] = useState(false);
  const [signupResume, setSignupResume] = useState(false);
  const [loginStartMode, setLoginStartMode] = useState<LoginStartMode>("account-login");
  const [startupError, setStartupError] = useState("");
  const currentSession = useServerFn(getCurrentSession);
  const endSession = useServerFn(logoutCurrentSession);
  const resolveAccount = useServerFn(ensureCustomerAccount);

  useEffect(() => {
    if (!user) return;
    if (user.activeView) sessionStorage.setItem("vivis-active-view", user.activeView);
    const message = sessionStorage.getItem("vivis-role-switch-toast");
    if (!message) return;
    sessionStorage.removeItem("vivis-role-switch-toast");
    toast.success(message);
  }, [user?.role, user?.activeView]);

  useEffect(() => {
    let active = true;
    let splashTimer: number | undefined;
    let recoveryLinkActive = sessionStorage.getItem("vivis_admin_password_recovery") === "true";
    const adminLoginRequested = new URLSearchParams(window.location.search).get("admin") === "login";
    const splashStartedAt = performance.now();
    if (new URLSearchParams(window.location.search).get("admin") === "login") {
      setLoginStartMode("admin");
      setLoginOpen(true);
    }
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const recoveryErrorCode = hashParams.get("error_code");
    const expiredRecoveryLink = recoveryErrorCode === "otp_expired";
    if (hashParams.get("type") === "recovery") {
      recoveryLinkActive = true;
      sessionStorage.setItem("vivis_admin_password_recovery", "true");
    }
    if (recoveryErrorCode) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      if (active) {
        setLoginStartMode("admin");
        setStartupError(expiredRecoveryLink
          ? "Ce lien de réinitialisation a expiré ou a déjà été utilisé. Demandez un nouveau lien."
          : "Ce lien de réinitialisation est invalide. Demandez-en un nouveau.");
        setLoginOpen(true);
      }
      sessionStorage.removeItem("vivis_admin_password_recovery");
      recoveryLinkActive = false;
    }
    const { data: authListener } = supabase.auth.onAuthStateChange((event) => {
      if (event !== "PASSWORD_RECOVERY") return;
      recoveryLinkActive = true;
      sessionStorage.setItem("vivis_admin_password_recovery", "true");
      if (active) {
        setPasswordRecoveryOpen(true);
        setLoginOpen(false);
        setStartupError("");
      }
    });
    const restoreSession = async () => {
      if (expiredRecoveryLink) return;
      localStorage.removeItem("vivis_code");
      readSavedAccounts();
      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;

      if (recoveryLinkActive) {
        if (data.session) {
          if (active) {
            setPasswordRecoveryOpen(true);
            setLoginOpen(false);
          }
          return;
        }
        sessionStorage.removeItem("vivis_admin_password_recovery");
        if (active) {
          setLoginStartMode("admin");
          setStartupError("Le lien de réinitialisation est invalide ou expiré. Demandez-en un nouveau.");
          setLoginOpen(true);
        }
        return;
      }

      if (data.session) {
        if (localStorage.getItem("vivis_signup_pending") === "true") {
          if (active) {
            setSignupResume(true);
            setSignupOpen(true);
          }
          return;
        }
        try {
          const account = await resolveAccount({ data: { accessToken: data.session.access_token } });
          if (active) setUser({ ...account, accountAuthenticated: true, ...connectionFromAuthUser(data.session.user) });
        } catch (accountError) {
          try {
            const session = await currentSession({ data: {} });
            await supabase.auth.signOut().catch(() => {});
            if (session.role === "ceo" && !adminLoginRequested) {
              window.location.replace("/ceo-workspace");
              return;
            }
            if (active) setUser({ role: session.role, name: session.name, code: session.code, allowedRoles: session.allowedRoles, activeView: session.activeView, adminMfaVerified: session.adminMfaVerified, linkedDriverCode: session.linkedDriverCode, linkedRestaurantCode: session.linkedRestaurantCode, linkedRestaurantId: session.linkedRestaurantId });
          } catch { throw accountError; }
        }
        return;
      }
      localStorage.removeItem("vivis_code");
      try {
        const session = await currentSession({ data: {} });
        if (session.role === "ceo" && !adminLoginRequested) {
          window.location.replace("/ceo-workspace");
          return;
        }
        if (active) setUser({ role: session.role, name: session.name, code: session.code, allowedRoles: session.allowedRoles, activeView: session.activeView, adminMfaVerified: session.adminMfaVerified, linkedDriverCode: session.linkedDriverCode, linkedRestaurantCode: session.linkedRestaurantCode, linkedRestaurantId: session.linkedRestaurantId });
      } catch { /* No active VIVIS session; show the login screen. */ }
    };

    void restoreSession()
      .catch((reason) => {
        if (!active) return;
        const message = requestErrorMessage(reason, "Impossible de vérifier la session. Réessayez.");
        setStartupError(message);
        setLoginStartMode("account-login");
        setLoginOpen(true);
        toast.error(message);
      })
      .finally(() => {
        if (!active) return;
        const remainingSplashTime = Math.max(0, 2400 - (performance.now() - splashStartedAt));
        splashTimer = window.setTimeout(() => {
          if (active) setChecking(false);
        }, remainingSplashTime);
      });

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
      if (splashTimer !== undefined) window.clearTimeout(splashTimer);
    };
  }, [currentSession, resolveAccount]);

  if (checking) return <StartupSplash />;
  if (passwordRecoveryOpen) {
    return (
      <AdminPasswordRecovery
        onCancel={() => {
          sessionStorage.removeItem("vivis_admin_password_recovery");
          void supabase.auth.signOut().catch(() => {});
          window.history.replaceState(null, "", window.location.pathname + window.location.search);
          setPasswordRecoveryOpen(false);
          setLoginStartMode("admin");
          setStartupError("");
          setLoginOpen(true);
        }}
        onCompleted={() => {
          sessionStorage.removeItem("vivis_admin_password_recovery");
          setPasswordRecoveryOpen(false);
          setLoginStartMode("admin");
          setStartupError("");
          setLoginOpen(true);
          toast.success("Mot de passe mis à jour. Reconnectez-vous avec le nouveau mot de passe.");
        }}
      />
    );
  }
  const finishLogin = async (loggedInUser: AppUser) => {
    localStorage.removeItem("vivis_code");
    let nextUser = loggedInUser;
    if (loggedInUser.role === "admin") {
      try {
        const session = await currentSession({ data: {} });
        nextUser = {
          role: session.role,
          name: session.name,
          code: session.code,
          allowedRoles: session.allowedRoles,
          activeView: session.activeView,
          adminMfaVerified: session.adminMfaVerified,
          linkedDriverCode: session.linkedDriverCode,
          linkedRestaurantCode: session.linkedRestaurantCode,
          linkedRestaurantId: session.linkedRestaurantId,
        };
      } catch { /* The MFA flow already created a standalone administrator session. */ }
    }
    if (nextUser.role === "ceo") {
      window.location.replace("/ceo-workspace");
      return;
    }
    setUser(nextUser);
    setLoginOpen(false);
    setStartupError("");
    window.history.replaceState(null, "", window.location.pathname);
    toast.success(`Bienvenue ${nextUser.name} !`, { description: WELCOME[nextUser.role] });
  };
  const loginPage = () => (
    <Login
      initialMode={loginStartMode}
      initialError={startupError}
      onBack={() => {
        setLoginOpen(false);
        setStartupError("");
        if (user?.role === "ceo") window.location.replace("/ceo-workspace");
      }}
      onLogin={(loggedInUser) => void finishLogin(loggedInUser)}
    />
  );
  if (user && loginOpen) return loginPage();
  if (!user) {
    const openLogin = (mode: LoginStartMode) => {
      setStartupError("");
      setLoginStartMode(mode);
      setLoginOpen(true);
    };
    if (signupOpen) {
      return (
        <CustomerSignupWizard
          open
          resume={signupResume}
          onOpenChange={(open) => {
            setSignupOpen(open);
            if (!open) setSignupResume(false);
          }}
          onSwitchToLogin={() => openLogin("account-login")}
          onAuthenticated={(account) => {
            localStorage.removeItem("vivis_code");
            setUser(account);
            setSignupOpen(false);
            setSignupResume(false);
            toast.success(`Bienvenue ${account.name} !`, { description: WELCOME.client });
          }}
        />
      );
    }
    if (!loginOpen) {
      return (
        <PublicHome
          onLogin={() => openLogin("account-login")}
          onSignup={() => {
            setSignupResume(false);
            setSignupOpen(true);
          }}
          onCodeLogin={() => openLogin("code")}
        />
      );
    }
    return loginPage();
  }
  return (
    <Shell
      user={user}
      store={store}
        onUserNameChange={(name) => setUser((current) => current ? { ...current, name } : current)}
      onLogout={async () => {
        let loginType = user.loginType;
        let loginIdentifier = user.loginIdentifier;
        let authProvider = user.authProvider;
        if (user.accountAuthenticated && (!loginType || !loginIdentifier)) {
          try {
            const { data } = await supabase.auth.getSession();
            const sessionUser = data.session?.user;
            if (sessionUser) {
              const connection = connectionFromAuthUser(sessionUser);
              loginType = connection.loginType;
              loginIdentifier = connection.loginIdentifier;
              authProvider = connection.authProvider;
            }
          } catch { /* Keep logout available if the session cannot be re-read. */ }
        }
        if (user.accountAuthenticated) {
          const { error } = await supabase.auth.signOut();
          if (error) {
            toast.error(error.message);
            return;
          }
        }
        await endSession({ data: {} }).catch(() => {});
        if (loginType && loginIdentifier && loginType !== "code_vivis") {
          rememberSavedAccount({
            nom: user.name,
            typeConnexion: loginType,
            identifiant: loginIdentifier,
            role: user.role,
            ...(authProvider ? { authProvider } : {}),
          });
        }
        localStorage.removeItem("vivis_code");
        setUser(null);
      }}
    />
  );
}

function PublicHome({
  onLogin,
  onSignup,
  onCodeLogin,
}: {
  onLogin: () => void;
  onSignup: () => void;
  onCodeLogin: () => void;
}) {
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [splashReplayId, setSplashReplayId] = useState(0);
  const browseRestaurants = () => setCatalogOpen(true);

  if (splashReplayId > 0) {
    return (
      <VivisSplashScreen
        key={splashReplayId}
        durationMs={2800}
        onFinish={() => setSplashReplayId(0)}
      />
    );
  }

  return (
    <div className="public-home relative isolate min-h-screen overflow-hidden bg-background">
      <PublicHomeDecorations />
      <header className="relative z-10 border-b bg-card">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <a href="#" aria-label="VIVIS, accueil" className="flex items-center gap-3">
            <img
              src={vivisLogo}
              alt="VIVIS"
              width={1024}
              height={1024}
              className="h-11 w-11 rounded-xl object-cover"
            />
            <span className="font-display text-xl font-extrabold text-primary">VIVIS</span>
          </a>
          <nav className="hidden items-center gap-6 text-sm font-semibold text-muted-foreground sm:flex">
            <a href="#services" className="transition-colors hover:text-primary">
              Nos services
            </a>
            <a href="#restaurants" className="transition-colors hover:text-primary">
              Restaurants
            </a>
          </nav>
          <Button variant="outline" onClick={onLogin}>
            Se connecter
          </Button>
          <ThemeToggle />
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl space-y-12 px-4 py-6 sm:px-6 sm:py-10">
        <AccordionGroup>
        <PublicHomeHero onSignup={onSignup} onCodeLogin={onCodeLogin} browseRestaurants={browseRestaurants} />

        <section id="services" className="scroll-mt-6">
          <h2 className="sr-only">Tout VIVIS, au même endroit</h2>
          <PublicServices onBrowseRestaurants={browseRestaurants} onLogin={onLogin} />
        </section>

        <section id="restaurants" className="scroll-mt-6">
          <div className="mb-5">
            <p className="flex items-center gap-2 text-sm font-bold uppercase tracking-widest text-primary">
              <span aria-hidden className="h-px w-8 bg-orange-400" />
              À découvrir
            </p>
            <h2 className="mt-1 text-2xl font-extrabold sm:text-3xl">Restaurants & maquis</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Consultez les adresses, les horaires et les menus sans vous connecter.
            </p>
          </div>
          <div className="flex flex-col items-start justify-between gap-4 rounded-3xl border border-border bg-card p-5 shadow-sm sm:flex-row sm:items-center sm:p-6">
            <div>
              <p className="font-bold">Le catalogue complet de Korhogo</p>
              <p className="mt-1 text-sm text-muted-foreground">Parcourez les restaurants et leurs menus dans une fenêtre dédiée.</p>
            </div>
            <Button className="min-h-11 w-full shrink-0 sm:w-auto" onClick={browseRestaurants}>
              Ouvrir le catalogue <ChevronRight aria-hidden="true" className="ml-1 size-4" />
            </Button>
          </div>
        </section>
        </AccordionGroup>
      </main>

      <Dialog open={catalogOpen} onOpenChange={setCatalogOpen}>
        <DialogContent className="flex h-[92dvh] max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-6xl flex-col gap-0 overflow-hidden rounded-3xl border-border bg-background p-0 sm:max-h-[calc(100dvh-2rem)]">
          <DialogHeader className="shrink-0 border-b border-border px-5 py-4 pr-12 text-left sm:px-7">
            <DialogTitle className="text-xl font-extrabold">Restaurants & maquis</DialogTitle>
            <DialogDescription>Découvrez le catalogue complet, les adresses et les menus disponibles.</DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-7 sm:py-6">
            <RestaurantBrowse done={() => undefined} onLogin={onLogin} />
          </div>
        </DialogContent>
      </Dialog>

      <footer className="relative z-10 border-t bg-card px-4 py-6 text-center text-sm text-muted-foreground">
        <span className="font-bold text-primary">VIVIS</span> · Vos services de proximité à Korhogo
        <div className="mt-2">
          <Button variant="ghost" size="sm" onClick={() => setSplashReplayId((current) => current + 1)}>
            Rejouer le splash
          </Button>
        </div>
        <nav aria-label="Informations légales" className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs">
          <a href="/legal" className="underline-offset-4 hover:text-primary hover:underline">Mentions légales · Confidentialité · CGU/CGV</a>
        </nav>
      </footer>
    </div>
  );
}

type RestaurantSummary = {
  id: string;
  nom: string;
  description: string | null;
  logo_url: string | null;
  quartier: string | null;
  adresse: string | null;
  repere: string | null;
  ouvert: boolean;
  business_category?: string | null;
  business_specialty?: string | null;
  mobile_money_fournisseur: string | null;
  mobile_money_numero: string | null;
  banner_url?: string | null;
  partenaire?: boolean;
  categorie_restaurant?: string | null;
  averageRating?: number | null;
  ratingCount?: number;
  preparation_minutes?: number | null;
};

const restaurantPaymentMethod = (provider: string | null | undefined): PaymentMethod | null => {
  switch (provider) {
    case "Wave": return "wave";
    case "Orange Money": return "orange_money";
    case "MTN MoMo": return "mtn_momo";
    case "Moov Money": return "moov_money";
    default: return null;
  }
};

type RestaurantOption = {
  id: string;
  plat_id: string;
  type: string;
  nom: string;
  prix_additionnel: number;
  ordre?: number;
  actif?: boolean;
};
type RestaurantDish = {
  id: string;
  categorie_id: string | null;
  archived_at: string | null;
  nom: string;
  description: string | null;
  ingredients: string | null;
  portion: string | null;
  prix: number;
  prix_promo: number | null;
  promotion_debut: string | null;
  promotion_fin: string | null;
  mis_en_avant: boolean;
  photo_url: string | null;
  disponible: boolean;
  temps_preparation: number;
  options: RestaurantOption[];
  orderCount: number;
  ratingCount: number;
  averageRating: number | null;
  likeCount: number;
  likedByMe: boolean;
  categoryRank: number;
};
type RestaurantMenu = {
  categories: { id: string; nom: string; ordre: number }[];
  dishes: RestaurantDish[];
};
type RestaurantMenuSection = {
  id: string;
  title: string;
  dishes: RestaurantDish[];
  familyId?: string;
};
type RestaurantMenuFamily = { id: string; title: string; icon: LucideIcon; sections: RestaurantMenuSection[] };
type PendingCartNavigation =
  | { kind: "restaurant"; restaurant: RestaurantSummary; reorderItems?: RestaurantReorderRequest["items"]; focusedDishId?: string }
  | { kind: "browse" };
type RestaurantShowcaseDish = Omit<RestaurantDish, "options"> & {
  restaurantId: string;
  restaurantName: string;
  restaurantOpen: boolean;
  categoryName: string | null;
};
const CLIENT_DISH_CATEGORIES = [
  { id: "all", label: "Toutes", icon: UtensilsCrossed, iconColor: "text-amber-700" },
  { id: "burgers", label: "Hamburgers", icon: Sandwich, iconColor: "text-orange-700" },
  { id: "pizza", label: "Pizza", icon: Pizza, iconColor: "text-rose-600" },
  { id: "noodles", label: "Pâtes", icon: CookingPot, iconColor: "text-amber-600" },
  { id: "meat", label: "Viande", icon: Drumstick, iconColor: "text-red-700" },
  { id: "vegetables", label: "Salades", icon: Salad, iconColor: "text-emerald-700" },
  { id: "desserts", label: "Desserts", icon: CakeSlice, iconColor: "text-pink-700" },
  { id: "drinks", label: "Boissons", icon: CupSoda, iconColor: "text-sky-700" },
] as const;
const CLIENT_DISH_CATEGORY_PATTERNS: Record<string, RegExp> = {
  burgers: /burger|hamburger|sandwich/,
  pizza: /pizza/,
  noodles: /nouille|noodle|pate|pasta|spaghetti|macaroni/,
  meat: /grill|viande|poulet|boeuf|mouton|agneau|steak|meat/,
  vegetables: /legume|salade|accompagnement|entree|crudite|vegetable/,
  desserts: /dessert|gateau|glace|fruit|tarte/,
  drinks: /boisson|jus|eau|soda|cafe|the|drink/,
};
function matchesClientDishCategory(dish: RestaurantShowcaseDish, categoryId: string) {
  if (categoryId === "all") return true;
  const searchable = `${dish.categoryName ?? ""} ${dish.nom} ${dish.description ?? ""} ${dish.ingredients ?? ""}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  return CLIENT_DISH_CATEGORY_PATTERNS[categoryId]?.test(searchable) ?? false;
}
type RestaurantProfile = {
  id: string;
  nom: string;
  description: string | null;
  logo_url: string | null;
  quartier: string | null;
  adresse: string | null;
  repere: string | null;
  telephone: string | null;
  postal_address: string | null;
  business_category: string | null;
  business_specialty: string | null;
  manager_name: string | null;
  latitude: number | null;
  longitude: number | null;
  horaires: unknown;
  ouvert: boolean;
};
const RESTAURANT_MENU_CATEGORY_GROUPS = [
  {
    id: "fast-food",
    title: "Fast-food",
    icon: Sandwich,
    categories: ["Les Burgers", "Les Tacos", "Les Shawarmas"],
  },
  {
    id: "crispy",
    title: "Panés",
    icon: Drumstick,
    categories: ["Shawarma pané", "Poulet pané", "Boulettes de viande hachée panées"],
  },
  {
    id: "dishes",
    title: "Plats",
    icon: CookingPot,
    categories: ["Les Plats", "Poulet frit et sauté"],
  },
  {
    id: "pasta",
    title: "Pâtes",
    icon: UtensilsCrossed,
    categories: ["Les Pâtes", "Spaghetti", "Tagliatelle"],
  },
  {
    id: "salads",
    title: "Salades",
    icon: Salad,
    categories: ["Les Salades", "Les Accompagnements"],
  },
  {
    id: "drinks",
    title: "Boissons",
    icon: CupSoda,
    categories: ["Boissons"],
  },
] as const;

function normalizeRestaurantMenuCategory(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().replace(/\s+/g, " ").toLocaleLowerCase("fr");
}

const CANONICAL_RESTAURANT_MENU_CATEGORIES = new Map(
  RESTAURANT_MENU_CATEGORY_GROUPS.flatMap((group) => group.categories.map((category) => [
    normalizeRestaurantMenuCategory(category), category,
  ] as const)),
);

const RESTAURANT_MENU_CATEGORY_ALIASES: Record<string, string> = {
  burger: "Les Burgers",
  burgers: "Les Burgers",
  hamburger: "Les Burgers",
  hamburgers: "Les Burgers",
  taco: "Les Tacos",
  tacos: "Les Tacos",
  shawarma: "Les Shawarmas",
  shawarmas: "Les Shawarmas",
  chawarma: "Les Shawarmas",
  chawarmas: "Les Shawarmas",
  plat: "Les Plats",
  plats: "Les Plats",
  "plats cuisines": "Les Plats",
  pate: "Les Pâtes",
  pates: "Les Pâtes",
  pasta: "Les Pâtes",
  salade: "Les Salades",
  salades: "Les Salades",
  accompagnement: "Les Accompagnements",
  accompagnements: "Les Accompagnements",
  "boulettes panees": "Boulettes de viande hachée panées",
  "boulettes de viande panees": "Boulettes de viande hachée panées",
  boisson: "Boissons",
  boissons: "Boissons",
  jus: "Boissons",
  eau: "Boissons",
  soda: "Boissons",
  cafe: "Boissons",
  the: "Boissons",
  drink: "Boissons",
};

function resolveRestaurantMenuCategory(category: string | null | undefined) {
  if (!category) return null;
  const normalized = normalizeRestaurantMenuCategory(category);
  return CANONICAL_RESTAURANT_MENU_CATEGORIES.get(normalized)
    ?? RESTAURANT_MENU_CATEGORY_ALIASES[normalized]
    ?? null;
}

type CompressedDishPhoto = { base64: string; mimeType: "image/webp" | "image/jpeg"; name: string };
type RestaurantOrderRow = {
  id: string;
  ref: string;
  client_name: string;
  status: string;
  statut_preparation: string | null;
  paiement_mode: PaymentTiming;
  payment_method: PaymentMethod | null;
  paiement_statut: string;
  payment_reference?: string | null;
  sourceType: "app" | "external_api";
  externalOrderRef: string | null;
  goods?: number;
  fee?: number;
  created_at: string;
  heure_acceptation: string | null;
  heure_prete: string | null;
  heure_retrait: string | null;
  ready_at: string | null;
  picked_up_at: string | null;
  pickup_reported_at: string | null;
  estimation_preparation_minutes: number | null;
  address: string | null;
  delivery_contact: string | null;
  invoices?: OrderInvoice[];
};
type RestaurantDashboardSummary = {
  todayRevenue: number | null;
  deliveredToday: number;
  averageRating: number | null;
  ratingCount: number;
};
type RestaurantOrderDetails = {
  reference: string;
  restaurant: { name: string | null; phone: string | null; address: string | null; latitude: number | null; longitude: number | null } | null;
  clientName: string;
  status: string;
  preparationStatus: string | null;
  createdAt: string;
  acceptedAt: string | null;
  readyAt: string | null;
  pickedUpAt: string | null;
  closedAt: string | null;
  deliveredAt: string | null;
  address: string | null;
  addressLabel: string | null;
  neighborhood: string | null;
  landmark: string | null;
  latitude: number | null;
  longitude: number | null;
  deliveryContact: string | null;
  driverName: string | null;
  paymentMode: PaymentTiming;
  paymentMethod: PaymentMethod | null;
  paymentStatus: string;
  goods: number | null;
  fee: number | null;
  items: {
    name: string;
    quantity: number;
    unitPrice?: number;
    optionsPrice?: number;
    options: string[];
    note: string | null;
  }[];
};
type RestaurantPlacedOrder = {
  id: string;
  ref: string;
  status: string;
  statut_preparation: string | null;
  created_at: string;
  goods: number;
  fee: number;
  address: string | null;
  restaurant_name: string;
};
type AdminRestaurantRow = {
  id: string;
  nom: string;
  quartier: string | null;
  telephone: string | null;
  statut: string;
  ouvert: boolean;
  partenaire: boolean;
  partnerFeatureAvailable: boolean;
  categorie_restaurant: string | null;
  categoryFeatureAvailable: boolean;
  business_category: string | null;
  business_specialty: string | null;
  business_name: string | null;
  manager_name: string | null;
  postal_address: string | null;
  businessCategoryFeatureAvailable: boolean;
  taux_commission_bps: number;
  mode_reversement: string;
  access: { code: string; active: boolean }[];
};

function getRestaurantDishPrice(dish: Pick<RestaurantDish, "prix" | "prix_promo" | "promotion_debut" | "promotion_fin">, now = Date.now()) {
  const startsAt = dish.promotion_debut ? Date.parse(dish.promotion_debut) : Number.NEGATIVE_INFINITY;
  const endsAt = dish.promotion_fin ? Date.parse(dish.promotion_fin) : Number.POSITIVE_INFINITY;
  if (dish.prix_promo !== null && startsAt <= now && now < endsAt) return dish.prix_promo;
  return dish.prix;
}

function getRestaurantPlacedOrderStatus(order: RestaurantPlacedOrder) {
  const statusLabels: Record<string, string> = {
    nouvelle: "Livreur recherché",
    ready_for_pickup: "Prête au comptoir",
    chauffeur_assigne: "Livreur assigné",
    retiree: "Récupérée par le livreur",
    en_livraison: "En livraison",
    livree: "Livrée",
    payee: "Payée",
    annulee: "Annulée",
  };
  if (statusLabels[order.status]) return statusLabels[order.status];
  const preparationLabels: Record<string, string> = {
    recue: "En attente du restaurant",
    acceptee: "Commande acceptée",
    en_preparation: "En préparation",
    prete: "Prête — recherche d’un livreur",
    refusee: "Commande refusée",
    expiree: "Commande expirée",
  };
  return (order.statut_preparation && preparationLabels[order.statut_preparation])
    ?? order.status.replaceAll("_", " ");
}

function formatRestaurantDateTime(value?: string | null) {
  if (!value) return "En attente";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Africa/Abidjan",
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}

function toLocalDateTimeInput(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function DishRatingSummary({ dish }: { dish: Pick<RestaurantDish, "averageRating" | "ratingCount" | "orderCount" | "categoryRank"> }) {
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-semibold">
      {dish.ratingCount >= 3 ? (
        <span className="text-amber-700" aria-label={`${dish.averageRating?.toFixed(1) ?? "0.0"} sur 5, ${dish.ratingCount} avis`}>
          <span aria-hidden="true">★</span> {dish.averageRating?.toFixed(1) ?? "0.0"}
          <span className="ml-1 font-medium text-muted-foreground">({dish.ratingCount})</span>
        </span>
      ) : (
        <>
          <span className="rounded-full bg-secondary px-2 py-0.5 text-secondary-foreground">Nouveau</span>
          {dish.ratingCount > 0 && <span className="font-medium text-muted-foreground">{dish.ratingCount} avis</span>}
        </>
      )}
      {dish.orderCount > 0 && dish.categoryRank > 0 && (
        <span className="rounded-full bg-primary/10 px-2 py-0.5 text-primary">
          #{dish.categoryRank}{dish.categoryRank === 1 ? " Top ventes" : ""}
        </span>
      )}
    </span>
  );
}

function RestaurantDishSocialMeta({
  dish,
  code,
  onLogin,
  allowLike = true,
}: {
  dish: RestaurantDish;
  code: string | undefined;
  onLogin: (() => void) | undefined;
  allowLike?: boolean;
}) {
  const toggleLike = useServerFn(toggleRestaurantDishLike);
  const [liked, setLiked] = useState(dish.likedByMe);
  const [likeCount, setLikeCount] = useState(dish.likeCount);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setLiked(dish.likedByMe);
    setLikeCount(dish.likeCount);
  }, [dish.id, dish.likedByMe, dish.likeCount]);

  const handleLike = async () => {
    if (!code) {
      onLogin?.();
      return;
    }
    if (busy) return;
    setBusy(true);
    try {
      const result = await toggleLike({ data: { code, dishId: dish.id } });
      setLiked(result.liked);
      setLikeCount(result.likeCount);
      window.dispatchEvent(new CustomEvent("vivis:restaurant-dish-stats-updated", { detail: { restaurantId: result.restaurantId } }));
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : "Impossible d’enregistrer votre favori");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-w-0 items-center justify-between gap-2">
      <DishRatingSummary dish={dish} />
      {allowLike ? <button
        type="button"
        disabled={busy || (!code && !onLogin)}
        onClick={() => void handleLike()}
        aria-label={code ? `${liked ? "Retirer des favoris" : "Aimer"} ${dish.nom}, ${likeCount} j’aime` : `Connectez-vous pour aimer ${dish.nom}`}
        aria-pressed={liked}
        className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <Heart aria-hidden="true" className={`size-4 ${liked ? "fill-current text-rose-600" : ""}`} />
        {likeCount}
      </button> : <span className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground"><Heart aria-hidden="true" className="size-4" />{likeCount}</span>}
    </div>
  );
}

type RestaurantReorderRequest = {
  requestId: number;
  orderRef: string;
  restaurantId: string;
  items: { dishId: string; quantity: number; optionsPrice?: number }[];
};

type RestaurantDirectoryFilter =
  | "all"
  | "restaurants_maquis"
  | "fast_food"
  | "garbadromes"
  | "choukouya_braises"
  | "grillades"
  | "patisserie_glaces_boissons"
  | "courses_alimentation"
  | "boutiques_specialisees";

function normalizeRestaurantDirectoryText(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function RestaurantDirectory({
  restaurants,
  dishes,
  loading,
  error,
  onChoose,
}: {
  restaurants: RestaurantSummary[];
  dishes: RestaurantShowcaseDish[];
  loading: boolean;
  error: string;
  onChoose: (restaurant: RestaurantSummary) => void;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<RestaurantDirectoryFilter>("all");
  const filters: { id: RestaurantDirectoryFilter; label: string }[] = [
    { id: "all", label: "Tout" },
    { id: "restaurants_maquis", label: "Restaurants & Maquis" },
    { id: "fast_food", label: "Fast-Food" },
    { id: "garbadromes", label: "Garbadromes" },
    { id: "choukouya_braises", label: "Choukouya & Braises" },
    { id: "grillades", label: "Grillades" },
    { id: "patisserie_glaces_boissons", label: "Pâtisserie & Boissons" },
    { id: "courses_alimentation", label: "Courses & Alimentation" },
    { id: "boutiques_specialisees", label: "Boutiques spécialisées" },
  ];
  const normalizedQuery = normalizeRestaurantDirectoryText(query.trim());
  const matchesFilter = (restaurant: RestaurantSummary) => {
    const relatedDishes = dishes.filter((dish) => dish.restaurantId === restaurant.id);
    const searchable = normalizeRestaurantDirectoryText([
      restaurant.nom,
      restaurant.description ?? "",
      restaurant.quartier ?? "",
      restaurant.adresse ?? "",
      restaurant.repere ?? "",
      businessCategoryLabel(restaurant.business_category) ?? "",
      businessSpecialtyLabel(restaurant.business_specialty) ?? "",
      restaurantCategoryLabel(restaurant.categorie_restaurant) ?? "",
      ...relatedDishes.flatMap((dish) => [dish.categoryName ?? "", dish.nom, dish.description ?? "", dish.ingredients ?? ""]),
    ].join(" "));
    if (normalizedQuery && !searchable.includes(normalizedQuery)) return false;
    if (filter === "all") return true;
    const category = restaurant.business_category;
    const specialty = restaurant.business_specialty;
    const legacy = restaurant.categorie_restaurant;
    if (filter === "restaurants_maquis") {
      return legacy === "maquis" || specialty === "maquis_restaurants" ||
        (category === "restauration_locale" && specialty !== "garbadromes");
    }
    if (filter === "fast_food") return category === "restauration_rapide" || legacy === "fast_food";
    if (filter === "garbadromes") return specialty === "garbadromes" || legacy === "garbadromes";
    if (filter === "choukouya_braises") return specialty === "choukouya_braisseries" || legacy === "choukouya_braises";
    if (filter === "grillades") return category === "grillades_braises" || legacy === "grillades" || legacy === "choukouya_braises";
    if (filter === "boutiques_specialisees") return category === "boutiques_specialisees";
    if (filter === "patisserie_glaces_boissons" || filter === "courses_alimentation") return category === filter;
    return false;
  };
  const categoryPriority = (restaurant: RestaurantSummary) => {
    if (restaurant.business_specialty === "maquis_restaurants" || restaurant.categorie_restaurant === "maquis") return 0;
    if (restaurant.business_category === "restauration_rapide" || restaurant.categorie_restaurant === "fast_food") return 1;
    if (restaurant.business_specialty === "garbadromes" || restaurant.categorie_restaurant === "garbadromes") return 2;
    if (restaurant.business_specialty === "choukouya_braisseries" || restaurant.categorie_restaurant === "choukouya_braises") return 3;
    if (restaurant.business_category === "grillades_braises" || restaurant.categorie_restaurant === "grillades") return 4;
    if (restaurant.business_category === "patisserie_glaces_boissons") return 5;
    if (restaurant.business_category === "courses_alimentation") return 6;
    return 7;
  };
  const visibleRestaurants = restaurants.filter(matchesFilter).sort((left, right) =>
    Number(right.ouvert) - Number(left.ouvert)
    || categoryPriority(left) - categoryPriority(right)
    || Number(Boolean(right.partenaire)) - Number(Boolean(left.partenaire))
    || left.nom.localeCompare(right.nom, "fr"),
  );
  const featuredRestaurants = visibleRestaurants.filter((restaurant) => restaurant.partenaire).slice(0, 2);
  const renderRestaurantCard = (restaurant: RestaurantSummary, featured = false) => (
    <button
      key={restaurant.id}
      type="button"
      onClick={() => onChoose(restaurant)}
      aria-label={`Voir le menu de ${restaurant.nom}${restaurant.ouvert ? ", ouvert" : ", fermé"}`}
      className={`group w-full shrink-0 snap-start overflow-hidden rounded-3xl border bg-card text-left text-card-foreground shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${featured ? "border-amber-400/70 ring-1 ring-amber-400/25" : "border-border/80 hover:border-primary/40"}`}
    >
      <span className="relative block">
        <span className="block h-40 overflow-hidden bg-gradient-to-br from-emerald-100 via-orange-50 to-amber-100 sm:h-44">
          {restaurant.banner_url ? (
            <ResponsiveStorageImage
              src={restaurant.banner_url}
              alt=""
              loading={featured ? "eager" : "lazy"}
              decoding="async"
              sizes="(max-width: 640px) 90vw, (max-width: 1024px) 50vw, 33vw"
              className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <span className="flex size-full items-center justify-center text-primary/70">
              {restaurant.logo_url ? <ResponsiveStorageImage src={restaurant.logo_url} alt="" loading="lazy" decoding="async" sizes="96px" className="size-24 object-contain opacity-70" /> : <UtensilsCrossed aria-hidden="true" className="size-12" />}
            </span>
          )}
        </span>
        <span className="absolute left-3 top-3 flex max-w-[72%] flex-wrap gap-1.5">
          {restaurant.partenaire && <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-950 shadow-sm"><Star aria-hidden="true" className="size-3.5 fill-current" />Partenaire VIVIS</span>}
          {restaurant.averageRating != null && restaurant.ratingCount ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold text-foreground shadow-sm"><Star aria-hidden="true" className="size-3.5 fill-amber-400 text-amber-500" />{restaurant.averageRating.toFixed(1)}</span>
          ) : null}
        </span>
        <span className={`absolute right-3 top-3 rounded-full px-2.5 py-1 text-[11px] font-bold shadow-sm ${restaurant.ouvert ? "bg-emerald-100 text-emerald-900" : "bg-card/95 text-muted-foreground"}`}>
          <span aria-hidden="true" className={`mr-1.5 inline-block size-2 rounded-full ${restaurant.ouvert ? "bg-emerald-500" : "bg-muted-foreground/50"}`} />
          {restaurant.ouvert ? "Ouvert" : "Fermé"}
        </span>
        <span className="absolute bottom-0 left-4 grid size-14 translate-y-1/2 place-items-center overflow-hidden rounded-full border-4 border-card bg-white shadow-md">
          {restaurant.logo_url ? <ResponsiveStorageImage src={restaurant.logo_url} alt="" loading="lazy" decoding="async" sizes="56px" className="size-full object-contain p-1.5" /> : <UtensilsCrossed aria-hidden="true" className="size-6 text-primary" />}
        </span>
      </span>
      <span className="block space-y-2 px-4 pb-4 pt-7">
        <span className="block truncate text-lg font-extrabold leading-tight text-foreground">{restaurant.nom}</span>
        {(businessSpecialtyLabel(restaurant.business_specialty) ?? businessCategoryLabel(restaurant.business_category) ?? restaurantCategoryLabel(restaurant.categorie_restaurant)) && (
          <span className="inline-flex max-w-full rounded-full border border-primary/20 bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
            {businessSpecialtyLabel(restaurant.business_specialty) ?? businessCategoryLabel(restaurant.business_category) ?? restaurantCategoryLabel(restaurant.categorie_restaurant)}
          </span>
        )}
        <span className="block line-clamp-2 min-h-9 text-sm text-muted-foreground">{restaurant.description?.trim() || "Restaurant & maquis à Korhogo"}</span>
        <span className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <MapPin aria-hidden="true" className="size-3.5 shrink-0" />
          <span className="truncate">{restaurant.quartier || restaurant.repere || restaurant.adresse || "Korhogo"}</span>
        </span>
        <span className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
          {restaurant.preparation_minutes ? (
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><Clock3 aria-hidden="true" className="size-3.5" />Préparation dès {restaurant.preparation_minutes} min</span>
          ) : <span className="text-xs text-muted-foreground">{restaurant.ratingCount ? `${restaurant.ratingCount} avis` : "Découvrez le menu"}</span>}
          <span className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-bold text-primary-foreground transition-colors group-hover:bg-primary/90">
            Voir le menu <ChevronRight aria-hidden="true" className="size-4" />
          </span>
        </span>
      </span>
    </button>
  );

  return (
    <div className="space-y-5">
      <div className="space-y-3 rounded-3xl border border-border/70 bg-card p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-extrabold sm:text-xl">Restaurants à Korhogo</h2>
            <p className="mt-1 text-xs text-muted-foreground">{restaurants.length} restaurants · {restaurants.filter((restaurant) => restaurant.ouvert).length} ouverts actuellement</p>
          </div>
          <label className="relative block w-full sm:max-w-xs">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} type="search" placeholder="Rechercher un restaurant…" aria-label="Rechercher un restaurant" className="min-h-11 w-full rounded-full border bg-background pl-10 pr-4 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15" />
          </label>
        </div>
        <div className="-mx-4 flex flex-nowrap gap-2 overflow-x-auto scroll-smooth whitespace-nowrap px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:px-0" role="group" aria-label="Filtrer les restaurants">
          {filters.map((item) => (
            <button key={item.id} type="button" aria-pressed={filter === item.id} onClick={() => setFilter(item.id)} className={`min-h-10 shrink-0 rounded-full border px-4 py-2 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${filter === item.id ? "border-primary bg-primary text-white" : "border-border bg-background text-muted-foreground hover:border-primary/50 hover:text-foreground"}`}>
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div role="status" aria-label="Chargement des restaurants" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((item) => <div key={item} className="h-72 animate-pulse rounded-3xl bg-muted" />)}
        </div>
      ) : visibleRestaurants.length === 0 ? (
        error ? null : <p className="rounded-2xl border bg-card p-4 text-sm text-muted-foreground">{restaurants.length ? "Aucun restaurant ne correspond à votre recherche." : "Aucun restaurant disponible pour le moment."}</p>
      ) : <>
        {featuredRestaurants.length > 0 && (
          <section aria-labelledby="featured-restaurants-title" className="space-y-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.15em] text-primary">Nos partenaires</p>
              <h3 id="featured-restaurants-title" className="text-xl font-extrabold sm:text-2xl">À la une à Korhogo</h3>
            </div>
            <div className="restaurant-dish-rail -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0">
              {featuredRestaurants.map((restaurant) => <div key={restaurant.id} className="w-[86%] min-w-[260px] max-w-[390px] shrink-0 snap-start sm:w-full sm:max-w-none">{renderRestaurantCard(restaurant, true)}</div>)}
            </div>
          </section>
        )}
        {visibleRestaurants.some((restaurant) => !featuredRestaurants.some((featured) => featured.id === restaurant.id)) && (
          <section aria-labelledby="all-restaurants-title" className="space-y-3">
            <h3 id="all-restaurants-title" className="text-lg font-extrabold">{featuredRestaurants.length ? "Autres restaurants" : "Tous les restaurants"}</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {visibleRestaurants.filter((restaurant) => !featuredRestaurants.some((featured) => featured.id === restaurant.id)).map((restaurant) => renderRestaurantCard(restaurant))}
            </div>
          </section>
        )}
      </>}
    </div>
  );
}

function RestaurantBrowse({
  code,
  done,
  onLogin,
  ownRestaurant,
  defaultLocation,
  defaultPhone,
  reorderRequest,
  onReorderHandled,
  onCartItemCountChange,
  openCartRequest,
}: {
  code?: string;
  done: () => void;
  onLogin?: () => void;
  ownRestaurant?: RestaurantProfile | null;
  defaultLocation?: CustomerDeliveryLocation | null;
  defaultPhone?: string | null;
  reorderRequest?: RestaurantReorderRequest | null;
  onReorderHandled?: () => void;
  onCartItemCountChange?: (count: number) => void;
  openCartRequest?: number;
}) {
  const loadMenu = useServerFn(getRestaurantMenu);
  const loadShowcase = useServerFn(getRestaurantShowcase);
  const create = useServerFn(createRestaurantOrder);
  const loadDeliveryNeighborhoods = useServerFn(listActiveDeliveryNeighborhoods);
  const quoteDelivery = useServerFn(quoteDeliveryZoneRate);
  const loadClientAddresses = useServerFn(listClientAddresses);
  const saveClientAddressForCheckout = useServerFn(saveClientAddress);
  const [restaurants, setRestaurants] = useState<RestaurantSummary[]>([]);
  const [showcaseDishes, setShowcaseDishes] = useState<RestaurantShowcaseDish[]>([]);
  const [showcaseLoading, setShowcaseLoading] = useState(true);
  const [browseCategory, setBrowseCategory] = useState("all");
  const [dishSearch, setDishSearch] = useState("");
  const [menuDishSearch, setMenuDishSearch] = useState("");
  const normalizeSearchText = (value: string | null | undefined) => (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  const normalizedMenuDishSearch = normalizeSearchText(menuDishSearch.trim());
  const [selected, setSelected] = useState<RestaurantSummary | null>(null);
  const [focusedDishId, setFocusedDishId] = useState<string | null>(null);
  const [activeMenuFamilyId, setActiveMenuFamilyId] = useState("all");
  const [menu, setMenu] = useState<RestaurantMenu>({ categories: [], dishes: [] });
  const [menuLoading, setMenuLoading] = useState(false);
  const [cartHydrated, setCartHydrated] = useState(false);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [cartRestaurantId, setCartRestaurantId] = useState<string | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutAttempted, setCheckoutAttempted] = useState(false);
  const [checkoutTouched, setCheckoutTouched] = useState<Record<string, boolean>>({});
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string[]>>({});
  const [dishDetailsOpenId, setDishDetailsOpenId] = useState<string | null>(null);
  const [pendingCartNavigation, setPendingCartNavigation] = useState<PendingCartNavigation | null>(null);
  const [address, setAddress] = useState("");
  const [neighborhood, setNeighborhood] = useState("");
  const [savedAddresses, setSavedAddresses] = useState<ClientAddress[]>([]);
  const [savedAddressesLoaded, setSavedAddressesLoaded] = useState(false);
  const [selectedSavedAddressId, setSelectedSavedAddressId] = useState<string | null>(null);
  const [saveAddressAfterOrder, setSaveAddressAfterOrder] = useState(false);
  const [checkoutAddressIconType, setCheckoutAddressIconType] = useState<ClientAddress["iconType"]>("home");
  const [checkoutAddressLabel, setCheckoutAddressLabel] = useState("Maison");
  const [phone, setPhone] = useState("");
  const [position, setPosition] = useState<{ lat: number; lng: number } | null>(null);
  const [positionMessage, setPositionMessage] = useState("");
  const [paymentTiming, setPaymentTiming] = useState<PaymentTiming>("livraison");
  const [deliveryPaymentMethod, setDeliveryPaymentMethod] = useState<PaymentMethod | null>(null);
  const [paymentReference, setPaymentReference] = useState("");
  const [deliveryFeeChoice, setDeliveryFeeChoice] = useState(1000);
  const [customDeliveryFee, setCustomDeliveryFee] = useState("");
  const [deliveryNeighborhoods, setDeliveryNeighborhoods] = useState<{
    quartier: string;
    zone: string;
    night_surcharge: number;
    accessibility_surcharge: number;
  }[]>([]);
  const [deliveryNeighborhoodsLoaded, setDeliveryNeighborhoodsLoaded] = useState(false);
  const [deliveryNeighborhoodLoadError, setDeliveryNeighborhoodLoadError] = useState("");
  const [pricingClock, setPricingClock] = useState(() => new Date());
  const deliveryAtNight = isNightDelivery(pricingClock);
  const [deliveryQuote, setDeliveryQuote] = useState<DeliveryRateQuote | null>(null);
  const [deliveryQuoteKey, setDeliveryQuoteKey] = useState("");
  const [deliveryQuoteBusy, setDeliveryQuoteBusy] = useState(false);
  const [deliveryQuoteError, setDeliveryQuoteError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [menuError, setMenuError] = useState("");
  const [busy, setBusy] = useState(false);
  const orderRequestKey = useRef<{ signature: string; key: string } | null>(null);
  const restoredCartRestaurantRef = useRef<string | null>(null);
  const menuRails = useRef<Record<string, HTMLDivElement | null>>({});
  const showcaseRail = useRef<HTMLDivElement | null>(null);
  const focusedDishCardRef = useRef<HTMLElement | null>(null);
  const ownRestaurantMode = ownRestaurant !== undefined;
  const ownRestaurantId = ownRestaurant?.id;
  const ownRestaurantName = ownRestaurant?.nom;
  const ownRestaurantDescription = ownRestaurant?.description;
  const ownRestaurantLogo = ownRestaurant?.logo_url;
  const ownRestaurantDistrict = ownRestaurant?.quartier;
  const ownRestaurantAddress = ownRestaurant?.adresse;
  const ownRestaurantLandmark = ownRestaurant?.repere;
  const ownRestaurantOpen = ownRestaurant?.ouvert;
  const appliedDefaultLocation = useRef(false);
  const appliedDefaultPhone = useRef(false);
  const handledReorderRef = useRef<string | null>(null);
  const cartItemCount = Object.values(cart).reduce((sum, quantity) => sum + quantity, 0);
  const unavailableCartCount = menu.dishes.filter((dish) => (cart[dish.id] ?? 0) > 0 && !dish.disponible).length;

  useEffect(() => {
    onCartItemCountChange?.(cartItemCount);
  }, [cartItemCount, onCartItemCountChange]);

  useEffect(() => () => onCartItemCountChange?.(0), [onCartItemCountChange]);

  useEffect(() => {
    if (openCartRequest) setCheckoutOpen(true);
  }, [openCartRequest]);

  useEffect(() => {
    const timer = window.setInterval(() => setPricingClock(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (ownRestaurantMode) {
      setCartHydrated(true);
      return;
    }
    const snapshot = readRestaurantCart();
    if (snapshot) {
      setCart(snapshot.quantities);
      setCartRestaurantId(snapshot.restaurantId);
      setSelectedOptions(snapshot.optionIds);
    }
    setCartHydrated(true);
  }, [ownRestaurantMode]);

  useEffect(() => {
    if (!code) { setDeliveryNeighborhoods([]); setDeliveryNeighborhoodsLoaded(true); return; }
    let active = true;
    setDeliveryNeighborhoodsLoaded(false);
    setDeliveryNeighborhoodLoadError("");
    void loadDeliveryNeighborhoods({ data: { code } })
      .then((rows) => { if (active) setDeliveryNeighborhoods(rows); })
      .catch((reason) => {
        if (active) {
          setDeliveryNeighborhoods([]);
          setDeliveryNeighborhoodLoadError(reason instanceof Error ? reason.message : "Impossible de charger les tarifs.");
        }
      })
      .finally(() => { if (active) setDeliveryNeighborhoodsLoaded(true); });
    return () => { active = false; };
  }, [code, loadDeliveryNeighborhoods]);

  useEffect(() => {
    appliedDefaultLocation.current = false;
    setSelectedSavedAddressId(null);
    setSavedAddresses([]);
    if (!code || ownRestaurantMode) {
      setSavedAddressesLoaded(true);
      return;
    }
    let active = true;
    setSavedAddressesLoaded(false);
    void loadClientAddresses({ data: { code } })
      .then((rows) => { if (active) setSavedAddresses(rows); })
      .catch(() => { if (active) setSavedAddresses([]); })
      .finally(() => { if (active) setSavedAddressesLoaded(true); });
    return () => { active = false; };
  }, [code, loadClientAddresses, ownRestaurantMode]);

  useEffect(() => {
    if (!savedAddressesLoaded || appliedDefaultLocation.current) return;
    if (address.trim() || neighborhood.trim() || position) return;
    const savedDefault = savedAddresses.find((item) => item.isDefault) ?? savedAddresses[0];
    if (savedDefault) {
      appliedDefaultLocation.current = true;
      setSelectedSavedAddressId(savedDefault.id);
      setNeighborhood(savedDefault.neighborhood);
      setAddress(savedDefault.landmark);
      setPosition(savedDefault.latitude !== null && savedDefault.longitude !== null
        ? { lat: savedDefault.latitude, lng: savedDefault.longitude }
        : null);
      return;
    }
    if (!defaultLocation) return;
    appliedDefaultLocation.current = true;
    const parts = splitDeliveryAddress(defaultLocation.address);
    setNeighborhood(parts.neighborhood);
    setAddress(parts.details);
    if (defaultLocation.lat !== null && defaultLocation.lng !== null) {
      setPosition({ lat: defaultLocation.lat, lng: defaultLocation.lng });
    }
  }, [savedAddresses, savedAddressesLoaded, defaultLocation, address, neighborhood, position]);

  const selectSavedAddress = (savedAddress: ClientAddress) => {
    setSelectedSavedAddressId(savedAddress.id);
    setNeighborhood(savedAddress.neighborhood);
    setAddress(savedAddress.landmark);
    setPosition(savedAddress.latitude !== null && savedAddress.longitude !== null
      ? { lat: savedAddress.latitude, lng: savedAddress.longitude }
      : null);
    setPositionMessage("");
    setSaveAddressAfterOrder(false);
  };

  const useAnotherAddress = () => {
    setSelectedSavedAddressId(null);
    setNeighborhood("");
    setAddress("");
    setPosition(null);
    setPositionMessage("");
    setSaveAddressAfterOrder(false);
    setCheckoutAddressIconType("home");
    setCheckoutAddressLabel("Maison");
  };

  useEffect(() => {
    if (!defaultPhone?.trim() || appliedDefaultPhone.current) return;
    appliedDefaultPhone.current = true;
    setPhone((current) => current.trim() ? current : defaultPhone);
  }, [defaultPhone]);

  useEffect(() => {
    if (ownRestaurantMode) {
      setRestaurants([]);
      setShowcaseDishes([]);
      setShowcaseLoading(false);
      if (!ownRestaurantId) {
        setSelected(null);
        setMenu({ categories: [], dishes: [] });
        setMenuLoading(false);
        return;
      }
      setSelected({
        id: ownRestaurantId,
        nom: ownRestaurantName ?? "",
        description: ownRestaurantDescription ?? null,
        logo_url: ownRestaurantLogo ?? null,
        quartier: ownRestaurantDistrict ?? null,
        adresse: ownRestaurantAddress ?? null,
        repere: ownRestaurantLandmark ?? null,
        ouvert: ownRestaurantOpen ?? false,
        mobile_money_fournisseur: null,
        mobile_money_numero: null,
      });
      setMenuError("");
      setMenuLoading(true);
      void loadMenu({ data: { code, restaurantId: ownRestaurantId } })
        .then(setMenu)
        .catch((error) => {
          setMenu({ categories: [], dishes: [] });
          setMenuError(error instanceof Error ? error.message : "Menu indisponible");
        })
        .finally(() => setMenuLoading(false));
      return;
    }
    setLoadError("");
    setShowcaseLoading(true);
    setRestaurants([]);
    setShowcaseDishes([]);
    let active = true;
    void loadShowcase({ data: code ? { code } : {} })
      .then((showcase) => {
        if (!active) return;
        setRestaurants(showcase.restaurants);
        setShowcaseDishes(showcase.dishes);
      })
      .catch((error) => {
        if (active) setLoadError(error instanceof Error ? error.message : "Restaurants indisponibles");
      })
      .finally(() => { if (active) setShowcaseLoading(false); });
    return () => { active = false; };
  }, [
    code,
    loadMenu,
    loadShowcase,
    ownRestaurantMode,
    ownRestaurantId,
    ownRestaurantName,
    ownRestaurantDescription,
    ownRestaurantLogo,
    ownRestaurantDistrict,
    ownRestaurantAddress,
    ownRestaurantLandmark,
    ownRestaurantOpen,
  ]);
  useEffect(() => {
    const refreshDishReviews = (event: Event) => {
      const restaurantId = (event as CustomEvent<{ restaurantId?: string }>).detail?.restaurantId;
      if (!restaurantId) return;
      if (selected?.id === restaurantId) {
        void loadMenu({ data: { code, restaurantId } }).then(setMenu).catch(() => {});
      }
      if (code && !ownRestaurantMode) {
        void loadShowcase({ data: { code } })
          .then((showcase) => setShowcaseDishes(showcase.dishes))
          .catch(() => {});
      }
    };
    window.addEventListener("vivis:restaurant-dish-stats-updated", refreshDishReviews);
    return () => window.removeEventListener("vivis:restaurant-dish-stats-updated", refreshDishReviews);
  }, [code, loadMenu, loadShowcase, ownRestaurantMode, selected?.id]);
  const loadSelectedRestaurant = async (restaurant: RestaurantSummary, reorderItems?: RestaurantReorderRequest["items"], nextFocusedDishId?: string) => {
    setSelected(restaurant);
    setMenuDishSearch("");
    setFocusedDishId(nextFocusedDishId ?? null);
    setCart({});
    setCartRestaurantId(null);
    setSelectedOptions({});
    setCheckoutOpen(false);
    setActiveMenuFamilyId("all");
    setPaymentTiming("livraison");
    setPaymentReference("");
    setMenuError("");
    setMenu({ categories: [], dishes: [] });
    setMenuLoading(true);
    try {
      const nextMenu = await loadMenu({ data: { code, restaurantId: restaurant.id } });
      setMenu(nextMenu);
      if (nextFocusedDishId && !nextMenu.dishes.some((dish) => dish.id === nextFocusedDishId)) {
        setFocusedDishId(null);
        toast.error("Ce plat n’est plus disponible dans le menu de ce restaurant.");
      }
      if (reorderItems) {
        const availableDishes = new Set(nextMenu.dishes.filter((dish) => dish.disponible).map((dish) => dish.id));
        const nextCart: Record<string, number> = {};
        for (const item of reorderItems) {
          if (availableDishes.has(item.dishId)) nextCart[item.dishId] = (nextCart[item.dishId] ?? 0) + item.quantity;
        }
        const missingCount = reorderItems.filter((item) => !availableDishes.has(item.dishId)).length;
        setCart(nextCart);
        if (Object.keys(nextCart).length === 0) {
          toast.error("Aucun plat de cette commande n’est actuellement disponible dans le menu.");
        } else if (missingCount > 0 || reorderItems.some((item) => (item.optionsPrice ?? 0) > 0)) {
          toast.info("Panier préparé. Vérifiez les plats disponibles et les suppléments avant de confirmer.");
        } else {
          toast.success("Vos plats ont été ajoutés au panier. Vérifiez votre commande avant de confirmer.");
        }
      }
    }
    catch (error) {
      setMenu({ categories: [], dishes: [] });
      setMenuError(error instanceof Error ? error.message : "Menu indisponible");
    } finally { setMenuLoading(false); }
  };
  const choose = async (restaurant: RestaurantSummary, reorderItems?: RestaurantReorderRequest["items"], nextFocusedDishId?: string) => {
    if (cartItemCount > 0 && (Boolean(reorderItems) || selected?.id !== restaurant.id)) {
      setPendingCartNavigation({ kind: "restaurant", restaurant, ...(reorderItems ? { reorderItems } : {}), ...(nextFocusedDishId ? { focusedDishId: nextFocusedDishId } : {}) });
      return;
    }
    await loadSelectedRestaurant(restaurant, reorderItems, nextFocusedDishId);
  };
  const confirmCartNavigation = () => {
    const pending = pendingCartNavigation;
    if (!pending) return;
    setPendingCartNavigation(null);
    setCheckoutOpen(false);
    setCart({});
    setCartRestaurantId(null);
    setSelectedOptions({});
    clearRestaurantCart();
    if (pending.kind === "browse") {
      setSelected(null);
      setMenuDishSearch("");
      setFocusedDishId(null);
      setMenu({ categories: [], dishes: [] });
      setMenuError("");
      return;
    }
    void loadSelectedRestaurant(pending.restaurant, pending.reorderItems, pending.focusedDishId);
  };
  useEffect(() => {
    if (!cartHydrated || ownRestaurantMode || !cartRestaurantId || selected || showcaseLoading) return;
    if (restoredCartRestaurantRef.current === cartRestaurantId) return;
    const restaurant = restaurants.find((item) => item.id === cartRestaurantId);
    if (!restaurant) {
      if (!loadError) setLoadError("Le restaurant du panier n’est pas disponible. Votre panier reste conservé sur cet appareil.");
      return;
    }

    restoredCartRestaurantRef.current = cartRestaurantId;
    setSelected(restaurant);
    setActiveMenuFamilyId("all");
    setMenuError("");
    setMenuLoading(true);
    void loadMenu({ data: { code, restaurantId: restaurant.id } })
      .then((nextMenu) => {
        setMenu(nextMenu);
        const availableDishIds = new Set(nextMenu.dishes.filter((dish) => dish.disponible).map((dish) => dish.id));
        const availableQuantities = Object.fromEntries(Object.entries(cart).filter(([dishId]) => availableDishIds.has(dishId)));
        const removedDishCount = Object.keys(cart).length - Object.keys(availableQuantities).length;
        setCart(availableQuantities);
        const availableOptionsByDish = new Map(nextMenu.dishes.map((dish) => [dish.id, new Set(dish.options.map((option) => option.id))]));
        setSelectedOptions((current) => Object.fromEntries(Object.entries(current)
          .filter(([dishId]) => availableDishIds.has(dishId))
          .map(([dishId, optionIds]) => [dishId, optionIds.filter((optionId) => availableOptionsByDish.get(dishId)?.has(optionId))])));
        if (removedDishCount > 0) toast.info("Le menu a changé. Les plats indisponibles ont été retirés du panier.");
        if (Object.keys(availableQuantities).length === 0) toast.info("Les plats de ce panier ne sont plus disponibles.");
      })
      .catch((error) => {
        setMenu({ categories: [], dishes: [] });
        setMenuError(error instanceof Error ? error.message : "Impossible de restaurer le menu du panier.");
      })
      .finally(() => setMenuLoading(false));
  }, [cart, cartHydrated, cartRestaurantId, code, loadError, loadMenu, ownRestaurantMode, restaurants, selected, showcaseLoading]);
  useEffect(() => {
    if (!cartHydrated || ownRestaurantMode) return;
    if (cartItemCount === 0) {
      clearRestaurantCart();
      if (cartRestaurantId) setCartRestaurantId(null);
      return;
    }
    const restaurantId = selected?.id ?? cartRestaurantId;
    if (!restaurantId) return;
    writeRestaurantCart({ restaurantId, quantities: cart, optionIds: selectedOptions });
  }, [cart, cartHydrated, cartItemCount, cartRestaurantId, ownRestaurantMode, selected?.id, selectedOptions]);
  useEffect(() => {
    if (!reorderRequest || ownRestaurantMode || showcaseLoading || handledReorderRef.current === String(reorderRequest.requestId)) return;
    handledReorderRef.current = String(reorderRequest.requestId);
    const restaurant = restaurants.find((item) => item.id === reorderRequest.restaurantId);
    onReorderHandled?.();
    if (!restaurant) {
      toast.error("Ce restaurant n’est pas disponible actuellement.");
      return;
    }
    void choose(restaurant, reorderRequest.items);
  }, [choose, onReorderHandled, ownRestaurantMode, reorderRequest, restaurants, showcaseLoading]);
  const total = menu.dishes.reduce((sum, dish) => {
    const optionTotal = dish.options
      .filter((option) => (selectedOptions[dish.id] ?? []).includes(option.id))
      .reduce((price, option) => price + option.prix_additionnel, 0);
    return sum + (getRestaurantDishPrice(dish) + optionTotal) * (cart[dish.id] || 0);
  }, 0);
  const cartDishes = menu.dishes.filter((dish) => (cart[dish.id] ?? 0) > 0);
  useEffect(() => {
    if (cartItemCount === 0) setCheckoutOpen(false);
  }, [cartItemCount]);
  const cartNavigationDialog = (
    <Dialog open={Boolean(pendingCartNavigation)} onOpenChange={(open) => { if (!open) setPendingCartNavigation(null); }}>
      <DialogContent className="w-[calc(100%-2rem)] max-w-md rounded-3xl p-5 sm:p-6">
        <DialogTitle>Remplacer le panier ?</DialogTitle>
        <DialogDescription className="leading-relaxed">
          {pendingCartNavigation?.kind === "browse"
            ? "Revenir à la liste supprimera les plats de ce panier."
            : "Ce panier appartient à un autre restaurant. Le vider vous permettra de commencer un nouveau panier."}
        </DialogDescription>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Button variant="outline" className="min-h-11" onClick={() => setPendingCartNavigation(null)}>Garder le panier</Button>
          <Button className="min-h-11" onClick={confirmCartNavigation}>Vider et continuer</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
  const cartFloatingBar = cartItemCount > 0 ? (
    <button
      type="button"
      onClick={() => { if (selected && !menuLoading && !menuError) setCheckoutOpen(true); }}
      disabled={!selected || menuLoading || Boolean(menuError)}
      aria-label={selected && !menuLoading && !menuError
        ? `${cartItemCount} article${cartItemCount > 1 ? "s" : ""}, sous-total ${fcfa(total)} hors livraison. Voir le panier.`
        : `${cartItemCount} article${cartItemCount > 1 ? "s" : ""} dans le panier, menu en cours de chargement.`}
      className={`motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-4 duration-300 fixed inset-x-3 z-40 mx-auto flex min-h-[4.25rem] max-w-xl items-center justify-between gap-3 rounded-2xl bg-primary px-4 py-2.5 text-left text-primary-foreground shadow-xl ring-1 ring-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-90 sm:inset-x-4 sm:px-5 ${code ? "bottom-[calc(6.25rem+env(safe-area-inset-bottom))]" : "bottom-[calc(1rem+env(safe-area-inset-bottom))]"}`}
    >
      <span className="min-w-0">
        <span className="block truncate text-sm font-bold sm:text-base">
          {cartItemCount} article{cartItemCount > 1 ? "s" : ""} · {selected && !menuLoading && !menuError ? fcfa(total) : menuLoading ? "Chargement du panier…" : "Panier sauvegardé"}
        </span>
        <span className="block text-[11px] font-medium text-primary-foreground/85 sm:text-xs">
          {selected && !menuLoading && !menuError ? "Sous-total des plats · hors livraison" : "Votre sélection est conservée sur cet appareil"}
        </span>
      </span>
      <span className="shrink-0 rounded-full bg-background px-3 py-2 text-xs font-bold text-primary sm:px-4 sm:text-sm">
        Voir le panier <span aria-hidden="true">→</span>
      </span>
    </button>
  ) : null;
  const matchingDeliveryNeighborhood = deliveryNeighborhoods.find(
    (entry) => normalizeNeighborhood(entry.quartier) === normalizeNeighborhood(neighborhood),
  ) ?? null;
  const currentDeliveryQuoteKey = [
    selected?.id ?? "",
    matchingDeliveryNeighborhood?.quartier ?? "",
    position ? `${position.lat},${position.lng}` : "no-gps",
    deliveryAtNight ? "night" : "day",
  ].join("|");
  const deliveryQuoteMatches = Boolean(deliveryQuote && matchingDeliveryNeighborhood
    && normalizeNeighborhood(deliveryQuote.quartier) === normalizeNeighborhood(matchingDeliveryNeighborhood.quartier)
    && deliveryQuoteKey === currentDeliveryQuoteKey
    && deliveryQuote.night === deliveryAtNight
    && deliveryQuote.difficultAccess === (matchingDeliveryNeighborhood.accessibility_surcharge > 0));
  useEffect(() => {
    setDeliveryQuote(null);
    setDeliveryQuoteKey("");
    setDeliveryQuoteError("");
    if (!code || !selected || !matchingDeliveryNeighborhood) {
      setDeliveryQuoteBusy(false);
      return;
    }
    let active = true;
    const requestKey = currentDeliveryQuoteKey;
    const timer = window.setTimeout(() => {
      setDeliveryQuoteBusy(true);
      void quoteDelivery({ data: {
        code,
        restaurantId: selected.id,
        quartier: matchingDeliveryNeighborhood.quartier,
        lat: position?.lat ?? null,
        lng: position?.lng ?? null,
      } }).then((quote) => {
        if (active) {
          setDeliveryQuote(quote);
          setDeliveryQuoteKey(requestKey);
        }
      }).catch((reason) => {
        if (active) setDeliveryQuoteError(reason instanceof Error ? reason.message : "Calcul du tarif impossible.");
      }).finally(() => { if (active) setDeliveryQuoteBusy(false); });
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [code, currentDeliveryQuoteKey, matchingDeliveryNeighborhood, position?.lat, position?.lng, quoteDelivery, selected]);
  const delivery = ownRestaurantMode
    ? deliveryQuoteMatches ? deliveryQuote!.fee : customDeliveryFee === ""
      ? deliveryFeeChoice
      : Number(customDeliveryFee)
    : deliveryQuoteMatches ? deliveryQuote!.fee : deliveryFee(total, DEFAULT_TIERS);
  const deliveryFeeInvalid =
    ownRestaurantMode &&
    !deliveryQuoteMatches &&
    customDeliveryFee !== "" &&
    (!Number.isInteger(delivery) || delivery < 0 || delivery > 100_000);
  const deliveryQuotePending = deliveryNeighborhoods.length > 0 && (
    !matchingDeliveryNeighborhood || !deliveryQuoteMatches || deliveryQuoteBusy || !!deliveryQuoteError
  );
  const directPaymentMethod = restaurantPaymentMethod(selected?.mobile_money_fournisseur);
  const directPaymentAvailable = Boolean(directPaymentMethod && selected?.mobile_money_numero?.trim());
  const checkoutPhone = phone.replace(/[\s()-]/g, "");
  const checkoutPhoneError = !phone.trim()
    ? "Saisissez le téléphone du client."
    : /^\+225/.test(checkoutPhone) && !/^\+225\d{10}$/.test(checkoutPhone)
      ? "Numéro invalide : 10 chiffres requis après +225."
      : !/^\+[1-9]\d{7,14}$/.test(checkoutPhone)
        ? "Saisissez un numéro international valide, par exemple +225 07 00 00 00 00."
        : "";
  const checkoutValidationIssues: FormValidationIssue[] = [
    ...(!deliveryNeighborhoodsLoaded
      ? [{ id: "checkout-neighborhood", label: "Quartier de livraison", message: "Les quartiers de livraison sont encore en cours de chargement." }]
      : !neighborhood.trim()
      ? [{ id: "checkout-neighborhood", label: "Quartier de livraison", message: "Veuillez préciser votre quartier." }]
      : deliveryNeighborhoods.length > 0 && !matchingDeliveryNeighborhood
        ? [{ id: "checkout-neighborhood", label: "Quartier de livraison", message: "Choisissez un quartier dans la liste desservie." }]
        : []),
    ...(deliveryNeighborhoodLoadError
      ? [{ id: "checkout-neighborhood", label: "Quartier de livraison", message: deliveryNeighborhoodLoadError }]
      : []),
    ...(deliveryNeighborhoods.length > 0 && matchingDeliveryNeighborhood && deliveryQuotePending
      ? [{ id: "checkout-neighborhood", label: "Tarif de livraison", message: deliveryQuoteError || "Attendez le calcul du tarif de livraison." }]
      : []),
    ...(!address.trim()
      ? [{ id: "checkout-landmark", label: "Adresse ou point de repère", message: "Indiquez un point de repère pour la livraison." }]
      : []),
    ...(checkoutPhoneError
      ? [{ id: "checkout-phone", label: "Téléphone du client", message: checkoutPhoneError }]
      : []),
    ...(!ownRestaurantMode && paymentTiming === "livraison" && !deliveryPaymentMethod
      ? [{ id: "checkout-payment-method", label: "Moyen de paiement", message: "Sélectionnez Espèces ou Wave." }]
      : []),
    ...(saveAddressAfterOrder && checkoutAddressIconType === "other" && !checkoutAddressLabel.trim()
      ? [{ id: "checkout-address-label", label: "Nom de l’adresse", message: "Donnez un nom à l’adresse enregistrée." }]
      : []),
    ...(deliveryFeeInvalid
      ? [{ id: "checkout-custom-fee", label: "Frais de livraison", message: "Saisissez un montant entre 0 et 100 000 F." }]
      : []),
  ];
  const checkoutIssueFor = (id: string) => checkoutValidationIssues.find((issue) => issue.id === id);
  const showCheckoutIssue = (id: string) => checkoutAttempted || Boolean(checkoutTouched[id]);
  const featuredDishes = menu.dishes.filter((dish) => dish.mis_en_avant);
  const menuCategoryById = new Map(menu.categories.map((category) => [category.id, category.nom]));
  const categorizedMenuSections: RestaurantMenuSection[] = RESTAURANT_MENU_CATEGORY_GROUPS.flatMap((group) => {
    const sections = group.categories.map((category, index) => ({
      id: `${group.id}-${index}`,
      title: category,
      dishes: menu.dishes.filter((dish) =>
        resolveRestaurantMenuCategory(dish.categorie_id ? menuCategoryById.get(dish.categorie_id) : null) === category,
      ),
    })).filter((section) => section.dishes.length > 0);
    return sections.map((section) => ({
      ...section,
      familyId: group.id,
    }));
  });
  const otherCategorySections: RestaurantMenuSection[] = menu.categories
    .filter((category) => !resolveRestaurantMenuCategory(category.nom))
    .map((category) => ({
      id: category.id,
      title: category.nom,
      dishes: menu.dishes.filter((dish) => dish.categorie_id === category.id),
    }))
    .filter((section) => section.dishes.length > 0);
  const uncategorizedDishes = menu.dishes.filter((dish) =>
    !dish.categorie_id || !menu.categories.some((category) => category.id === dish.categorie_id),
  );
  const customCategoryTabs: RestaurantMenuFamily[] = otherCategorySections.map((section) => ({
    id: `custom:${section.id}`,
    title: section.title,
    icon: UtensilsCrossed,
    sections: [{ ...section, familyId: `custom:${section.id}` }],
  }));
  const uncategorizedTab: RestaurantMenuFamily[] = uncategorizedDishes.length > 0 ? [{
    id: "uncategorized",
    title: menu.categories.length === 0 ? "Au menu" : "Sans catégorie",
    icon: UtensilsCrossed,
    sections: [{
      id: "uncategorized",
      title: menu.categories.length === 0 ? "Au menu" : "Sans catégorie",
      dishes: uncategorizedDishes,
      familyId: "uncategorized",
    }],
  }] : [];
  const allMenuSections: RestaurantMenuSection[] = [
    ...categorizedMenuSections.map((section) => ({ ...section, familyId: "all" })),
    ...otherCategorySections.map((section) => ({ ...section, familyId: "all" })),
    ...(uncategorizedTab[0]?.sections ?? []).map((section) => ({ ...section, familyId: "all" })),
  ];
  const menuFamilyTabs: RestaurantMenuFamily[] = [
    { id: "all", title: "Toutes", icon: UtensilsCrossed, sections: allMenuSections },
    ...RESTAURANT_MENU_CATEGORY_GROUPS.map((group) => ({
      id: group.id,
      title: group.title,
      icon: group.icon,
      sections: categorizedMenuSections.filter((section) => section.familyId === group.id),
    })),
    ...customCategoryTabs,
    ...uncategorizedTab,
  ];
  const activeMenuFamily = menuFamilyTabs.find((group) => group.id === activeMenuFamilyId)
    ?? menuFamilyTabs.find((group) => group.sections.length > 0)
    ?? menuFamilyTabs[0]
    ?? null;
  const initialCategorySections = (activeMenuFamily?.sections ?? [])
    .map((section) => ({ ...section, dishes: section.dishes.filter((dish) => !dish.mis_en_avant) }))
    .filter((section) => section.dishes.length > 0);
  const focusedMenuDish = focusedDishId
    ? menu.dishes.find((dish) => dish.id === focusedDishId) ?? null
    : null;
  const unfilteredMenuSections: RestaurantMenuSection[] = focusedDishId
    ? allMenuSections
        .map((section) => ({ ...section, dishes: section.dishes.filter((dish) => dish.id === focusedDishId) }))
        .filter((section) => section.dishes.length > 0)
    : activeMenuFamilyId
    ? activeMenuFamily?.sections ?? []
    : [
        ...initialCategorySections,
        ...(featuredDishes.length ? [{ id: "featured", title: "À l’affiche", dishes: featuredDishes }] : []),
      ];
  const menuSections: RestaurantMenuSection[] = normalizedMenuDishSearch
    ? unfilteredMenuSections
        .map((section) => ({
          ...section,
          dishes: section.dishes.filter((dish) => normalizeSearchText([
            dish.nom,
            dish.description,
            dish.ingredients,
            dish.portion,
            menuCategoryById.get(dish.categorie_id ?? ""),
          ].filter(Boolean).join(" ")).includes(normalizedMenuDishSearch)),
        }))
        .filter((section) => section.dishes.length > 0)
    : unfilteredMenuSections;
  useEffect(() => {
    if (!selected || !focusedDishId || menuLoading || !focusedMenuDish) return;
    const frame = window.requestAnimationFrame(() => {
      focusedDishCardRef.current?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "center",
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [focusedDishId, focusedMenuDish, menuLoading, selected?.id]);
  useEffect(() => {
    setDishDetailsOpenId(focusedDishId);
  }, [focusedDishId, selected?.id]);
  const promotionalShowcaseDishes = showcaseDishes.filter((dish) => {
    const price = getRestaurantDishPrice(dish);
    return dish.prix > 0 && price < dish.prix;
  });
  const normalizedDishSearch = normalizeSearchText(dishSearch.trim());
  const matchesDishSearch = (dish: RestaurantShowcaseDish) => {
    const searchableText = normalizeSearchText([dish.nom, dish.description, dish.ingredients, dish.restaurantName, dish.categoryName].filter(Boolean).join(" "));
    return searchableText.includes(normalizedDishSearch);
  };
  const searchResults = normalizedDishSearch ? showcaseDishes.filter(matchesDishSearch) : [];
  const restaurantSearchResults = normalizedDishSearch
    ? restaurants.filter((restaurant) => normalizeSearchText([restaurant.nom, restaurant.description, restaurant.quartier].filter(Boolean).join(" ")).includes(normalizedDishSearch))
    : [];
  const categoryShowcaseDishes = showcaseDishes.filter((dish) => {
    if (normalizedDishSearch) return matchesDishSearch(dish);
    return matchesClientDishCategory(dish, browseCategory);
  });
  const promotionalDishIds = new Set(promotionalShowcaseDishes.map((dish) => dish.id));
  const categoryPromotionalDishes = categoryShowcaseDishes.filter((dish) => promotionalDishIds.has(dish.id));
  const bannerDish = categoryPromotionalDishes[0]
    ?? categoryShowcaseDishes.find((dish) => dish.mis_en_avant)
    ?? categoryShowcaseDishes[0]
    ?? null;
  const bannerDiscount = bannerDish && bannerDish.prix > 0
    ? Math.round(((bannerDish.prix - getRestaurantDishPrice(bannerDish)) / bannerDish.prix) * 100)
    : 0;
  const visibleShowcaseDishes = [
    ...categoryPromotionalDishes,
    ...categoryShowcaseDishes.filter((dish) => !promotionalDishIds.has(dish.id)),
  ];
  useEffect(() => {
    const rail = showcaseRail.current;
    if (!rail || !code || ownRestaurantMode || selected || showcaseLoading || visibleShowcaseDishes.length < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let pauseUntil = 0;
    const pauseBriefly = () => { pauseUntil = Date.now() + 5000; };
    const pauseForKeyboard = () => { pauseUntil = Number.POSITIVE_INFINITY; };
    const resumeAfterKeyboard = () => { pauseUntil = Date.now() + 5000; };
    const advance = () => {
      if (document.hidden || Date.now() < pauseUntil) return;
      const firstCard = rail.firstElementChild as HTMLElement | null;
      const maxScrollLeft = rail.scrollWidth - rail.clientWidth;
      if (!firstCard || maxScrollLeft <= 1) return;

      if (rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 2) {
        rail.scrollTo({ left: 0, behavior: "smooth" });
        return;
      }

      const gap = Number.parseFloat(window.getComputedStyle(rail).columnGap) || 0;
      const step = firstCard.getBoundingClientRect().width + gap;
      rail.scrollBy({ left: Math.min(step, maxScrollLeft - rail.scrollLeft), behavior: "smooth" });
    };

    const intervalId = window.setInterval(advance, 4000);
    rail.addEventListener("pointerdown", pauseBriefly);
    rail.addEventListener("wheel", pauseBriefly, { passive: true });
    rail.addEventListener("touchstart", pauseBriefly, { passive: true });
    rail.addEventListener("focusin", pauseForKeyboard);
    rail.addEventListener("focusout", resumeAfterKeyboard);
    return () => {
      window.clearInterval(intervalId);
      rail.removeEventListener("pointerdown", pauseBriefly);
      rail.removeEventListener("wheel", pauseBriefly);
      rail.removeEventListener("touchstart", pauseBriefly);
      rail.removeEventListener("focusin", pauseForKeyboard);
      rail.removeEventListener("focusout", resumeAfterKeyboard);
    };
  }, [browseCategory, code, ownRestaurantMode, selected, showcaseLoading, visibleShowcaseDishes.length]);
  const locateDeliveryAddress = () => {
    if (!navigator.geolocation) {
      setPositionMessage("Le GPS n'est pas disponible sur ce téléphone.");
      return;
    }
    setPositionMessage("Recherche de votre position…");
    navigator.geolocation.getCurrentPosition(
      (result) => {
        const coordinates = { lat: result.coords.latitude, lng: result.coords.longitude };
        setDeliveryCoordinate(coordinates);
      },
      () => setPositionMessage("Position refusée. Autorisez le GPS ou saisissez l'adresse."),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 },
    );
  };
  const setDeliveryCoordinate = (coordinate: MapCoordinate) => {
    setPosition(coordinate);
    setSelectedSavedAddressId(null);
    setPositionMessage("Position sélectionnée. Recherche du quartier…");
    void reverseGeocodeKorhogo(coordinate)
      .then((result) => {
        const nearbyQuarter = nearestAddressLabel(result);
        const matchingQuarter = nearbyQuarter
          ? deliveryNeighborhoods.find((item) => normalizeNeighborhood(item.quartier) === normalizeNeighborhood(nearbyQuarter))
          : undefined;
        if (matchingQuarter) {
          setNeighborhood(matchingQuarter.quartier);
          setPositionMessage(`Position enregistrée près de ${matchingQuarter.quartier}. Vérifiez le point de repère.`);
        } else {
          setPositionMessage(nearbyQuarter
            ? `Position reconnue près de ${nearbyQuarter}. Choisissez le quartier tarifé correspondant.`
            : "Position GPS récupérée. Choisissez le quartier pour calculer les frais.");
        }
      })
      .catch(() => setPositionMessage("Position GPS récupérée. Choisissez le quartier pour calculer les frais."));
  };
  const submit = async () => {
    if (!code) {
      toast.error("Connectez-vous pour commander.");
      return;
    }
    setCheckoutAttempted(true);
    if (checkoutValidationIssues.length > 0) {
      focusFirstInvalidField(checkoutValidationIssues);
      return;
    }
    const deliveryAddress = composeDeliveryAddress(neighborhood, address);
    if (!selected || !deliveryAddress || total <= 0) return;
    if (!selected.ouvert) {
      toast.error("Ce restaurant est fermé");
      return;
    }
    if (unavailableCartCount > 0) {
      toast.error("Retirez du panier les plats actuellement indisponibles.");
      return;
    }
    if (!ownRestaurantMode && paymentTiming === "prepayes") {
      if (!directPaymentAvailable || !directPaymentMethod) {
        toast.error("Le restaurant n'a pas configuré de paiement mobile direct");
        return;
      }
    }
    const requestData = {
      code,
      restaurantId: selected.id,
      address: deliveryAddress,
      deliveryAddressLabel: savedAddresses.find((item) => item.id === selectedSavedAddressId)?.label
        ?? (ownRestaurantMode ? "Adresse de livraison" : checkoutAddressIconType === "home" ? "Maison" : checkoutAddressIconType === "work" ? "Bureau" : checkoutAddressLabel.trim() || "Autre adresse"),
      deliveryNeighborhood: matchingDeliveryNeighborhood?.quartier ?? neighborhood.trim(),
      deliveryLandmark: address.trim(),
      deliveryContact: phone,
      paiementMode: ownRestaurantMode ? "livraison" as const : paymentTiming,
      paymentMethod: ownRestaurantMode
        ? "especes" as const
        : paymentTiming === "prepayes"
          ? directPaymentMethod ?? "wave" as const
          : deliveryPaymentMethod ?? "especes",
      ...(paymentTiming === "prepayes" && !ownRestaurantMode && paymentReference.trim()
        ? { paymentReference: paymentReference.trim() }
        : {}),
      ...(matchingDeliveryNeighborhood && deliveryQuoteMatches ? {
        deliveryPricing: { quartier: matchingDeliveryNeighborhood.quartier },
      } : ownRestaurantMode ? { deliveryFee: delivery } : {}),
      lat: position?.lat ?? null,
      lng: position?.lng ?? null,
      lines: menu.dishes.filter((dish) => cart[dish.id]).map((dish) => ({
        platId: dish.id, quantity: cart[dish.id], optionIds: selectedOptions[dish.id] ?? [], note: "",
      })),
    };
    const signature = JSON.stringify(requestData);
    const requestKey = orderRequestKey.current?.signature === signature
      ? orderRequestKey.current.key
      : createClientRequestKey();
    orderRequestKey.current = { signature, key: requestKey };
    setBusy(true);
    try {
      await create({ data: { ...requestData, requestKey } });
      if (saveAddressAfterOrder && !ownRestaurantMode) {
        try {
          const savedAddress = await saveClientAddressForCheckout({ data: {
            code,
            iconType: checkoutAddressIconType,
            label: checkoutAddressIconType === "home" ? "Maison" : checkoutAddressIconType === "work" ? "Bureau" : checkoutAddressLabel.trim(),
            neighborhood: neighborhood.trim(),
            landmark: address.trim(),
            latitude: position?.lat ?? null,
            longitude: position?.lng ?? null,
            isDefault: savedAddresses.length === 0,
          } });
          setSavedAddresses((current) => [savedAddress, ...current.filter((item) => item.id !== savedAddress.id)]);
          setSelectedSavedAddressId(savedAddress.id);
        } catch {
          toast.warning("Commande envoyée, mais l’adresse n’a pas pu être enregistrée.");
        }
      }
      clearRestaurantCart();
      setCart({});
      setCartRestaurantId(null);
      setSelectedOptions({});
      setPaymentReference("");
      setSaveAddressAfterOrder(false);
      orderRequestKey.current = null;
      setCheckoutOpen(false);
      toast.success("Commande restaurant envoyée");
      done();
    } catch (error) { toast.error(error instanceof Error ? error.message : "Commande impossible"); }
    finally { setBusy(false); }
  };
  if (code && !ownRestaurantMode && !selected) {
    const bannerPromotion = bannerDiscount > 0;
    const categoryLabel = CLIENT_DISH_CATEGORIES.find((category) => category.id === browseCategory)?.label ?? "Plats";
    const dishSectionTitle = normalizedDishSearch
      ? "Résultats de recherche"
      : browseCategory === "all"
      ? promotionalShowcaseDishes.length > 0 ? "Offres et plats du moment" : "Plats à découvrir"
      : categoryLabel;
    const openRestaurant = (restaurantId: string) => {
      const restaurant = restaurants.find((row) => row.id === restaurantId);
      if (restaurant) void choose(restaurant);
    };
    const openDish = (dish: RestaurantShowcaseDish) => {
      const restaurant = restaurants.find((row) => row.id === dish.restaurantId);
      if (!restaurant) {
        toast.error("Ce restaurant n’est plus disponible. Actualisez la page puis réessayez.");
        return;
      }
      setDishSearch("");
      void choose(restaurant, undefined, dish.id);
    };

    return (
      <>
      <div role="region" aria-label="Découvrir les restaurants et leurs plats" className="space-y-6 pb-[calc(7rem+env(safe-area-inset-bottom))]">
        {loadError && <p role="alert" className="rounded-2xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{loadError}</p>}

        <div role="search" className="relative">
          <Search aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            aria-label="Rechercher un plat ou un restaurant"
            aria-controls={normalizedDishSearch ? "client-dish-search-results" : undefined}
            aria-expanded={Boolean(normalizedDishSearch)}
            placeholder="Rechercher un plat ou un restaurant"
            value={dishSearch}
            onChange={(event) => {
              setDishSearch(event.target.value);
              if (event.target.value.trim()) setBrowseCategory("all");
            }}
            className="h-12 w-full rounded-2xl border border-border/70 bg-card pl-12 pr-12 text-sm shadow-sm outline-none transition placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-primary"
          />
          {dishSearch && (
            <button
              type="button"
              aria-label="Effacer la recherche"
              onClick={() => setDishSearch("")}
              className="absolute right-2 top-1/2 flex size-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          )}
          {normalizedDishSearch && (
            <div id="client-dish-search-results" role="region" aria-label="Résultats de recherche" className="absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-2xl border border-border bg-card p-2 shadow-lg">
              {showcaseLoading ? (
                <p role="status" className="px-3 py-4 text-sm text-muted-foreground">Recherche des plats…</p>
              ) : searchResults.length === 0 && restaurantSearchResults.length === 0 ? (
                <p aria-live="polite" className="px-3 py-4 text-sm text-muted-foreground">Aucun résultat pour « {dishSearch.trim()} ».</p>
              ) : (
                <>
                  <ul role="listbox" aria-label="Restaurants et plats correspondants" className="max-h-80 overflow-y-auto">
                    {restaurantSearchResults.length > 0 && <li role="presentation" className="px-3 pb-1 pt-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">Restaurants</li>}
                    {restaurantSearchResults.slice(0, 5).map((restaurant) => (
                      <li key={`restaurant-${restaurant.id}`} role="presentation">
                        <button
                          type="button"
                          role="option"
                          aria-selected="false"
                          onClick={() => {
                            setDishSearch("");
                            openRestaurant(restaurant.id);
                          }}
                          className="flex w-full cursor-pointer items-center gap-3 rounded-xl p-2 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted">
                            {restaurant.logo_url ? <ResponsiveStorageImage src={restaurant.logo_url} alt="" loading="lazy" decoding="async" sizes="56px" className="size-full object-cover" /> : <UtensilsCrossed aria-hidden="true" className="size-5 text-muted-foreground" />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-bold text-foreground">{restaurant.nom}</span>
                            <span className="block truncate text-xs text-muted-foreground">Restaurant{restaurant.quartier ? ` · ${restaurant.quartier}` : ""}</span>
                          </span>
                          <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                        </button>
                      </li>
                    ))}
                    {searchResults.length > 0 && <li role="presentation" className="px-3 pb-1 pt-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">Plats</li>}
                    {searchResults.slice(0, 5).map((dish) => (
                      <li key={`dish-${dish.id}`} role="presentation">
                        <button
                          type="button"
                          role="option"
                          aria-selected="false"
                          onClick={() => {
                            openDish(dish);
                          }}
                          className="flex w-full cursor-pointer items-center gap-3 rounded-xl p-2 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted">
                            {dish.photo_url ? <ResponsiveStorageImage src={dish.photo_url} alt="" loading="lazy" decoding="async" sizes="56px" className="size-full object-cover" /> : <UtensilsCrossed aria-hidden="true" className="size-5 text-muted-foreground" />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-bold text-foreground">{dish.nom}</span>
                            <span className="block truncate text-xs text-muted-foreground">{dish.restaurantName}{dish.categoryName ? ` · ${dish.categoryName}` : ""}</span>
                          </span>
                          <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                        </button>
                      </li>
                    ))}
                  </ul>
                  {(searchResults.length > 5 || restaurantSearchResults.length > 5) && <p className="px-3 pb-2 pt-1 text-xs text-muted-foreground">Affinez votre recherche pour voir plus de résultats.</p>}
                </>
              )}
            </div>
          )}
        </div>

        <section aria-labelledby="client-offers-title" className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 id="client-offers-title" className="text-lg font-extrabold">
              {categoryPromotionalDishes.length > 0 ? "Offres spéciales" : "À découvrir"}
            </h2>
            {showcaseDishes.length > 0 && (
              <button type="button" onClick={() => setBrowseCategory("all")} className="cursor-pointer rounded-lg px-2 py-1 text-xs font-bold text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                Voir tout
              </button>
            )}
          </div>
          {showcaseLoading ? (
            <div role="status" aria-label="Chargement des plats" className="h-36 motion-safe:animate-pulse rounded-3xl bg-muted"><span className="sr-only">Chargement des plats…</span></div>
          ) : bannerDish ? (
            <div className="client-featured-banner relative isolate min-h-40 overflow-hidden rounded-3xl bg-primary text-white shadow-soft sm:min-h-44">
              {bannerDish.photo_url && <ResponsiveStorageImage src={bannerDish.photo_url} alt="" loading="eager" decoding="async" fetchPriority="high" sizes="(max-width: 640px) 50vw, 500px" className="absolute inset-y-0 right-0 z-[1] h-full w-1/2 object-cover sm:w-[54%]" />}
              <span aria-hidden="true" className="absolute inset-0 z-0 bg-gradient-to-r from-black/45 via-black/25 to-transparent" />
              <div className="relative z-10 flex min-h-40 max-w-[80%] flex-col items-start justify-center p-4 sm:min-h-44 sm:max-w-[72%] sm:p-5">
                <p className="rounded-full bg-black/20 px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-[0.16em] text-white">
                  {bannerPromotion ? "Offre en cours" : bannerDish.mis_en_avant ? "À l’affiche" : "Les bonnes tables de Korhogo"}
                </p>
                <h3 className={`mt-1 text-xl font-black leading-tight text-white drop-shadow-sm sm:text-2xl ${bannerPromotion ? "promotion-banner-discount" : ""}`}>
                  {bannerPromotion ? `${bannerDiscount} % de réduction` : "Les saveurs de Korhogo"}
                </h3>
                <p className="mt-1 line-clamp-2 text-xs font-semibold leading-relaxed text-white sm:text-sm">
                  {bannerDish.nom} · {bannerDish.restaurantName}
                </p>
                <button type="button" onClick={() => openRestaurant(bannerDish.restaurantId)} className="mt-3 inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-full bg-background px-4 py-2 text-sm font-bold text-foreground shadow-sm transition-colors hover:bg-background/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-background">
                  Voir le menu <ChevronRight className="size-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-3xl border bg-card p-5 text-sm text-muted-foreground">
              {loadError ? "Les menus ne sont pas disponibles pour le moment." : showcaseDishes.length === 0 ? "Les menus des restaurants apparaîtront ici dès leur publication." : normalizedDishSearch ? `Aucun résultat pour « ${dishSearch.trim()} ».` : `Aucun plat dans la catégorie « ${categoryLabel} » pour le moment.`}
            </div>
          )}
        </section>

        <section aria-label="Catégories de plats" className="rounded-2xl border border-border/70 bg-card p-2 text-foreground shadow-sm">
          <div id="client-dish-categories" className="restaurant-dish-rail client-category-rail flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
            {CLIENT_DISH_CATEGORIES.map((category) => {
              const active = browseCategory === category.id;
              const Icon = category.icon;
              return (
                <button
                  key={category.id}
                  type="button"
                  aria-pressed={active}
                  aria-label={`Afficher les plats : ${category.label}`}
                  onClick={() => setBrowseCategory(category.id)}
                  className={`group flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full border px-3 text-center text-xs font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:px-4 sm:text-sm ${active ? "border-primary bg-primary text-primary-foreground shadow-sm" : "border-border bg-background text-foreground hover:border-primary/40 hover:bg-muted"}`}
                >
                  <Icon aria-hidden="true" className={`size-4 shrink-0 ${active ? "text-primary-foreground" : category.iconColor}`} />
                  <span className="whitespace-nowrap">{category.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section aria-labelledby="client-dishes-title" className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 id="client-dishes-title" className="text-lg font-extrabold">{dishSectionTitle}</h2>
            <span className="sr-only" aria-live="polite">{showcaseLoading ? "Chargement des plats…" : `${visibleShowcaseDishes.length} plat${visibleShowcaseDishes.length > 1 ? "s" : ""} affiché${visibleShowcaseDishes.length > 1 ? "s" : ""} dans ${categoryLabel}.`}</span>
            {browseCategory !== "all" && (
              <button type="button" onClick={() => setBrowseCategory("all")} className="cursor-pointer rounded-lg px-2 py-1 text-xs font-bold text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">Voir tout</button>
            )}
          </div>
          {showcaseLoading ? (
            <div role="status" aria-label="Chargement des plats" className="h-64 motion-safe:animate-pulse rounded-3xl bg-muted"><span className="sr-only">Chargement des plats…</span></div>
          ) : visibleShowcaseDishes.length === 0 ? (
            <p className="rounded-2xl border bg-card p-4 text-sm text-muted-foreground">
              {showcaseDishes.length === 0 ? "Aucun plat n’est disponible pour le moment." : normalizedDishSearch ? `Aucun résultat pour « ${dishSearch.trim()} ».` : "Aucun plat dans cette catégorie pour le moment."}
            </p>
          ) : (
            <div ref={showcaseRail} role="region" aria-label="Plats en promotion et à l’affiche" className="restaurant-dish-rail showcase-dish-rail -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
              {visibleShowcaseDishes.map((dish) => {
                const price = getRestaurantDishPrice(dish);
                const isPromotion = dish.prix > 0 && price < dish.prix;
                const discount = isPromotion ? Math.round(((dish.prix - price) / dish.prix) * 100) : 0;
                return (
                  <button
                    key={dish.id}
                    type="button"
                    onClick={() => openDish(dish)}
                    aria-label={`Ouvrir le plat ${dish.nom} chez ${dish.restaurantName}`}
                    className="w-[72%] min-w-[205px] max-w-[250px] shrink-0 snap-start cursor-pointer overflow-hidden rounded-3xl border bg-card p-0 text-left shadow-sm transition-shadow duration-200 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <span className="relative block">
                      {dish.photo_url ? (
                        <ResponsiveStorageImage src={dish.photo_url} alt="" loading="lazy" decoding="async" sizes="(max-width: 640px) 88vw, 300px" className="aspect-[5/4] w-full object-cover" />
                      ) : (
                        <span className="flex aspect-[5/4] w-full items-center justify-center bg-secondary text-secondary-foreground">
                          <UtensilsCrossed className="size-8" aria-hidden="true" />
                        </span>
                      )}
                      {(dish.mis_en_avant || isPromotion) && (
                        <span className="absolute left-2 top-2 flex flex-wrap gap-1.5">
                          {dish.mis_en_avant && <span className="rounded-full bg-primary px-2 py-1 text-[10px] font-bold text-primary-foreground">À l’affiche</span>}
                          {isPromotion && <span className="rounded-full bg-rose-600 px-2 py-1 text-[10px] font-bold text-white">−{discount} %</span>}
                        </span>
                      )}
                    </span>
                    <span className="block space-y-2 p-3">
                      <span className="block truncate text-sm font-bold">{dish.nom}</span>
                      <span className="block"><DishRatingSummary dish={dish} /></span>
                      <span className="block truncate text-xs text-muted-foreground">{dish.restaurantName} · {dish.restaurantOpen ? "Ouvert" : "Fermé"}</span>
                      <span className="flex items-center justify-between gap-2 border-t pt-2">
                        <span className="min-w-0">
                          {isPromotion && <span className="block text-[10px] text-muted-foreground line-through">{fcfa(dish.prix)}</span>}
                          <span className="block truncate text-sm font-extrabold text-primary">{fcfa(price)}</span>
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground"><Clock3 className="size-3.5" aria-hidden="true" />{dish.temps_preparation} min</span>
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <RestaurantDirectory restaurants={restaurants} dishes={showcaseDishes} loading={showcaseLoading} error={loadError} onChoose={(restaurant) => void choose(restaurant)} />
      </div>
      {cartFloatingBar}
      {cartNavigationDialog}
      </>
    );
  }
  return (
    <>
    <Card title={ownRestaurantMode ? "Commander dans mon menu" : focusedDishId ? focusedMenuDish?.nom ?? "Plat sélectionné" : code || selected ? "Restaurants à Korhogo" : undefined} expanded={ownRestaurantMode || !code || Boolean(selected)}>
      {loadError && <p role="alert" className="mb-2 text-sm text-destructive">{loadError}</p>}
      {ownRestaurantMode && !ownRestaurantId ? (
        <p className="text-sm text-muted-foreground">Chargement du menu de votre restaurant…</p>
      ) : !selected ? (
        <RestaurantDirectory restaurants={restaurants} dishes={showcaseDishes} loading={showcaseLoading} error={loadError} onChoose={(restaurant) => void choose(restaurant)} />
      ) : (
        <>
          {!ownRestaurantMode && (
            <button
              type="button"
              onClick={() => {
                if (cartItemCount > 0) setPendingCartNavigation({ kind: "browse" });
                else {
                  setSelected(null);
                  setMenuDishSearch("");
                  setFocusedDishId(null);
                  setMenu({ categories: [], dishes: [] });
                  setSelectedOptions({});
                  setCheckoutOpen(false);
                }
              }}
              className="mb-3 min-h-10 rounded-lg pr-2 text-sm font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >← {focusedDishId ? "Retour aux plats" : "Tous les restaurants"}</button>
          )}
          <div className="mb-4 flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              {selected.logo_url ? (
                <ResponsiveStorageImage src={selected.logo_url} alt="" loading="lazy" decoding="async" sizes="48px" className="size-12 shrink-0 rounded-xl object-cover" />
              ) : (
                <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-orange-700">
                  <UtensilsCrossed size={20} aria-hidden="true" />
                </span>
              )}
              <div className="min-w-0">
                <p className="heading-gradient truncate font-bold">{selected.nom}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {selected.quartier || selected.repere || selected.adresse}
                </p>
                {selected.description && (
                  <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                    {selected.description}
                  </p>
                )}
              </div>
            </div>
            <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${selected.ouvert ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}`}>
              {selected.ouvert ? "Ouvert" : "Fermé"}
            </span>
          </div>
          {menuError && <p role="alert" className="mb-2 text-sm text-destructive">{menuError}</p>}
          {menuLoading ? (
            <p role="status" aria-live="polite" className="text-sm text-muted-foreground">Chargement du menu de {selected.nom}…</p>
          ) : menuError ? null : menu.dishes.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun plat disponible dans ce menu pour le moment.</p>
          ) : (
            <div className={cartItemCount > 0 ? `space-y-5 ${code ? "pb-[calc(11rem+env(safe-area-inset-bottom))]" : "pb-[calc(7rem+env(safe-area-inset-bottom))]"}` : "space-y-5"}>
              {focusedDishId && focusedMenuDish && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/20 bg-primary/5 p-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold">Détails du plat</p>
                    <p className="text-xs text-muted-foreground">Le menu complet reste masqué jusqu’à votre choix.</p>
                  </div>
                  <Button type="button" variant="outline" className="min-h-10 shrink-0" onClick={() => setFocusedDishId(null)}>
                    Voir tout le menu
                  </Button>
                </div>
              )}
              {!focusedDishId && (
                <div role="search" className="relative">
                  <Search aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="search"
                    aria-label={`Rechercher un plat dans le menu de ${selected.nom}`}
                    placeholder="Rechercher un plat"
                    value={menuDishSearch}
                    onChange={(event) => {
                      setMenuDishSearch(event.target.value);
                      if (event.target.value.trim()) setActiveMenuFamilyId("all");
                    }}
                    className="h-11 w-full rounded-2xl border border-border/70 bg-card pl-12 pr-12 text-sm shadow-sm outline-none transition placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-primary"
                  />
                  {menuDishSearch && (
                    <button
                      type="button"
                      aria-label="Effacer la recherche dans le menu"
                      onClick={() => setMenuDishSearch("")}
                      className="absolute right-2 top-1/2 flex size-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <X aria-hidden="true" className="size-4" />
                    </button>
                  )}
                </div>
              )}
              {!focusedDishId && menuFamilyTabs.length > 0 && <nav aria-label="Catégories du menu" className="restaurant-dish-rail -mx-4 flex items-center justify-between gap-3 overflow-x-auto px-4 py-2 sm:mx-0 sm:px-0 sm:gap-5">
                {menuFamilyTabs.map((group) => {
                  const active = activeMenuFamily?.id === group.id;
                  return <button
                    key={group.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setActiveMenuFamilyId(group.id)}
                    className="flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-1 py-1 text-left transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <span className={`flex size-8 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 sm:size-9 ${active ? "ring-2 ring-emerald-200" : ""}`}>
                      <group.icon aria-hidden="true" className="size-4 sm:size-[18px]" />
                    </span>
                    <span className="whitespace-nowrap text-sm font-bold tracking-tight text-amber-800 sm:text-base lg:text-lg">
                      {group.title}
                    </span>
                  </button>;
                })}
              </nav>}
              {!focusedDishId && normalizedMenuDishSearch && menuSections.length === 0 && (
                <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
                  Aucun plat ne correspond à « {menuDishSearch.trim()} ».
                </p>
              )}
              {!focusedDishId && !normalizedMenuDishSearch && activeMenuFamily && activeMenuFamily.sections.length === 0 && (
                <p role="status" className="text-sm text-muted-foreground">Aucun plat dans cette catégorie pour le moment.</p>
              )}
              {menuSections.map((section) => (
                <section key={section.id}>
                  <div className="mb-2 flex items-center justify-between">
                    <h4 className="text-base font-bold">{section.title}</h4>
                    {section.dishes.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Voir les plats suivants de ${section.title}`}
                        onClick={() => menuRails.current[section.id]?.scrollBy({ left: 260, behavior: "smooth" })}
                        className="flex size-8 items-center justify-center rounded-full bg-secondary text-secondary-foreground"
                      >
                        <ChevronRight size={18} />
                      </button>
                    )}
                  </div>
                  <div
                    ref={(element) => { menuRails.current[section.id] = element; }}
                    className={focusedDishId ? "mx-auto w-full max-w-2xl pb-2" : "restaurant-dish-rail -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0"}
                  >
                    {section.dishes.map((dish) => {
                      const currentPrice = getRestaurantDishPrice(dish);
                      const promotionActive =
                        dish.prix_promo !== null && currentPrice === dish.prix_promo;
                      const discountPercent = promotionActive
                        ? Math.round(((dish.prix - currentPrice) / dish.prix) * 100)
                        : 0;
                      const detailsOpen = dishDetailsOpenId === dish.id;
                      return (
                        <Dialog key={dish.id} open={detailsOpen} onOpenChange={(open) => setDishDetailsOpenId(open ? dish.id : null)}>
                          <article ref={focusedDishId === dish.id ? focusedDishCardRef : undefined} className={`${focusedDishId ? "w-full max-w-2xl" : "w-[72%] min-w-[205px] max-w-[250px] shrink-0 snap-start"} overflow-hidden rounded-2xl border bg-card shadow-sm`}>
                          <button
                                  type="button"
                                  aria-haspopup="dialog"
                                  aria-expanded={detailsOpen}
                                  aria-label={`Afficher la fiche complète de ${dish.nom}`}
                                  onClick={() => setDishDetailsOpenId(dish.id)}
                                  className="block w-full p-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                                >
                                  <span className="relative block">
                                    {dish.photo_url ? (
                                      <ResponsiveStorageImage src={dish.photo_url} alt="" loading="lazy" decoding="async" sizes="(max-width: 640px) 86vw, 250px" className="aspect-[16/9] w-full object-cover" />
                                    ) : (
                                      <span className="flex aspect-[16/9] items-center justify-center bg-secondary text-secondary-foreground">
                                        <UtensilsCrossed size={32} aria-hidden="true" />
                                      </span>
                                    )}
                                    {(dish.mis_en_avant || promotionActive) && (
                                      <span className="absolute left-2 top-2 flex flex-wrap gap-1.5">
                                        {dish.mis_en_avant && (
                                          <span className="rounded-full bg-amber-300 px-2.5 py-1 text-[11px] font-extrabold text-amber-950">
                                            À l’affiche
                                          </span>
                                        )}
                                        {promotionActive && (
                                          <span className="rounded-full bg-rose-600 px-2.5 py-1 text-[11px] font-extrabold text-white">
                                            -{discountPercent}%
                                          </span>
                                        )}
                                      </span>
                                    )}
                                  </span>
                                  <span className="flex items-start justify-between gap-2 px-2.5 pt-2.5">
                                    <span className="min-w-0">
                                      <span className="block truncate font-bold">{dish.nom}</span>
                                      {!dish.disponible && <span className="mt-1 block rounded-full bg-destructive/10 px-2 py-0.5 text-[11px] font-semibold text-destructive">Indisponible · retirez du panier</span>}
                                    </span>
                                    <span className="shrink-0 text-right">
                                      {promotionActive && (
                                        <span className="block text-[11px] text-muted-foreground line-through">
                                          {fcfa(dish.prix)}
                                        </span>
                                      )}
                                      <span className={`block rounded-full px-2 py-1 text-xs font-extrabold ${promotionActive ? "bg-rose-100 text-rose-700" : "bg-accent/20 text-foreground"}`}>
                                        {fcfa(currentPrice)}
                                      </span>
                                    </span>
                                  </span>
                                  <span className="flex items-center justify-between px-2.5 pb-2.5 pt-1 text-[11px] font-semibold text-primary">
                                    <span>Voir les détails du plat</span>
                                    <ChevronRight aria-hidden="true" className="size-4" />
                                  </span>
                                </button>
                                <div className="space-y-2.5 p-2.5 pt-0">
                                  <RestaurantDishSocialMeta dish={dish} code={code} onLogin={onLogin} allowLike={!ownRestaurantMode} />
                                  <div className="flex items-center justify-between border-t pt-2.5">
                                    <span className="flex items-center gap-1 text-xs text-muted-foreground">
                                      <Clock3 size={14} aria-hidden="true" />
                                      {dish.temps_preparation} min
                                    </span>
                                    <div className="flex items-center gap-2">
                                      <Button
                                        size="sm"
                                        variant="secondary"
                                        aria-label={`Retirer un ${dish.nom}`}
                                        onClick={() =>
                                          setCart((current) => ({
                                            ...current,
                                            [dish.id]: Math.max(0, (current[dish.id] || 0) - 1),
                                          }))
                                        }
                                      >
                                        -
                                      </Button>
                                      <b aria-label={`Quantité ${cart[dish.id] || 0}`}>
                                        {cart[dish.id] || 0}
                                      </b>
                                      <Button
                                        size="sm"
                                        aria-label={`Ajouter un ${dish.nom}`}
                                        disabled={!selected.ouvert || !dish.disponible || (cart[dish.id] ?? 0) >= 100}
                                        onClick={() =>
                                          setCart((current) => ({
                                            ...current,
                                            [dish.id]: (current[dish.id] || 0) + 1,
                                          }))
                                        }
                                      >
                                        +
                                      </Button>
                                    </div>
                                  </div>
                                </div>
                        </article>
                        <DialogContent className="max-h-[88dvh] w-[min(calc(100vw-2rem),32rem)] max-w-[32rem] overflow-y-auto rounded-3xl border bg-background p-0">
                          <div className="relative shrink-0">
                            {dish.photo_url ? (
                              <ResponsiveStorageImage src={dish.photo_url} alt={dish.nom} loading="lazy" decoding="async" sizes="(max-width: 640px) 92vw, 512px" className="aspect-[16/9] max-h-64 w-full object-cover" />
                            ) : (
                              <div className="flex h-44 items-center justify-center bg-secondary text-secondary-foreground">
                                <UtensilsCrossed size={40} aria-hidden="true" />
                              </div>
                            )}
                            {(dish.mis_en_avant || promotionActive) && (
                              <div className="absolute left-3 top-3 flex flex-wrap gap-2">
                                {dish.mis_en_avant && <span className="rounded-full bg-amber-300 px-3 py-1 text-xs font-extrabold text-amber-950">À l’affiche</span>}
                                {promotionActive && <span className="rounded-full bg-rose-600 px-3 py-1 text-xs font-extrabold text-white">-{discountPercent}%</span>}
                              </div>
                            )}
                          </div>
                          <div className="space-y-4 p-4 sm:p-5">
                            <DialogHeader className="pr-8 text-left">
                              <DialogTitle className="break-words text-xl font-extrabold leading-tight">{dish.nom}</DialogTitle>
                              <DialogDescription className="sr-only">Fiche complète du plat {dish.nom} proposé par {selected.nom}.</DialogDescription>
                            </DialogHeader>
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0 space-y-2">
                                {!dish.disponible && <p className="inline-flex rounded-full bg-destructive/10 px-2.5 py-1 text-xs font-semibold text-destructive">Indisponible</p>}
                                {dish.description && <p className="text-sm leading-relaxed text-muted-foreground">{dish.description}</p>}
                              </div>
                              <div className="shrink-0 text-right">
                                {promotionActive && <p className="text-xs text-muted-foreground line-through">{fcfa(dish.prix)}</p>}
                                <p className={`rounded-full px-3 py-1.5 text-sm font-extrabold ${promotionActive ? "bg-rose-100 text-rose-700" : "bg-accent/20 text-foreground"}`}>{fcfa(currentPrice)}</p>
                              </div>
                            </div>
                            {dish.portion && <p className="text-sm text-muted-foreground"><span className="font-semibold text-foreground">Portion :</span> {dish.portion}</p>}
                            {dish.ingredients && <p className="text-sm leading-relaxed text-muted-foreground"><span className="font-semibold text-foreground">Ingrédients :</span> {dish.ingredients}</p>}
                            {!dish.description && !dish.portion && !dish.ingredients && dish.options.length === 0 && <p className="text-sm text-muted-foreground">Aucune information complémentaire renseignée pour ce plat.</p>}
                            {dish.options.length > 0 && (
                              <div className="space-y-2 rounded-2xl border bg-secondary/30 p-3">
                                <p className="text-sm font-semibold">Choisir mes accompagnements</p>
                                {dish.options.map((option) => {
                                  const checked = (selectedOptions[dish.id] ?? []).includes(option.id);
                                  return (
                                    <label key={option.id} className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
                                      <span>
                                        <input
                                          type="checkbox"
                                          checked={checked}
                                          onChange={() => setSelectedOptions((current) => ({
                                            ...current,
                                            [dish.id]: checked
                                              ? (current[dish.id] ?? []).filter((id) => id !== option.id)
                                              : [...(current[dish.id] ?? []), option.id],
                                          }))}
                                          className="mr-2 accent-[var(--primary)]"
                                        />
                                        {option.nom} ({option.type})
                                      </span>
                                      <span className="shrink-0">+{fcfa(option.prix_additionnel)}</span>
                                    </label>
                                  );
                                })}
                              </div>
                            )}
                            <RestaurantDishSocialMeta dish={dish} code={code} onLogin={onLogin} allowLike={!ownRestaurantMode} />
                            <div className="flex items-center justify-between gap-3 border-t pt-3">
                              <span className="flex items-center gap-1.5 text-sm text-muted-foreground"><Clock3 size={16} aria-hidden="true" />{dish.temps_preparation} min</span>
                              <div className="flex items-center gap-2">
                                <Button size="sm" variant="secondary" aria-label={`Retirer un ${dish.nom}`} onClick={() => setCart((current) => ({ ...current, [dish.id]: Math.max(0, (current[dish.id] || 0) - 1) }))}>-</Button>
                                <b aria-label={`Quantité ${cart[dish.id] || 0}`}>{cart[dish.id] || 0}</b>
                                <Button size="sm" aria-label={`Ajouter un ${dish.nom}`} disabled={!selected.ouvert || !dish.disponible || (cart[dish.id] ?? 0) >= 100} onClick={() => setCart((current) => ({ ...current, [dish.id]: (current[dish.id] || 0) + 1 }))}>+</Button>
                              </div>
                            </div>
                          </div>
                        </DialogContent>
                        </Dialog>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
          {!code && (
            <div className="mt-4 rounded-2xl bg-secondary p-4">
              <p className="text-sm font-semibold">Votre menu est prêt</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Ajoutez vos plats au panier, puis connectez-vous pour valider et suivre la livraison.
              </p>
              <Button disabled={!onLogin} onClick={onLogin} className="mt-3 w-full">
                Se connecter pour valider
              </Button>
            </div>
          )}
        </>
      )}
    </Card>
    {cartFloatingBar}
    {selected && cartItemCount > 0 && (
        <Dialog open={checkoutOpen} onOpenChange={(open) => {
          setCheckoutOpen(open);
          if (!open) {
            setCheckoutAttempted(false);
            setCheckoutTouched({});
          }
        }}>
          <DialogContent className="fixed inset-x-0 bottom-0 top-auto left-0 z-50 flex max-h-[92dvh] w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-t-3xl border bg-background p-0 shadow-2xl sm:left-[50%] sm:top-[50%] sm:bottom-auto sm:max-w-2xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl">
            <div className="shrink-0 border-b bg-card px-4 py-4 pr-12 sm:px-6">
              <DialogTitle className="text-lg font-bold">Mon panier &amp; commande</DialogTitle>
              <DialogDescription className="mt-1 text-sm text-muted-foreground">
                Vérifiez vos plats et renseignez les informations de livraison.
              </DialogDescription>
            </div>

            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">
              <section aria-labelledby="checkout-cart-title" className="space-y-3">
                <h3 id="checkout-cart-title" className="text-sm font-bold">Récapitulatif de la commande</h3>
                <div className="divide-y rounded-2xl border bg-card px-3">
                  {cartDishes.map((dish) => {
                    const quantity = cart[dish.id] ?? 0;
                    const chosenOptions = dish.options.filter((option) => (selectedOptions[dish.id] ?? []).includes(option.id));
                    const unitPrice = getRestaurantDishPrice(dish)
                      + chosenOptions.reduce((sum, option) => sum + option.prix_additionnel, 0);
                    return (
                      <article key={dish.id} className="flex items-center gap-3 py-3">
                        {dish.photo_url ? (
                          <ResponsiveStorageImage src={dish.photo_url} alt="" loading="lazy" decoding="async" sizes="48px" className="size-12 shrink-0 rounded-xl object-cover" />
                        ) : (
                          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-secondary text-secondary-foreground">
                            <UtensilsCrossed className="size-5" aria-hidden="true" />
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold">{dish.nom}</p>
                          <p className="text-xs text-muted-foreground">{fcfa(unitPrice)} / unité</p>
                          {!dish.disponible && <p className="text-xs font-semibold text-destructive">Indisponible · retirez du panier</p>}
                          {chosenOptions.length > 0 && (
                            <p className="mt-0.5 truncate text-xs text-muted-foreground">{chosenOptions.map((option) => option.nom).join(", ")}</p>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            aria-label={`Retirer un ${dish.nom}`}
                            onClick={() => setCart((current) => ({ ...current, [dish.id]: Math.max(0, (current[dish.id] ?? 0) - 1) }))}
                            className="grid size-8 place-items-center rounded-full border bg-background font-bold hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                          >−</button>
                          <span aria-label={`Quantité : ${quantity}`} className="min-w-5 text-center text-sm font-bold">{quantity}</span>
                          <button
                            type="button"
                            aria-label={`Ajouter un ${dish.nom}`}
                            disabled={!selected.ouvert || !dish.disponible || quantity >= 100}
                            onClick={() => setCart((current) => ({ ...current, [dish.id]: (current[dish.id] ?? 0) + 1 }))}
                            className="grid size-8 place-items-center rounded-full bg-primary font-bold text-primary-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                          >+</button>
                        </div>
                        <strong className="w-20 shrink-0 text-right text-sm">{fcfa(unitPrice * quantity)}</strong>
                      </article>
                    );
                  })}
                </div>
              </section>

              {code ? (
                <>
              <section aria-labelledby="checkout-delivery-title" className="space-y-3">
                <h3 id="checkout-delivery-title" className="text-sm font-bold">Livraison &amp; coordonnées</h3>
                {!ownRestaurantMode && savedAddressesLoaded && savedAddresses.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-muted-foreground">Choisir une adresse enregistrée</p>
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {savedAddresses.map((savedAddress) => (
                        <button key={savedAddress.id} type="button" aria-pressed={selectedSavedAddressId === savedAddress.id} onClick={() => selectSavedAddress(savedAddress)} className={`min-h-10 shrink-0 rounded-full border px-3 text-xs font-semibold transition-colors ${selectedSavedAddressId === savedAddress.id ? "border-primary bg-primary/10 text-primary" : "bg-background hover:bg-muted"}`}>
                          {savedAddress.label}{savedAddress.isDefault ? " · Par défaut" : ""}
                        </button>
                      ))}
                      <button type="button" onClick={useAnotherAddress} className={`inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full border px-3 text-xs font-semibold transition-colors ${selectedSavedAddressId === null ? "border-primary bg-primary/10 text-primary" : "bg-background hover:bg-muted"}`}>
                        <Plus className="size-3.5" aria-hidden="true" />Utiliser une autre adresse
                      </button>
                    </div>
                    {!selectedSavedAddressId && <p className="text-xs text-muted-foreground">Saisissez l’adresse de cette commande ci-dessous.</p>}
                  </div>
                )}
                <FormFieldFeedback id="checkout-neighborhood" label="Quartier de livraison" required value={neighborhood} error={showCheckoutIssue("checkout-neighborhood") ? checkoutIssueFor("checkout-neighborhood")?.message : undefined} valid={Boolean(neighborhood.trim() && matchingDeliveryNeighborhood && deliveryNeighborhoodsLoaded && !deliveryQuotePending)}>
                  {deliveryNeighborhoods.length > 0 ? (
                    <select
                      required
                      value={neighborhood}
                      onChange={(event) => { setSelectedSavedAddressId(null); setNeighborhood(event.target.value); }}
                      onBlur={() => setCheckoutTouched((current) => ({ ...current, "checkout-neighborhood": true }))}
                      className="min-h-11 w-full rounded-xl border bg-background px-3 text-sm font-normal text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <option value="">Choisissez votre quartier</option>
                      {[...deliveryNeighborhoods].sort((left, right) => left.quartier.localeCompare(right.quartier, "fr")).map((entry) => (
                        <option key={entry.quartier} value={entry.quartier}>{entry.quartier} · {entry.zone.replace(/^Zone \d\s*:\s*/, "")}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      required
                      value={neighborhood}
                      onChange={(event) => { setSelectedSavedAddressId(null); setNeighborhood(event.target.value); }}
                      onBlur={() => setCheckoutTouched((current) => ({ ...current, "checkout-neighborhood": true }))}
                      maxLength={100}
                      placeholder="Korhogo - Quartier Commerce"
                      className="min-h-11 w-full rounded-xl border bg-background px-3 text-sm font-normal text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    />
                  )}
                </FormFieldFeedback>
                {deliveryNeighborhoodLoadError && <p role="alert" className="text-xs text-destructive">{deliveryNeighborhoodLoadError}</p>}
                {deliveryNeighborhoods.length > 0 && (
                  <div className="rounded-xl bg-secondary/70 px-3 py-2 text-xs text-secondary-foreground">
                    {matchingDeliveryNeighborhood ? (
                      <>
                        <p className="font-semibold">{matchingDeliveryNeighborhood.zone}</p>
                        {deliveryQuoteBusy ? <p className="mt-1">Calcul des frais…</p>
                          : deliveryQuoteError ? <p role="alert" className="mt-1 text-destructive">{deliveryQuoteError}</p>
                            : deliveryQuoteMatches ? <p className="mt-1">Frais de livraison : {fcfa(deliveryQuote!.fee)}{deliveryQuote!.surchargeFee > 0 ? ` · majoration ${fcfa(deliveryQuote!.surchargeFee)}` : ""}</p>
                              : <p className="mt-1">Calcul automatique du tarif en cours…</p>}
                        {(matchingDeliveryNeighborhood.night_surcharge > 0 || matchingDeliveryNeighborhood.accessibility_surcharge > 0) && (
                          <p className="mt-1">La majoration de nuit ou d’accès difficile est calculée automatiquement.</p>
                        )}
                        <p className="mt-1">Le supplément kilométrique utilise les positions GPS disponibles; sans GPS complet, seul le tarif de zone s’applique.</p>
                      </>
                    ) : <p>Choisissez un quartier pour calculer les frais de livraison.</p>}
                  </div>
                )}
                <FormFieldFeedback id="checkout-landmark" label="Adresse ou repère" required value={address} error={showCheckoutIssue("checkout-landmark") ? checkoutIssueFor("checkout-landmark")?.message : undefined} valid={Boolean(address.trim())}>
                  <input
                    required
                    value={address}
                    onChange={(event) => { setSelectedSavedAddressId(null); setAddress(event.target.value); }}
                    onBlur={() => setCheckoutTouched((current) => ({ ...current, "checkout-landmark": true }))}
                    maxLength={180}
                    placeholder="Ex. en face de la pharmacie du Centre"
                    className="min-h-11 w-full rounded-xl border bg-background px-3 text-sm font-normal text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  />
                </FormFieldFeedback>
                <button
                  type="button"
                  onClick={() => { setSelectedSavedAddressId(null); locateDeliveryAddress(); }}
                  className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-secondary px-3 text-sm font-semibold text-secondary-foreground transition-colors hover:bg-secondary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <Navigation className="size-4" aria-hidden="true" />Actualiser la position GPS
                </button>
                <KorhogoMap
                  height="14rem"
                  markers={position ? [{
                    id: "delivery",
                    position,
                    label: "Adresse de livraison",
                    kind: "client",
                    draggable: true,
                  }] : []}
                  onMapClick={setDeliveryCoordinate}
                  onMarkerDragEnd={(_id, coordinate) => setDeliveryCoordinate(coordinate)}
                  className="mt-2"
                />
                <p className="text-[11px] text-muted-foreground">Touchez la carte ou déplacez l’épingle pour préciser la livraison. Le tarif reste calculé selon le quartier sélectionné.</p>
                {positionMessage && <p role="status" className="text-xs text-muted-foreground">{positionMessage}</p>}
                {!ownRestaurantMode && (
                  <div className="space-y-2 rounded-xl border bg-card p-3">
                    <label className="flex min-h-10 items-center gap-2 text-xs font-semibold">
                      <input type="checkbox" checked={saveAddressAfterOrder} onChange={(event) => setSaveAddressAfterOrder(event.target.checked)} className="size-4 accent-primary" />
                      Enregistrer cette adresse dans mon profil
                    </label>
                    {saveAddressAfterOrder && (
                      <div className="space-y-2 border-t pt-2">
                        <div className="grid grid-cols-3 gap-2">
                          {([
                            ["home", "Maison"],
                            ["work", "Bureau"],
                            ["other", "Autre"],
                          ] as const).map(([type, typeLabel]) => (
                            <button key={type} type="button" aria-pressed={checkoutAddressIconType === type} onClick={() => { setCheckoutAddressIconType(type); setCheckoutAddressLabel(typeLabel); }} className={`min-h-10 rounded-xl border px-2 text-xs font-semibold ${checkoutAddressIconType === type ? "border-primary bg-primary/10 text-primary" : "bg-background"}`}>
                              {typeLabel}
                            </button>
                          ))}
                        </div>
                        {checkoutAddressIconType === "other" && <FormFieldFeedback id="checkout-address-label" label="Nom de l’adresse" required value={checkoutAddressLabel} error={showCheckoutIssue("checkout-address-label") ? checkoutIssueFor("checkout-address-label")?.message : undefined} valid={Boolean(checkoutAddressLabel.trim())}><input required value={checkoutAddressLabel} onChange={(event) => setCheckoutAddressLabel(event.target.value)} onBlur={() => setCheckoutTouched((current) => ({ ...current, "checkout-address-label": true }))} maxLength={60} placeholder="Nom de l’adresse, ex. Famille" className="min-h-10 w-full rounded-xl border bg-background px-3 text-sm" /></FormFieldFeedback>}
                      </div>
                    )}
                  </div>
                )}
                <FormFieldFeedback id="checkout-phone" label="Téléphone du client" required value={phone} error={showCheckoutIssue("checkout-phone") ? checkoutIssueFor("checkout-phone")?.message : undefined} valid={!checkoutPhoneError}>
                  <input
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    required
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    onBlur={() => setCheckoutTouched((current) => ({ ...current, "checkout-phone": true }))}
                    maxLength={24}
                    placeholder="+225 07 00 00 00 00"
                    className="min-h-11 w-full rounded-xl border bg-background px-3 text-sm font-normal text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  />
                </FormFieldFeedback>
              </section>

              {!ownRestaurantMode ? (
                <section aria-labelledby="checkout-payment-title" className="space-y-3">
                  <h3 id="checkout-payment-title" className="text-sm font-bold">Mode de paiement</h3>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      aria-pressed={paymentTiming === "prepayes"}
                      disabled={!directPaymentAvailable}
                      onClick={() => { setPaymentTiming("prepayes"); setPaymentReference(""); }}
                      className={`min-h-11 rounded-xl border px-3 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${paymentTiming === "prepayes" ? "border-primary bg-primary/10 text-primary" : "bg-card"}`}
                    >Payer au restaurant</button>
                    <button
                      type="button"
                      aria-pressed={paymentTiming === "livraison"}
                      onClick={() => { setPaymentTiming("livraison"); setPaymentReference(""); }}
                      className={`min-h-11 rounded-xl border px-3 text-sm font-semibold transition-colors ${paymentTiming === "livraison" ? "border-primary bg-primary/10 text-primary" : "bg-card"}`}
                    >À la livraison</button>
                  </div>
                  {paymentTiming === "livraison" ? (
                    <div className="space-y-2 rounded-xl border bg-card p-3">
                      <div data-field-state={deliveryPaymentMethod ? "valid" : showCheckoutIssue("checkout-payment-method") ? "invalid" : "idle"} className="space-y-2 rounded-xl">
                        <div className="flex items-center justify-between gap-3">
                          <p id="checkout-payment-method-label" className="text-xs font-semibold text-muted-foreground">Choisissez le moyen de paiement à la livraison</p>
                          {!deliveryPaymentMethod && <span className="vivis-required-badge">Requis</span>}
                        </div>
                        <div role="group" aria-labelledby="checkout-payment-method-label" aria-describedby={showCheckoutIssue("checkout-payment-method") ? "checkout-payment-method-error" : undefined} aria-invalid={showCheckoutIssue("checkout-payment-method") && !deliveryPaymentMethod} className={`grid grid-cols-2 gap-2 rounded-xl ${deliveryPaymentMethod ? "border border-[#19944B] p-1.5" : showCheckoutIssue("checkout-payment-method") ? "rounded-xl border border-[#EF4444] p-1.5 shadow-[0_0_0_3px_rgba(239,68,68,0.15)]" : ""}`}>
                          {(["especes", "wave"] as const).map((method) => (
                            <button
                              key={method}
                              type="button"
                              aria-pressed={deliveryPaymentMethod === method}
                              onClick={() => { setDeliveryPaymentMethod(method); setCheckoutTouched((current) => ({ ...current, "checkout-payment-method": true })); }}
                              className={`min-h-10 rounded-xl border px-3 text-sm font-semibold ${deliveryPaymentMethod === method ? "border-primary bg-primary/10 text-primary" : "bg-background"}`}
                            >{PAYMENT_METHOD_LABELS[method]}</button>
                          ))}
                        </div>
                        {showCheckoutIssue("checkout-payment-method") && !deliveryPaymentMethod && <p id="checkout-payment-method-error" role="alert" className="vivis-field-error">{checkoutIssueFor("checkout-payment-method")?.message}</p>}
                      </div>
                      <p className="text-xs text-muted-foreground">Remettez le montant au livreur, qui confirmera l’encaissement.</p>
                      {deliveryPaymentMethod === "wave" && <p className="text-xs text-muted-foreground">Le livreur vérifiera le paiement Wave; la référence est facultative.</p>}
                    </div>
                  ) : (
                    <div className="space-y-2 rounded-xl border bg-card p-3 text-sm">
                      <p className="font-semibold">Transférez au restaurant par {directPaymentMethod ? PAYMENT_METHOD_LABELS[directPaymentMethod] : "Mobile Money"}</p>
                      <p className="font-mono font-bold">{selected.mobile_money_numero}</p>
                      <FormFieldFeedback id="checkout-payment-reference" label={directPaymentMethod === "wave" ? "Référence Wave (facultative)" : "Référence du paiement (facultative)"} value={paymentReference}>
                        <input
                          value={paymentReference}
                          onChange={(event) => setPaymentReference(event.target.value)}
                          maxLength={100}
                          placeholder="Facultatif"
                          className="mt-1 min-h-11 w-full rounded-xl border bg-background px-3 text-sm font-normal text-foreground"
                        />
                      </FormFieldFeedback>
                      <p className="text-xs text-muted-foreground">Le restaurant vérifiera le transfert avant de préparer la commande. La référence est facultative.</p>
                    </div>
                  )}
                  {!directPaymentAvailable && <p className="text-xs text-muted-foreground">Le paiement au restaurant n’est pas configuré. Vous pouvez payer à la livraison.</p>}
                </section>
              ) : deliveryNeighborhoods.length === 0 && !deliveryNeighborhoodLoadError ? (
                <section aria-label="Frais de livraison" className="space-y-2">
                  <h3 className="text-sm font-bold">Frais de livraison</h3>
                  <div className="grid grid-cols-3 gap-2">
                    {[500, 1000].map((amount) => (
                      <button key={amount} type="button" onClick={() => { setDeliveryFeeChoice(amount); setCustomDeliveryFee(""); }} className={`min-h-10 rounded-xl text-sm font-semibold ${!customDeliveryFee && deliveryFeeChoice === amount ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground"}`}>{fcfa(amount)}</button>
                    ))}
                    <FormFieldFeedback id="checkout-custom-fee" label="Autres frais" value={customDeliveryFee} error={showCheckoutIssue("checkout-custom-fee") ? checkoutIssueFor("checkout-custom-fee")?.message : undefined} valid={!deliveryFeeInvalid && Boolean(customDeliveryFee)}><input aria-label="Autres frais de livraison en F CFA" value={customDeliveryFee} onChange={(event) => setCustomDeliveryFee(event.target.value.replace(/\D/g, "").slice(0, 6))} onBlur={() => setCheckoutTouched((current) => ({ ...current, "checkout-custom-fee": true }))} inputMode="numeric" placeholder="Autre" className="min-w-0 rounded-xl border bg-background px-2 text-sm" /></FormFieldFeedback>
                  </div>
                  {deliveryFeeInvalid && <p role="alert" className="text-xs text-destructive">Saisissez un montant entre 0 et 100 000 F.</p>}
                </section>
              ) : null}
                </>
              ) : (
                <section aria-label="Connexion requise" className="space-y-3 rounded-2xl border border-primary/20 bg-primary/5 p-4">
                  <div>
                    <h3 className="font-bold">Connectez-vous pour finaliser</h3>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                      Votre panier restera sur cet appareil. Après connexion, votre quartier, votre adresse et votre téléphone seront repris depuis votre profil; les frais seront calculés avant validation.
                    </p>
                  </div>
                  <Button disabled={!onLogin} onClick={onLogin} className="min-h-11 w-full">Se connecter ou créer un compte</Button>
                </section>
              )}
            </div>

            <div className="shrink-0 space-y-2 border-t bg-card px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3 sm:px-6 sm:pb-5">
              <div className="flex justify-between text-sm"><span>Sous-total</span><strong>{fcfa(total)}</strong></div>
              <div className="flex justify-between text-sm"><span>Frais de livraison</span><strong>{!code ? "Après connexion" : deliveryNeighborhoods.length > 0 ? deliveryQuoteMatches ? fcfa(deliveryQuote!.fee) : "À calculer" : fcfa(delivery)}</strong></div>
              <div className="flex justify-between text-base"><strong>Total client</strong><strong>{!code || (deliveryNeighborhoods.length > 0 && !deliveryQuoteMatches) ? "À confirmer" : fcfa(total + delivery)}</strong></div>
              {code ? (
                <>
                <FormValidationSummary issues={checkoutValidationIssues} />
                <Button
                  disabled={busy}
                  onClick={submit}
                  className="min-h-12 w-full text-base font-bold"
                >{busy ? "Envoi…" : `Commander · ${fcfa(total + (deliveryQuoteMatches ? deliveryQuote!.fee : delivery))}`}</Button>
                </>
              ) : (
                <Button disabled={!onLogin} onClick={onLogin} className="min-h-12 w-full text-base font-bold">
                  Se connecter pour commander
                </Button>
              )}
            </div>
          </DialogContent>
        </Dialog>
    )}
    {cartNavigationDialog}
    </>
  );
}

async function compressRestaurantPhoto(file: File): Promise<CompressedDishPhoto> {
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
    const qualities = [0.8, 0.72, 0.64, 0.56, 0.48];
    for (const maxDimension of [960, 800, 640, 512, 400, 320]) {
      const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const mimeType of ["image/webp", "image/jpeg"] as const) {
        for (const quality of qualities) {
          const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mimeType, quality));
          if (!blob || blob.type !== mimeType || blob.size > 350_000) continue;
          return await new Promise<CompressedDishPhoto>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
              const base64 = String(reader.result).split(",")[1];
              if (!base64) reject(new Error("Photo invalide"));
              else resolve({ base64, mimeType, name: file.name });
            };
            reader.onerror = () => reject(new Error("Lecture de la photo impossible"));
            reader.readAsDataURL(blob);
          });
        }
      }
    }
    throw new Error("Photo trop lourde après compression, choisissez une image plus simple");
  } finally { URL.revokeObjectURL(objectUrl); }
}

function RestaurantDesk({
  code,
  role,
  tab,
  whatsAppSupportPhone,
  whatsAppGreeting,
  onProfileUpdated,
  onOpenHours,
}: {
  code: string;
  role: Role;
  tab: string;
  whatsAppSupportPhone: string;
  whatsAppGreeting: string;
  onProfileUpdated?: (profile: RestaurantProfile) => void;
  onOpenHours: () => void;
}) {
  const loadOrders = useServerFn(listRestaurantOrders);
  const verifyPayment = useServerFn(confirmRestaurantPayment);
  const loadSales = useServerFn(getRestaurantSales);
  const loadSettlements = useServerFn(getRestaurantSettlements);
  const loadMenu = useServerFn(listRestaurantMenu);
  const loadProfile = useServerFn(getRestaurantProfile);
  const loadPlacedOrders = useServerFn(listRestaurantPlacedOrders);
  const loadOrderDetails = useServerFn(getRestaurantOrderDetails);
  const loadPrinterSettings = useServerFn(getThermalPrinterSettings);
  const loadDashboardSummary = useServerFn(getRestaurantDashboardSummary);
  const updateProfile = useServerFn(saveRestaurantProfile);
  const act = useServerFn(restaurantAction);
  const saveDish = useServerFn(saveRestaurantDish);
  const setDishArchived = useServerFn(setRestaurantDishArchived);
  const toggleDish = useServerFn(setRestaurantDishAvailable);
  const saveOption = useServerFn(saveRestaurantOption);
  const toggleOption = useServerFn(setRestaurantOptionAvailable);
  const updateOption = useServerFn(updateRestaurantOption);
  const deleteOption = useServerFn(deleteRestaurantOption);
  const [orders, setOrders] = useState<RestaurantOrderRow[]>([]);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [incomingOrdersOpen, setIncomingOrdersOpen] = useState(false);
  const [urgentScrollOrderId, setUrgentScrollOrderId] = useState<string | null>(null);
  const [orderDetails, setOrderDetails] = useState<Record<string, RestaurantOrderDetails>>({});
  const [orderDetailsLoadingId, setOrderDetailsLoadingId] = useState<string | null>(null);
  const [orderDetailsErrors, setOrderDetailsErrors] = useState<Record<string, string>>({});
  const pendingOrderDetails = useRef(new Set<string>());
  const orderDetailsRequestGeneration = useRef(0);
  const [restaurantSettlements, setRestaurantSettlements] = useState<{ due: number; disputed: number } | null>(null);
  const [restaurantSales, setRestaurantSales] = useState<{ today: number; last7Days: number; last30Days: number } | null>(null);
  const [placedOrders, setPlacedOrders] = useState<RestaurantPlacedOrder[]>([]);
  const [menu, setMenu] = useState<RestaurantDish[]>([]);
  const [restaurantCategories, setRestaurantCategories] = useState<RestaurantMenu["categories"]>([]);
  const [restaurantProfile, setRestaurantProfile] = useState<RestaurantProfile | null>(null);
  const [dashboardSummary, setDashboardSummary] = useState<RestaurantDashboardSummary | null>(null);
  const [dashboardSummaryError, setDashboardSummaryError] = useState(false);
  const availableDishCategoriesByGroup = RESTAURANT_MENU_CATEGORY_GROUPS.map((group) => {
    const canonicalNames: string[] = [...group.categories];
    const existingNames = restaurantCategories
      .map((category) => category.nom)
      .filter((name) => canonicalNames.includes(resolveRestaurantMenuCategory(name) ?? ""));
    const categories = [...new Map(
      [...canonicalNames, ...existingNames]
        .map((name) => [normalizeRestaurantMenuCategory(name), name] as const),
    ).values()];
    return { id: group.id, title: group.title, categories };
  });
  const availableCustomDishCategories = [...new Map(
    restaurantCategories
      .map((category) => category.nom)
      .filter((name) => !resolveRestaurantMenuCategory(name))
      .map((name) => [normalizeRestaurantMenuCategory(name), name] as const),
  ).values()];
  const [profileForm, setProfileForm] = useState({
    name: "",
    managerName: "",
    businessCategory: "" as BusinessCategoryId | "",
    businessSpecialty: "",
    description: "",
    quartier: "",
    address: "",
    postalAddress: "",
    landmark: "",
    phone: "",
    latitude: null as number | null,
    longitude: null as number | null,
  });
  const [restaurantLocationMessage, setRestaurantLocationMessage] = useState("");
  const [restaurantLocationBusy, setRestaurantLocationBusy] = useState(false);
  const [restaurantLogo, setRestaurantLogo] = useState<CompressedDishPhoto | null>(null);
  const [menuImportOpen, setMenuImportOpen] = useState(false);
  const [ordering, setOrdering] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [minutes, setMinutes] = useState("20");
  const [dishName, setDishName] = useState("");
  const [dishPrice, setDishPrice] = useState("");
  const [dishPromotionPrice, setDishPromotionPrice] = useState("");
  const [dishPromotionStart, setDishPromotionStart] = useState("");
  const [dishPromotionEnd, setDishPromotionEnd] = useState("");
  const [dishFeatured, setDishFeatured] = useState(false);
  const [dishDescription, setDishDescription] = useState("");
  const [dishCategory, setDishCategory] = useState("");
  const [newDishCategory, setNewDishCategory] = useState("");
  const [dishFormOpen, setDishFormOpen] = useState(false);
  const [activeRestaurantMenuCategory, setActiveRestaurantMenuCategory] = useState("all");
  const [activeRestaurantMenuSubcategory, setActiveRestaurantMenuSubcategory] = useState("");
  const [dishIngredients, setDishIngredients] = useState("");
  const [dishPortion, setDishPortion] = useState("");
  const [dishPreparation, setDishPreparation] = useState("20");
  const [customPreparation, setCustomPreparation] = useState("");
  const [dishPhoto, setDishPhoto] = useState<CompressedDishPhoto | null>(null);
  const [dishFormError, setDishFormError] = useState("");
  const [dishValidationAttempted, setDishValidationAttempted] = useState(false);
  const [dishTouchedFields, setDishTouchedFields] = useState<Record<string, boolean>>({});
  const [editingDishId, setEditingDishId] = useState<string | null>(null);
  const dishEditCloseButtonRef = useRef<HTMLButtonElement | null>(null);
  const [optionName, setOptionName] = useState("");
  const [optionPrice, setOptionPrice] = useState("");
  const [optionType, setOptionType] = useState<"accompagnement" | "taille" | "supplement">("supplement");
  const [editingOptionId, setEditingOptionId] = useState<string | null>(null);
  const [optionEditName, setOptionEditName] = useState("");
  const [optionEditPrice, setOptionEditPrice] = useState("");
  const [optionEditType, setOptionEditType] = useState<"accompagnement" | "taille" | "supplement">("supplement");
  const announcedOrders = useRef(new Set<string>());
  const pendingImportedDishCount = useRef<number | null>(null);
  const preparationMinutes = dishPreparation === "custom" ? Number(customPreparation) : Number(dishPreparation);
  const promotionPrice = dishPromotionPrice ? Number(dishPromotionPrice) : null;
  const promotionError =
    promotionPrice !== null && (!Number.isInteger(promotionPrice) || promotionPrice >= Number(dishPrice))
      ? "Le prix promotionnel doit être inférieur au prix normal."
      : promotionPrice === null && (dishPromotionStart || dishPromotionEnd)
        ? "Saisissez un prix promotionnel pour définir une période."
        : dishPromotionStart &&
            dishPromotionEnd &&
            Date.parse(dishPromotionStart) >= Date.parse(dishPromotionEnd)
          ? "La fin de promotion doit être après son début."
          : "";
  const processDishPhoto = async (file: File) => {
    try { setDishPhoto(await compressRestaurantPhoto(file)); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Photo invalide"); }
  };
  const processRestaurantLogo = async (file: File) => {
    try { setRestaurantLogo(await compressRestaurantPhoto(file)); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Logo invalide"); }
  };
  const resetDishForm = () => {
    setDishName("");
    setDishPrice("");
    setDishPromotionPrice("");
    setDishPromotionStart("");
    setDishPromotionEnd("");
    setDishFeatured(false);
    setDishDescription("");
    setDishCategory("");
    setNewDishCategory("");
    setDishIngredients("");
    setDishPortion("");
    setDishPreparation("20");
    setCustomPreparation("");
    setDishPhoto(null);
    setDishFormError("");
    setDishValidationAttempted(false);
    setDishTouchedFields({});
    setEditingDishId(null);
    setDishFormOpen(false);
    setOptionName("");
    setOptionPrice("");
    setOptionType("supplement");
    setEditingOptionId(null);
    setOptionEditName("");
    setOptionEditPrice("");
    setOptionEditType("supplement");
  };
  useEffect(() => {
    if (!editingDishId) return;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dishEditCloseButtonRef.current?.focus();
    return () => {
      document.body.style.overflow = previousBodyOverflow;
      previouslyFocused?.focus();
    };
  }, [editingDishId]);
  const editDish = (dish: RestaurantDish) => {
    setDishValidationAttempted(false);
    setDishTouchedFields({});
    setEditingDishId(dish.id);
    setDishName(dish.nom);
    setDishPrice(String(dish.prix));
    setDishPromotionPrice(dish.prix_promo === null ? "" : String(dish.prix_promo));
    setDishPromotionStart(dish.promotion_debut ? toLocalDateTimeInput(dish.promotion_debut) : "");
    setDishPromotionEnd(dish.promotion_fin ? toLocalDateTimeInput(dish.promotion_fin) : "");
    setDishFeatured(dish.mis_en_avant);
    setDishDescription(dish.description ?? "");
    setDishCategory(restaurantCategories.find((category) => category.id === dish.categorie_id)?.nom ?? "");
    setNewDishCategory("");
    setDishIngredients(dish.ingredients ?? "");
    setDishPortion(dish.portion ?? "");
    const presets = [10, 15, 20, 30, 45, 60];
    setDishPreparation(presets.includes(dish.temps_preparation) ? String(dish.temps_preparation) : "custom");
    setCustomPreparation(presets.includes(dish.temps_preparation) ? "" : String(dish.temps_preparation));
    setDishPhoto(null);
    setDishFormOpen(false);
  };
  const changeDishAvailability = async (dish: RestaurantDish) => {
    setBusy(`availability:${dish.id}`);
    try {
      await toggleDish({ data: { code, dishId: dish.id, available: !dish.disponible } });
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Modification de disponibilité impossible");
    } finally { setBusy(null); }
  };
  const changeDishArchive = async (dish: RestaurantDish, archived: boolean) => {
    if (
      archived &&
      !window.confirm(`Retirer « ${dish.nom} » du menu ? Les anciennes commandes seront conservées.`)
    ) return;
    setBusy(`${archived ? "archive" : "restore"}:${dish.id}`);
    try {
      await setDishArchived({ data: { code, dishId: dish.id, archived } });
      if (editingDishId === dish.id) resetDishForm();
      await refresh();
      toast.success(archived ? "Plat retiré du menu, son historique est conservé" : "Plat restauré, il reste indisponible");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Modification du plat impossible");
    } finally { setBusy(null); }
  };

  const refreshMenu = async (minimumDishCount?: number) => {
    const restaurantMenu = await loadMenu({ data: { code } });
    setMenu(restaurantMenu.dishes);
    setRestaurantCategories(restaurantMenu.categories);
    const expectedCount = minimumDishCount ?? pendingImportedDishCount.current;
    if (expectedCount !== null && expectedCount !== undefined && restaurantMenu.dishes.length < expectedCount) {
      pendingImportedDishCount.current = expectedCount;
      const message = `Le catalogue renvoie ${restaurantMenu.dishes.length} plat(s), alors que ${expectedCount} sont attendus après l’import.`;
      setLoadError(message);
      throw new Error(message);
    }
    pendingImportedDishCount.current = null;
    setLoadError("");
  };

  const refreshPublishedMenu = async (importedDishCount: number) => {
    const expectedCount = menu.length + importedDishCount;
    pendingImportedDishCount.current = expectedCount;
    await refreshMenu(expectedCount);
  };

  const refresh = async () => {
    try {
      const ownerSales = role === "restaurateur" && tab === "restaurant-sales";
      const [currentOrders, sales, settlements] = await Promise.all([
        loadOrders({ data: { code, scope: ownerSales ? "all" : "active" } }),
        ownerSales ? loadSales({ data: { code } }) : Promise.resolve(null),
        ownerSales ? loadSettlements({ data: { code } }) : Promise.resolve(null),
      ]);
      setOrders(currentOrders);
      if (sales) setRestaurantSales(sales);
      if (settlements) setRestaurantSettlements(settlements);
      if (tab === "restaurant-commandes") {
        setPlacedOrders(await loadPlacedOrders({ data: { code } }));
      }
      if (tab === "restaurant-menu") {
        await refreshMenu();
      }
      setLoadError("");
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Actualisation impossible");
    }
  };

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 3000);
    return () => clearInterval(timer);
  }, [code, tab]);

  useEffect(() => {
    if (tab !== "restaurant-commandes") return;
    let active = true;
    let loadingSummary = false;
    const refreshSummary = async () => {
      if (loadingSummary) return;
      loadingSummary = true;
      try {
        const summary = await loadDashboardSummary({ data: { code } });
        if (active) {
          setDashboardSummary(summary);
          setDashboardSummaryError(false);
        }
      } catch {
        if (active) setDashboardSummaryError(true);
      } finally {
        loadingSummary = false;
      }
    };
    void refreshSummary();
    const timer = window.setInterval(() => void refreshSummary(), 60_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [code, loadDashboardSummary, tab]);

  useEffect(() => {
    const incoming = orders.filter((order) =>
      order.statut_preparation === "recue" && !announcedOrders.current.has(order.id),
    );
    if (!incoming.length) return;
    incoming.forEach((order) => announcedOrders.current.add(order.id));
    navigator.vibrate?.([350, 120, 350]);
    if (typeof AudioContext === "undefined") return;
    try {
      const audio = new AudioContext();
      [0, 0.22, 0.44].forEach((offset, index) => {
        const oscillator = audio.createOscillator();
        const gain = audio.createGain();
        oscillator.frequency.value = index === 1 ? 740 : 960;
        gain.gain.setValueAtTime(0.18, audio.currentTime + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + offset + 0.18);
        oscillator.connect(gain).connect(audio.destination);
        oscillator.start(audio.currentTime + offset);
        oscillator.stop(audio.currentTime + offset + 0.2);
      });
      window.setTimeout(() => { void audio.close(); }, 700);
    } catch (error) {
      console.error("Restaurant order alert audio unavailable", error);
    }
  }, [orders]);
  useEffect(() => {
    loadProfile({ data: { code } }).then((profile) => {
      setRestaurantProfile(profile);
      onProfileUpdated?.(profile);
      setProfileForm({
        name: profile.nom,
        managerName: profile.manager_name ?? "",
        businessCategory: (profile.business_category as BusinessCategoryId | null) ?? "",
        businessSpecialty: profile.business_specialty ?? "",
        description: profile.description ?? "",
        quartier: profile.quartier ?? "",
        address: profile.adresse ?? "",
        postalAddress: profile.postal_address ?? "",
        landmark: profile.repere ?? "",
        phone: profile.telephone ?? "",
        latitude: profile.latitude,
        longitude: profile.longitude,
      });
    })
      .catch((error) => setLoadError(error instanceof Error ? error.message : "Restaurant indisponible"));
  }, [code, onProfileUpdated]);
  useEffect(() => {
    orderDetailsRequestGeneration.current += 1;
    setExpandedOrderId(null);
    setOrderDetails({});
    setOrderDetailsErrors({});
    setOrderDetailsLoadingId(null);
    pendingOrderDetails.current.clear();
  }, [code]);

  const isActiveOrder = (status: string, preparationStatus: string | null) => {
    const completedStatuses = new Set(["annulee", "livree", "payee", "cloturee", "refusee", "expiree"]);
    return !completedStatuses.has(status) && !completedStatuses.has(preparationStatus ?? "");
  };
  const activeIncomingOrders = orders.filter((order) => isActiveOrder(order.status, order.statut_preparation));
  const incomingOrderCount = activeIncomingOrders.filter((order) => order.statut_preparation === "recue").length;
  const activePlacedOrders = placedOrders.filter((order) => isActiveOrder(order.status, order.statut_preparation));
  const incomingUrgency = (order: RestaurantOrderRow) => {
    if (order.statut_preparation === "recue" || order.status === "restaurant_recue") return 0;
    if (["acceptee", "en_preparation"].includes(order.statut_preparation ?? "")) return 1;
    if (order.statut_preparation === "prete" || ["nouvelle", "ready_for_pickup"].includes(order.status)) return 2;
    if (["chauffeur_assigne", "retiree"].includes(order.status)) return 3;
    return 4;
  };
  const launchedUrgency = (order: RestaurantPlacedOrder) => {
    if (order.statut_preparation === "recue" || order.status === "restaurant_recue") return 0;
    if (["acceptee", "en_preparation"].includes(order.statut_preparation ?? "")) return 1;
    if (order.statut_preparation === "prete" || ["nouvelle", "ready_for_pickup"].includes(order.status)) return 2;
    if (["chauffeur_assigne", "retiree"].includes(order.status)) return 3;
    return 4;
  };
  const incomingStatusLabel = (order: RestaurantOrderRow) => {
    if (order.statut_preparation === "recue") return "À accepter";
    if (["acceptee", "en_preparation"].includes(order.statut_preparation ?? "")) return "En préparation";
    if (order.statut_preparation === "prete" || order.status === "ready_for_pickup") return "En attente de livreur";
    if (order.statut_preparation === "chauffeur_assigne" || order.status === "chauffeur_assigne") return "Livreur assigné";
    if (order.statut_preparation === "retiree" || order.status === "retiree") return "En livraison";
    return order.statut_preparation?.replaceAll("_", " ") || order.status.replaceAll("_", " ");
  };
  const urgentActivities = [
    ...activeIncomingOrders.map((order) => ({
      id: `incoming-${order.id}`,
      orderId: order.id,
      source: "incoming" as const,
      kind: "Commande entrante",
      reference: order.ref,
      title: order.client_name || "Client",
      status: incomingStatusLabel(order),
      urgency: incomingUrgency(order),
      createdAt: order.created_at,
    })),
    ...activePlacedOrders.map((order) => ({
      id: `placed-${order.id}`,
      orderId: order.id,
      source: "placed" as const,
      kind: "Commande lancée",
      reference: order.ref,
      title: order.restaurant_name,
      status: getRestaurantPlacedOrderStatus(order),
      urgency: launchedUrgency(order),
      createdAt: order.created_at,
    })),
  ].sort((a, b) => a.urgency - b.urgency || Date.parse(a.createdAt) - Date.parse(b.createdAt)).slice(0, 3);
  const liveOpening = getRestaurantLiveOpening(restaurantProfile);
  const toggleOrderDetails = async (orderId: string, forceLoad = false) => {
    if (!forceLoad && expandedOrderId === orderId) {
      setExpandedOrderId(null);
      return;
    }
    setExpandedOrderId(orderId);
    setOrderDetailsErrors((current) => ({ ...current, [orderId]: "" }));
    const requestKey = `${code}:${orderId}`;
    if (orderDetails[orderId] || pendingOrderDetails.current.has(requestKey)) return;

    const generation = orderDetailsRequestGeneration.current;
    pendingOrderDetails.current.add(requestKey);
    setOrderDetailsLoadingId(orderId);
    try {
      const details = await loadOrderDetails({ data: { code, orderId } });
      if (generation === orderDetailsRequestGeneration.current) setOrderDetails((current) => ({ ...current, [orderId]: details }));
    } catch (error) {
      if (generation === orderDetailsRequestGeneration.current) setOrderDetailsErrors((current) => ({
          ...current,
          [orderId]: error instanceof Error ? error.message : "Impossible de charger les détails de cette commande.",
        }));
    } finally {
      pendingOrderDetails.current.delete(requestKey);
      if (generation === orderDetailsRequestGeneration.current) setOrderDetailsLoadingId((current) => current === orderId ? null : current);
    }
  };

  const openUrgentIncomingOrder = (orderId: string) => {
    setIncomingOrdersOpen(true);
    setUrgentScrollOrderId(orderId);
    void toggleOrderDetails(orderId, true);
  };

  useEffect(() => {
    if (!urgentScrollOrderId || !incomingOrdersOpen || expandedOrderId !== urgentScrollOrderId) return;
    const target = document.getElementById(`restaurant-order-${urgentScrollOrderId}`);
    if (!target) return;
    target.focus({ preventScroll: true });
    target.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      block: "center",
    });
    setUrgentScrollOrderId(null);
  }, [expandedOrderId, incomingOrdersOpen, urgentScrollOrderId]);

  const queuedKey = "vivis_restaurant_offline_actions";
  const queueAction = (payload: { code: string; orderId: string; action: "accepter" | "preparer" | "prete"; minutes?: number }) => {
    const queue = JSON.parse(localStorage.getItem(queuedKey) || "[]");
    queue.push(payload);
    localStorage.setItem(queuedKey, JSON.stringify(queue));
  };
  const printAcceptedOrderInBackground = async (orderId: string) => {
    try {
      const settings = await loadPrinterSettings({ data: { code, scope: "restaurant" } });
      if (!settings.autoPrint) return;
      const printer = readLocalPrinterPreferences(code);
      if (printer.connectionType === "system") return;
      if (!isDirectPrinterConnected(printer.connectionType)) {
        toast.warning("Commande acceptée. L’imprimante n’est pas connectée ; le ticket reste disponible en réimpression manuelle.");
        return;
      }
      const details = await loadOrderDetails({ data: { code, orderId } });
      const device = await printToConnectedPrinter(createRestaurantReceipt(details), settings.paperWidth, printer.connectionType);
      toast.success(`Commande acceptée · ticket envoyé à ${device}`);
    } catch {
      toast.warning("Commande acceptée. L’impression automatique a échoué ; vous pouvez réimprimer le ticket depuis le détail.");
    }
  };
  const runAction = async (orderId: string, action: "accepter" | "preparer" | "prete") => {
    const payload = {
      code,
      orderId,
      action,
      ...(action === "preparer" ? { minutes: Number(minutes) } : {}),
    };
    setBusy(orderId + action);
    try {
      await act({ data: payload });
      await refresh();
      toast.success(action === "prete" ? "Commande prête" : "Action enregistrée");
      if (action === "accepter") void printAcceptedOrderInBackground(orderId);
    } catch (error) {
      if (!navigator.onLine) {
        queueAction(payload);
        toast.warning("Action mise en attente hors ligne");
      } else {
        toast.error(error instanceof Error ? error.message : "Action impossible");
      }
    } finally { setBusy(null); }
  };

  const confirmPayment = async (orderId: string) => {
    setBusy(`payment:${orderId}`);
    try {
      await verifyPayment({ data: { code, orderId } });
      await refresh();
      toast.success("Paiement direct confirmé");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Confirmation impossible");
    } finally { setBusy(null); }
  };

  useEffect(() => {
    const sync = async () => {
      const queue = JSON.parse(localStorage.getItem(queuedKey) || "[]");
      if (!queue.length) return;
      const remaining = [];
      for (const payload of queue) {
        if (payload.action === "refuser") continue;
        try { await act({ data: payload }); } catch { remaining.push(payload); }
      }
      localStorage.setItem(queuedKey, JSON.stringify(remaining));
      if (remaining.length === 0) await refresh();
    };
    const timer = setInterval(() => void sync(), 15000);
    return () => clearInterval(timer);
  }, []);

  const saveProfile = async () => {
    if (profileForm.name.trim().length < 2) {
      toast.error("Le nom du restaurant doit comporter au moins 2 caractères.");
      return;
    }
    const businessSpecialty = resolveBusinessSpecialtyValue(profileForm.businessSpecialty);
    if (Boolean(profileForm.businessCategory) !== Boolean(businessSpecialty)
      || (profileForm.businessCategory && !isBusinessSpecialtyForCategory(profileForm.businessCategory, businessSpecialty))) {
      toast.error("Choisissez ou saisissez une spécialité de 2 à 100 caractères pour cette catégorie.");
      return;
    }
    setBusy("profile");
    try {
      const profile = await updateProfile({
        data: {
          code,
          ...profileForm,
          businessCategory: profileForm.businessCategory || undefined,
          businessSpecialty: businessSpecialty || undefined,
          ...(restaurantLogo
            ? { logoBase64: restaurantLogo.base64, logoMimeType: restaurantLogo.mimeType }
            : {}),
        },
      });
      setRestaurantProfile(profile);
      onProfileUpdated?.(profile);
      setRestaurantLogo(null);
      toast.success("Profil du restaurant enregistré");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Enregistrement du profil impossible");
    } finally {
      setBusy(null);
    }
  };

  const setRestaurantMapPosition = (coordinate: MapCoordinate) => {
    setProfileForm((current) => ({ ...current, latitude: coordinate.lat, longitude: coordinate.lng }));
    setRestaurantLocationMessage("Position du restaurant enregistrée dans le formulaire.");
    void reverseGeocodeKorhogo(coordinate)
      .then((result) => {
        const nearbyQuarter = nearestAddressLabel(result);
        if (nearbyQuarter) {
          setProfileForm((current) => ({ ...current, quartier: current.quartier.trim() || nearbyQuarter }));
          setRestaurantLocationMessage(`Position reconnue près de ${nearbyQuarter}. Vérifiez le quartier avant d’enregistrer.`);
        }
      })
      .catch(() => setRestaurantLocationMessage("Position enregistrée. Le nom du quartier peut être saisi manuellement."));
  };

  const locateRestaurant = () => {
    if (!navigator.geolocation) {
      setRestaurantLocationMessage("Le GPS n’est pas disponible sur cet appareil.");
      return;
    }
    setRestaurantLocationBusy(true);
    setRestaurantLocationMessage("Recherche de la position du restaurant…");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setRestaurantMapPosition({ lat: position.coords.latitude, lng: position.coords.longitude });
        setRestaurantLocationBusy(false);
      },
      () => {
        setRestaurantLocationMessage("Position refusée. Touchez la carte ou placez le marqueur manuellement.");
        setRestaurantLocationBusy(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 },
    );
  };

  if (tab === "restaurant-profile") {
    return (
      <>
      <Card title="Informations du restaurant" managementTone="clients" leading={<UserRound aria-hidden="true" className="size-4" />}>
        <p className="mb-4 text-sm text-muted-foreground">
          Ces informations et votre logo seront visibles par les clients.
        </p>
        <div className="mb-5 flex items-center gap-4 rounded-2xl bg-secondary/60 p-4">
          {restaurantLogo ? (
            <img
              src={`data:${restaurantLogo.mimeType};base64,${restaurantLogo.base64}`}
              alt="Aperçu du logo"
              className="size-20 rounded-2xl object-cover"
            />
          ) : restaurantProfile?.logo_url ? (
            <img
              src={restaurantProfile.logo_url}
              alt="Logo actuel du restaurant"
              className="size-20 rounded-2xl object-cover"
            />
          ) : (
            <span className="flex size-20 items-center justify-center rounded-2xl bg-orange-100 text-orange-700">
              <UtensilsCrossed size={30} aria-hidden="true" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="font-bold">Logo du restaurant</p>
            <p className="mt-1 text-xs text-muted-foreground">
              JPG, PNG ou WebP. L’image est compressée avant son envoi.
            </p>
            <label
              htmlFor="restaurant-logo-upload"
              className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-primary px-3 py-2 text-sm font-bold text-primary-foreground"
            >
              <ImagePlus size={16} aria-hidden="true" />
              {restaurantLogo || restaurantProfile?.logo_url ? "Changer le logo" : "Ajouter un logo"}
            </label>
            <input
              id="restaurant-logo-upload"
              type="file"
              accept="image/*"
              aria-label="Choisir le logo du restaurant"
              className="sr-only"
              onChange={(event) => {
                const input = event.currentTarget;
                const file = input.files?.[0];
                if (file) void processRestaurantLogo(file);
                input.value = "";
              }}
            />
          </div>
          {restaurantLogo && (
            <button
              type="button"
              onClick={() => setRestaurantLogo(null)}
              className="text-xs font-semibold text-destructive"
            >
              Retirer
            </button>
          )}
        </div>
        <div className="space-y-3">
          <label className="block text-xs font-semibold text-muted-foreground">
            Nom du commerce
            <input
              value={profileForm.name}
              onChange={(event) => setProfileForm((current) => ({ ...current, name: event.target.value }))}
              maxLength={100}
              className="mt-1 w-full rounded-xl border bg-card px-3 py-2.5 text-sm text-foreground"
            />
          </label>
          <BusinessClassificationFields
            category={profileForm.businessCategory}
            specialty={profileForm.businessSpecialty}
            onCategoryChange={(value) => setProfileForm((current) => ({
              ...current,
              businessCategory: value,
              businessSpecialty: value ? defaultBusinessSpecialty(value) : "",
            }))}
            onSpecialtyChange={(value) => setProfileForm((current) => ({ ...current, businessSpecialty: value }))}
          />
          <label className="block text-xs font-semibold text-muted-foreground">
            Nom du gérant
            <input
              value={profileForm.managerName}
              onChange={(event) => setProfileForm((current) => ({ ...current, managerName: event.target.value }))}
              maxLength={100}
              className="mt-1 w-full rounded-xl border bg-card px-3 py-2.5 text-sm text-foreground"
            />
          </label>
          <label className="block text-xs font-semibold text-muted-foreground">
            Présentation
            <textarea
              value={profileForm.description}
              onChange={(event) => setProfileForm((current) => ({ ...current, description: event.target.value }))}
              maxLength={500}
              rows={3}
              placeholder="Présentez votre restaurant et votre cuisine"
              className="mt-1 w-full resize-y rounded-xl border bg-card px-3 py-2.5 text-sm text-foreground"
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold text-muted-foreground">
              Quartier
              <input
                value={profileForm.quartier}
                onChange={(event) => setProfileForm((current) => ({ ...current, quartier: event.target.value }))}
                maxLength={100}
                className="mt-1 w-full rounded-xl border bg-card px-3 py-2.5 text-sm text-foreground"
              />
            </label>
            <label className="text-xs font-semibold text-muted-foreground">
              Téléphone
              <input
                value={profileForm.phone}
                onChange={(event) => setProfileForm((current) => ({ ...current, phone: event.target.value }))}
                maxLength={30}
                className="mt-1 w-full rounded-xl border bg-card px-3 py-2.5 text-sm text-foreground"
              />
            </label>
          </div>
          <label className="block text-xs font-semibold text-muted-foreground">
            Adresse
            <input
              value={profileForm.address}
              onChange={(event) => setProfileForm((current) => ({ ...current, address: event.target.value }))}
              maxLength={200}
              className="mt-1 w-full rounded-xl border bg-card px-3 py-2.5 text-sm text-foreground"
            />
          </label>
          <label className="block text-xs font-semibold text-muted-foreground">
            Adresse postale <span className="font-normal text-muted-foreground">(facultatif)</span>
            <input
              value={profileForm.postalAddress}
              onChange={(event) => setProfileForm((current) => ({ ...current, postalAddress: event.target.value }))}
              maxLength={120}
              placeholder="Ex. BP 412 Korhogo"
              className="mt-1 w-full rounded-xl border bg-card px-3 py-2.5 text-sm text-foreground"
            />
          </label>
          <label className="block text-xs font-semibold text-muted-foreground">
            Repère de livraison
            <input
              value={profileForm.landmark}
              onChange={(event) => setProfileForm((current) => ({ ...current, landmark: event.target.value }))}
              maxLength={200}
              className="mt-1 w-full rounded-xl border bg-card px-3 py-2.5 text-sm text-foreground"
            />
          </label>
          <div className="space-y-2 rounded-2xl border border-border bg-background/60 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-foreground">Position du commerce</p>
                <p className="text-xs font-normal text-muted-foreground">Touchez la carte ou déplacez le repère pour préciser le point de retrait.</p>
              </div>
              <Button type="button" variant="outline" size="sm" disabled={restaurantLocationBusy} onClick={locateRestaurant}>
                <Navigation aria-hidden="true" className="size-4" />
                {restaurantLocationBusy ? "Recherche…" : "Utiliser le GPS"}
              </Button>
            </div>
            <KorhogoMap
              height="15rem"
              markers={profileForm.latitude !== null && profileForm.longitude !== null ? [{
                id: "restaurant",
                position: { lat: profileForm.latitude, lng: profileForm.longitude },
                label: profileForm.name || "Votre commerce",
                kind: "restaurant",
                draggable: true,
              }] : []}
              onMapClick={setRestaurantMapPosition}
              onMarkerDragEnd={(_id, coordinate) => setRestaurantMapPosition(coordinate)}
            />
            {profileForm.latitude !== null && profileForm.longitude !== null && (
              <p className="text-[11px] text-muted-foreground">GPS : {profileForm.latitude.toFixed(5)}, {profileForm.longitude.toFixed(5)}</p>
            )}
            {restaurantLocationMessage && <p role="status" className="text-xs text-muted-foreground">{restaurantLocationMessage}</p>}
          </div>
          <Button
            disabled={busy === "profile" || profileForm.name.trim().length < 2}
            onClick={() => void saveProfile()}
            className="w-full"
          >
            {busy === "profile" ? "Enregistrement…" : "Enregistrer le profil"}
          </Button>
        </div>
      </Card>
      {role === "restaurateur" && <ThermalPrinterSettings code={code} scope="restaurant" />}
      </>
    );
  }

  if (tab === "restaurant-sales") {
    if (role === "restaurateur_equipe") {
      return <Card title="Ventes restaurant" managementTone="finance" leading={<Wallet aria-hidden="true" className="size-4" />}><p className="text-sm text-muted-foreground">Les données financières sont réservées au responsable du restaurant.</p></Card>;
    }
    return (
      <Card title="Ventes restaurant" managementTone="finance" leading={<Wallet aria-hidden="true" className="size-4" />}>
        <div className="mb-4 rounded-xl border border-primary/20 bg-primary/5 p-4">
          {loadError && <p role="alert" className="mb-2 text-sm text-destructive">{loadError}</p>}
          <p className="text-sm font-semibold">Portefeuille restaurant · à reverser</p>
          <p className="mt-1 text-2xl font-extrabold text-primary">{restaurantSettlements ? fcfa(restaurantSettlements.due) : "Chargement…"}</p>
          {restaurantSettlements && restaurantSettlements.disputed > 0 && <p className="mt-1 text-xs text-destructive">En litige : {fcfa(restaurantSettlements.disputed)}</p>}
          <p className="mt-1 text-xs text-muted-foreground">Crédité après confirmation du paiement Wave par le livreur.</p>
          <p className="mt-1 text-xs text-muted-foreground">Ventes et historique actualisés automatiquement.</p>
        </div>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-muted p-3"><p className="text-xs text-muted-foreground">Aujourd'hui</p><b>{restaurantSales ? fcfa(restaurantSales.today) : "Chargement…"}</b></div>
          <div className="rounded-xl bg-muted p-3"><p className="text-xs text-muted-foreground">7 jours</p><b>{restaurantSales ? fcfa(restaurantSales.last7Days) : "Chargement…"}</b></div>
          <div className="rounded-xl bg-muted p-3"><p className="text-xs text-muted-foreground">30 jours</p><b>{restaurantSales ? fcfa(restaurantSales.last30Days) : "Chargement…"}</b></div>
        </div>
        {orders.some((order) => order.invoices?.length) && (
          <section className="mt-5 border-t pt-4" aria-label="Factures de prestation VIVIS">
            <h3 className="mb-2 font-semibold">Factures de livraison VIVIS</h3>
            <div className="space-y-3">
              {orders.filter((order) => order.invoices?.length).map((order) => (
                <div key={order.id} className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border bg-background/70 p-3">
                  <span className="min-w-0 break-all text-sm font-semibold">{order.ref}</span>
                  <OrderInvoiceActions invoices={order.invoices} audience="restaurant" />
                </div>
              ))}
            </div>
          </section>
        )}
      </Card>
    );
  }

  if (tab === "restaurant-menu") {
    const activeDishes = menu.filter((dish) => !dish.archived_at);
    const archivedDishes = menu.filter((dish) => dish.archived_at);
    const categoriesById = new Map(restaurantCategories.map((category) => [category.id, category]));
    const dishFamilyId = (dish: RestaurantDish) => {
      const categoryName = dish.categorie_id ? categoriesById.get(dish.categorie_id)?.nom : null;
      const canonicalCategory = resolveRestaurantMenuCategory(categoryName);
      return RESTAURANT_MENU_CATEGORY_GROUPS.find((group) =>
        group.categories.some((category) => category === canonicalCategory),
      )?.id ?? null;
    };
    const uncategorizedDishes = activeDishes.filter((dish) =>
      !dish.categorie_id || !categoriesById.has(dish.categorie_id),
    );
    const allCategoryTab = { id: "all", label: "Toutes", icon: UtensilsCrossed };
    const categoryTabs = [
      allCategoryTab,
      ...RESTAURANT_MENU_CATEGORY_GROUPS.map((group) => ({
        id: group.id,
        label: group.title,
        icon: group.icon,
      })),
      ...restaurantCategories
        .filter((category) => !resolveRestaurantMenuCategory(category.nom))
        .sort((left, right) => left.ordre - right.ordre || left.nom.localeCompare(right.nom))
        .map((category) => ({
          id: `custom:${category.id}`,
          label: category.nom,
          icon: UtensilsCrossed,
        })),
      ...(uncategorizedDishes.length > 0
        ? [{ id: "uncategorized", label: "Sans catégorie", icon: UtensilsCrossed }]
        : []),
    ];
    const selectedCategoryTab = categoryTabs.find((category) => category.id === activeRestaurantMenuCategory)
      ?? allCategoryTab;
    const selectedFamily = RESTAURANT_MENU_CATEGORY_GROUPS.find((group) => group.id === selectedCategoryTab.id);
    const selectedSubcategory = selectedFamily?.categories.find((category) => category === activeRestaurantMenuSubcategory) ?? "";
    const visibleDishes = activeDishes.filter((dish) => {
      if (selectedCategoryTab.id === "all") return true;
      if (selectedCategoryTab.id === "uncategorized") {
        return !dish.categorie_id || !categoriesById.has(dish.categorie_id);
      }
      if (selectedCategoryTab.id.startsWith("custom:")) {
        return dish.categorie_id === selectedCategoryTab.id.slice("custom:".length);
      }
      if (selectedFamily) {
        if (dishFamilyId(dish) !== selectedFamily.id) return false;
        if (!selectedSubcategory) return true;
        const categoryName = dish.categorie_id ? categoriesById.get(dish.categorie_id)?.nom : null;
        return resolveRestaurantMenuCategory(categoryName) === selectedSubcategory;
      }
      return false;
    });
    const visibleDishGroups = visibleDishes.reduce<Array<{ id: string; title: string; dishes: RestaurantDish[] }>>((groups, dish) => {
      const category = dish.categorie_id ? categoriesById.get(dish.categorie_id) : null;
      const groupId = category?.id ?? "uncategorized";
      const title = category
        ? resolveRestaurantMenuCategory(category.nom) ?? category.nom
        : "Sans catégorie";
      const existingGroup = groups.find((group) => group.id === groupId);
      if (existingGroup) existingGroup.dishes.push(dish);
      else groups.push({ id: groupId, title, dishes: [dish] });
      return groups;
    }, []);
    const dishValidationIssues: FormValidationIssue[] = [
      ...(!dishName.trim() ? [{ id: "restaurant-dish-name", label: "Nom du plat", message: "Saisissez le nom du plat." }] : []),
      ...(!dishPrice || !Number.isInteger(Number(dishPrice)) || Number(dishPrice) <= 0 ? [{ id: "restaurant-dish-price", label: "Prix", message: "Saisissez un prix supérieur à 0 F CFA." }] : []),
      ...(!Number.isInteger(preparationMinutes) || preparationMinutes < 1 || preparationMinutes > 240 ? [{ id: dishPreparation === "custom" ? "restaurant-dish-custom-preparation" : "restaurant-dish-preparation", label: "Temps de préparation", message: "Indiquez un temps entre 1 et 240 minutes." }] : []),
      ...(dishCategory === "__new__" && !newDishCategory.trim() ? [{ id: "restaurant-dish-new-category", label: "Nouvelle catégorie", message: "Saisissez le nom de la catégorie." }] : []),
      ...(promotionError ? [{ id: "restaurant-dish-promotion-price", label: "Promotion", message: promotionError }] : []),
    ];
    const dishIssueFor = (id: string) => dishValidationIssues.find((issue) => issue.id === id);
    const showDishIssue = (id: string) => dishValidationAttempted || Boolean(dishTouchedFields[id]);
    const markDishTouched = (id: string) => setDishTouchedFields((current) => ({ ...current, [id]: true }));
    const addDish = async () => {
      const category = dishCategory === "__new__" ? newDishCategory : dishCategory;
      setDishValidationAttempted(true);
      if (dishValidationIssues.length > 0) {
        focusFirstInvalidField(dishValidationIssues);
        return;
      }
      setDishFormError("");
      setBusy("dish");
      const editing = editingDishId !== null;
      try {
        await saveDish({ data: {
          code,
          ...(editingDishId ? { dishId: editingDishId } : {}),
          name: dishName,
          description: dishDescription,
          category,
          ingredients: dishIngredients,
          portion: dishPortion,
          price: Number(dishPrice),
          promotionPrice,
          promotionStartsAt: promotionPrice !== null && dishPromotionStart
            ? new Date(dishPromotionStart).toISOString()
            : null,
          promotionEndsAt: promotionPrice !== null && dishPromotionEnd
            ? new Date(dishPromotionEnd).toISOString()
            : null,
          featured: dishFeatured,
          preparation: preparationMinutes,
          ...(dishPhoto ? { photoBase64: dishPhoto.base64, photoMimeType: dishPhoto.mimeType } : {}),
        } });
        resetDishForm();
        await refresh();
        toast.success(editing ? "Plat modifié" : "Plat ajouté");
      } catch (error) {
        const message = error instanceof Error ? error.message : "Ajout impossible";
        setDishFormError(message);
        toast.error(message);
      }
      finally { setBusy(null); }
    };
    const addDishOption = async (dishId: string) => {
      if (!optionName.trim() || !optionPrice) return;
      setBusy(`option:add:${dishId}`);
      try {
        await saveOption({ data: { code, dishId, name: optionName.trim(), type: optionType, price: Number(optionPrice) } });
        setOptionName("");
        setOptionPrice("");
        setOptionType("supplement");
        await refreshMenu();
        toast.success("Accompagnement ajouté");
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Option non enregistrée");
      } finally {
        setBusy(null);
      }
    };
    const editDishOption = (option: RestaurantOption) => {
      setEditingOptionId(option.id);
      setOptionEditName(option.nom);
      setOptionEditPrice(String(option.prix_additionnel));
      setOptionEditType(option.type === "taille" || option.type === "accompagnement" ? option.type : "supplement");
    };
    const saveDishOptionEdit = async (dishId: string) => {
      if (!editingOptionId || !optionEditName.trim() || !optionEditPrice) return;
      setBusy(`option:edit:${editingOptionId}`);
      try {
        await updateOption({ data: {
          code,
          dishId,
          optionId: editingOptionId,
          name: optionEditName.trim(),
          price: Number(optionEditPrice),
          type: optionEditType,
        } });
        setEditingOptionId(null);
        await refreshMenu();
        toast.success("Accompagnement modifié");
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Impossible de modifier l’accompagnement");
      } finally {
        setBusy(null);
      }
    };
    const removeDishOption = async (dishId: string, option: RestaurantOption) => {
      setBusy(`option:delete:${option.id}`);
      try {
        await deleteOption({ data: { code, dishId, optionId: option.id } });
        if (editingOptionId === option.id) setEditingOptionId(null);
        await refreshMenu();
        toast.success("Accompagnement supprimé");
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Impossible de supprimer l’accompagnement");
      } finally {
        setBusy(null);
      }
    };
    const changeDishOptionAvailability = async (dishId: string, option: RestaurantOption) => {
      setBusy(`option:availability:${option.id}`);
      try {
        await toggleOption({ data: { code, dishId, optionId: option.id, available: !option.actif } });
        await refreshMenu();
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Impossible de modifier la disponibilité");
      } finally {
        setBusy(null);
      }
    };
    const editingDish = menu.find((dish) => dish.id === editingDishId) ?? null;
    const dishFormPanel = (
          <div className="overflow-hidden rounded-3xl border bg-card shadow-sm">
            <div className="flex min-h-16 items-center justify-between gap-2 px-2 py-2 sm:gap-4 sm:px-4">
              {editingDishId ? (
                <div className="flex min-h-12 min-w-0 flex-1 items-center px-3">
                  <DialogTitle className="truncate text-left">Modifier {dishName}</DialogTitle>
                </div>
              ) : (
                <button
                  type="button"
                  aria-expanded={dishFormOpen}
                  onClick={() => setDishFormOpen((isOpen) => !isOpen)}
                  className="flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-full px-3 text-left text-sm font-bold text-foreground transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:text-base"
                >
                  <ChevronRight aria-hidden="true" className={`size-5 shrink-0 transition-transform ${dishFormOpen ? "rotate-90" : ""}`} />
                  <span className="truncate">Ajouter un plat</span>
                </button>
              )}
              {!editingDishId && role === "restaurateur" && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setMenuImportOpen(true)}
                  className="min-h-11 shrink-0 rounded-2xl bg-emerald-100 px-3 text-xs text-emerald-950 shadow-sm hover:bg-emerald-200 sm:px-5 sm:text-sm"
                >
                  <Upload aria-hidden="true" className="size-4" /> Importer un menu
                </Button>
              )}
            </div>
            {!editingDishId && role === "restaurateur" && (
              <MenuImportDialog
                code={code}
                open={menuImportOpen}
                onOpenChange={setMenuImportOpen}
                onPublished={refreshPublishedMenu}
              />
            )}
            {dishFormOpen && (
              <div className="space-y-3 border-t p-3">
                <div className="grid grid-cols-[1fr_110px] gap-2">
                  <FormFieldFeedback id="restaurant-dish-name" label="Nom du plat" required value={dishName} error={showDishIssue("restaurant-dish-name") ? dishIssueFor("restaurant-dish-name")?.message : undefined} valid={Boolean(dishName.trim())}>
                    <input required value={dishName} onBlur={() => markDishTouched("restaurant-dish-name")} onChange={(e) => setDishName(e.target.value)} maxLength={80} placeholder="Ex. Poulet braisé" className="mt-1 w-full rounded-xl border bg-card px-3 py-2 text-sm text-foreground" />
                  </FormFieldFeedback>
                  <FormFieldFeedback id="restaurant-dish-price" label="Prix (FCFA)" required value={dishPrice} error={showDishIssue("restaurant-dish-price") ? dishIssueFor("restaurant-dish-price")?.message : undefined} valid={Boolean(dishPrice && Number(dishPrice) > 0)}>
                    <input required value={dishPrice} onBlur={() => markDishTouched("restaurant-dish-price")} onChange={(e) => setDishPrice(e.target.value.replace(/\D/g, ""))} inputMode="numeric" placeholder="2500" className="mt-1 w-full rounded-xl border bg-card px-3 py-2 text-sm text-foreground" />
                  </FormFieldFeedback>
                </div>
                <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-3">
                  <p className="mb-2 text-sm font-bold text-rose-800">Réduction / promotion</p>
                  <div className="grid gap-2 sm:grid-cols-3">
                    <FormFieldFeedback id="restaurant-dish-promotion-price" label="Prix promotionnel (FCFA)" value={dishPromotionPrice} error={showDishIssue("restaurant-dish-promotion-price") ? promotionError || undefined : undefined} valid={Boolean(dishPromotionPrice && !promotionError)}>
                      <input
                        value={dishPromotionPrice}
                        onChange={(event) => {
                          setDishPromotionPrice(event.target.value.replace(/\D/g, ""));
                          setDishFormError("");
                        }}
                        onBlur={() => markDishTouched("restaurant-dish-promotion-price")}
                        inputMode="numeric"
                        placeholder="Facultatif"
                        className="mt-1 w-full rounded-xl border bg-card px-3 py-2 text-sm text-foreground"
                      />
                    </FormFieldFeedback>
                    <label className="text-xs font-semibold text-muted-foreground">
                      Début de l’offre
                      <input
                        type="datetime-local"
                        value={dishPromotionStart}
                        disabled={!dishPromotionPrice}
                        onChange={(event) => setDishPromotionStart(event.target.value)}
                        className="mt-1 w-full rounded-xl border bg-card px-2 py-2 text-xs text-foreground disabled:opacity-50"
                      />
                    </label>
                    <label className="text-xs font-semibold text-muted-foreground">
                      Fin de l’offre
                      <input
                        type="datetime-local"
                        value={dishPromotionEnd}
                        disabled={!dishPromotionPrice}
                        onChange={(event) => setDishPromotionEnd(event.target.value)}
                        className="mt-1 w-full rounded-xl border bg-card px-2 py-2 text-xs text-foreground disabled:opacity-50"
                      />
                    </label>
                  </div>
                  {promotionError && <p role="alert" className="mt-2 text-xs font-semibold text-rose-700">{promotionError}</p>}
                </div>
                <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-3">
                  <input
                    type="checkbox"
                    checked={dishFeatured}
                    onChange={(event) => setDishFeatured(event.target.checked)}
                    className="mt-0.5 size-4 accent-amber-600"
                  />
                  <span>
                    <span className="block text-sm font-bold text-amber-950">Mettre ce plat à l’affiche</span>
                    <span className="mt-0.5 block text-xs text-amber-800">Il apparaîtra en tête du menu public.</span>
                  </span>
                </label>
                {dishFormError && <p role="alert" className="text-sm text-destructive">{dishFormError}</p>}
                <FormFieldFeedback id="restaurant-dish-description" label="Description" value={dishDescription}>
                  <textarea value={dishDescription} onChange={(e) => setDishDescription(e.target.value)} maxLength={500} placeholder="Décrivez le plat et sa préparation" rows={2} className="mt-1 w-full resize-y rounded-xl border bg-card px-3 py-2 text-sm text-foreground" />
                </FormFieldFeedback>
                <div className="grid grid-cols-[1fr_120px] gap-2">
                  <FormFieldFeedback id="restaurant-dish-category" label="Catégorie" value={dishCategory} valid={Boolean(dishCategory && dishCategory !== "__new__")}>
                    <select value={dishCategory} onChange={(e) => setDishCategory(e.target.value)} className="mt-1 w-full rounded-xl border bg-card px-3 py-2 text-sm text-foreground">
                      <option value="">Sans catégorie</option>
                      {availableDishCategoriesByGroup.map((group) => <optgroup key={group.id} label={group.title}>
                        {group.categories.map((category) => <option key={category} value={category}>{category}</option>)}
                      </optgroup>)}
                      {availableCustomDishCategories.length > 0 && <optgroup label="Catégories personnalisées">
                        {availableCustomDishCategories.map((category) => <option key={category} value={category}>{category}</option>)}
                      </optgroup>}
                      <option value="__new__">Créer une catégorie</option>
                    </select>
                  </FormFieldFeedback>
                  <FormFieldFeedback id="restaurant-dish-preparation" label="Préparation" required value={dishPreparation} error={showDishIssue("restaurant-dish-preparation") ? dishIssueFor("restaurant-dish-preparation")?.message : undefined} valid={dishPreparation !== "custom" || (Number.isInteger(preparationMinutes) && preparationMinutes >= 1 && preparationMinutes <= 240)}>
                    <select value={dishPreparation} onChange={(e) => setDishPreparation(e.target.value)} className="mt-1 w-full rounded-xl border bg-card px-3 py-2 text-sm text-foreground">
                      {[10, 15, 20, 30, 45, 60].map((minutes) => <option key={minutes} value={minutes}>{minutes} min</option>)}
                      <option value="custom">Autre</option>
                    </select>
                  </FormFieldFeedback>
                </div>
                {dishCategory === "__new__" && (
                  <FormFieldFeedback id="restaurant-dish-new-category" label="Nouvelle catégorie" required value={newDishCategory} error={showDishIssue("restaurant-dish-new-category") ? dishIssueFor("restaurant-dish-new-category")?.message : undefined} valid={Boolean(newDishCategory.trim())}>
                    <input required value={newDishCategory} onBlur={() => markDishTouched("restaurant-dish-new-category")} onChange={(e) => setNewDishCategory(e.target.value)} maxLength={80} placeholder="Ex. Plats du jour" className="mt-1 w-full rounded-xl border bg-card px-3 py-2 text-sm text-foreground" />
                  </FormFieldFeedback>
                )}
                {dishPreparation === "custom" && (
                  <FormFieldFeedback id="restaurant-dish-custom-preparation" label="Temps en minutes (1 à 240)" required value={customPreparation} error={showDishIssue("restaurant-dish-custom-preparation") ? dishIssueFor("restaurant-dish-custom-preparation")?.message : undefined} valid={Number.isInteger(preparationMinutes) && preparationMinutes >= 1 && preparationMinutes <= 240}>
                    <input required value={customPreparation} onBlur={() => markDishTouched("restaurant-dish-custom-preparation")} onChange={(e) => setCustomPreparation(e.target.value.replace(/\D/g, "").slice(0, 3))} type="number" min={1} max={240} inputMode="numeric" className="mt-1 w-full rounded-xl border bg-card px-3 py-2 text-sm text-foreground" />
                  </FormFieldFeedback>
                )}
                <FormFieldFeedback id="restaurant-dish-ingredients" label="Ingrédients et allergènes" value={dishIngredients}>
                  <textarea value={dishIngredients} onChange={(e) => setDishIngredients(e.target.value)} maxLength={500} placeholder="Ex. poulet, tomate, arachides" rows={2} className="mt-1 w-full resize-y rounded-xl border bg-card px-3 py-2 text-sm text-foreground" />
                </FormFieldFeedback>
                <FormFieldFeedback id="restaurant-dish-portion" label="Taille ou portion" value={dishPortion}>
                  <input value={dishPortion} onChange={(e) => setDishPortion(e.target.value)} list="restaurant-dish-portions" maxLength={80} placeholder="Ex. 1 personne, 350 g" className="mt-1 w-full rounded-xl border bg-card px-3 py-2 text-sm text-foreground" />
                </FormFieldFeedback>
                <datalist id="restaurant-dish-portions">
                  <option value="1 personne" />
                  <option value="2 personnes" />
                  <option value="À partager" />
                </datalist>
                <div>
                  <p className="mb-1 text-xs font-semibold text-muted-foreground">Photo du plat (facultative)</p>
                  <label
                    htmlFor="restaurant-dish-photo-upload"
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const file = e.dataTransfer.files[0];
                      if (file) void processDishPhoto(file);
                    }}
                    className="flex cursor-pointer items-center gap-3 rounded-2xl border-2 border-dashed border-primary/40 bg-primary/5 p-4 transition-colors hover:bg-primary/10 focus-within:ring-2 focus-within:ring-primary"
                  >
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                      <ImagePlus size={22} aria-hidden="true" />
                    </span>
                    <span>
                      <span className="block text-sm font-bold text-foreground">Ajouter une photo</span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">Touchez pour choisir sur votre appareil, ou déposez une image ici.</span>
                    </span>
                    <input
                      id="restaurant-dish-photo-upload"
                      type="file"
                      accept="image/*"
                      aria-label="Choisir une photo du plat"
                      onChange={(e) => {
                        const input = e.currentTarget;
                        const file = input.files?.[0];
                        if (file) void processDishPhoto(file);
                        input.value = "";
                      }}
                      className="sr-only"
                    />
                  </label>
                  <p className="mt-1 text-xs text-muted-foreground">JPG, PNG ou WebP. Compression automatique avant l’envoi.</p>
                </div>
                {dishPhoto && (
                  <div className="flex items-center gap-3">
                    <img src={`data:${dishPhoto.mimeType};base64,${dishPhoto.base64}`} alt="Aperçu du plat" className="size-16 rounded-xl object-cover" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{dishPhoto.name}</p>
                      <p className="text-xs text-success">Photo prête à être enregistrée</p>
                    </div>
                    <button type="button" onClick={() => setDishPhoto(null)} className="text-xs font-semibold text-destructive">Retirer</button>
                  </div>
                )}
                {!dishPhoto && editingDishId && menu.find((dish) => dish.id === editingDishId)?.photo_url && (
                  <div className="flex items-center gap-3">
                    <ResponsiveStorageImage src={menu.find((dish) => dish.id === editingDishId)?.photo_url ?? ""} alt={`Photo actuelle de ${dishName}`} loading="lazy" decoding="async" sizes="64px" className="size-16 rounded-xl object-cover" />
                    <p className="text-xs text-muted-foreground">Photo actuelle, choisissez une nouvelle photo pour la remplacer.</p>
                  </div>
                )}
                <FormValidationSummary issues={dishValidationAttempted ? dishValidationIssues : []} />
                <button
                  disabled={busy === "dish"}
                  onClick={addDish}
                  className="w-full rounded-xl bg-primary py-2.5 font-bold text-primary-foreground disabled:cursor-wait disabled:opacity-50"
                >
                  {busy === "dish" ? "Enregistrement…" : editingDishId ? "Enregistrer les modifications" : "Ajouter le plat"}
                </button>
                {editingDishId && (
                  <button type="button" onClick={resetDishForm} className="w-full rounded-xl border py-2.5 text-sm font-semibold">
                    Annuler la modification
                  </button>
                )}
              </div>
            )}
          </div>
    );
    return (
      <div className="space-y-3">
        {role !== "restaurateur_equipe" && !editingDishId && dishFormPanel}
        {role !== "restaurateur_equipe" && editingDish && typeof document !== "undefined" && createPortal(
          <div
            onClick={(event) => { if (event.target === event.currentTarget) resetDishForm(); }}
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              width: "100vw",
              height: "100vh",
              backgroundColor: "rgba(0, 0, 0, 0.6)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "20px",
              zIndex: 99999,
              transform: "none",
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="restaurant-dish-edit-title"
              aria-describedby="restaurant-dish-edit-description"
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.stopPropagation();
                  resetDishForm();
                  return;
                }
                if (event.key !== "Tab") return;
                const focusable = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])"));
                const first = focusable[0];
                const last = focusable[focusable.length - 1];
                if (event.shiftKey && document.activeElement === first) {
                  event.preventDefault();
                  last?.focus();
                } else if (!event.shiftKey && document.activeElement === last) {
                  event.preventDefault();
                  first?.focus();
                }
              }}
              style={{
                position: "relative",
                top: "auto",
                left: "auto",
                transform: "none",
                width: "100%",
                maxWidth: "520px",
                maxHeight: "88vh",
                overflow: "hidden",
                borderRadius: "20px",
                padding: 0,
                boxShadow: "0 20px 40px rgba(0,0,0,0.25)",
                backgroundColor: "var(--bg-surface)",
                color: "var(--text-primary)",
                display: "flex",
                flexDirection: "column",
              }}
            >
              <header style={{ flexShrink: 0, padding: "20px 24px", backgroundColor: "var(--bg-surface)", borderBottom: "1px solid var(--border-color)" }}>
                    <div className="flex items-center gap-3">
                      {dishPhoto ? (
                        <img src={`data:${dishPhoto.mimeType};base64,${dishPhoto.base64}`} alt={`Aperçu de ${dishName || editingDish.nom}`} className="size-14 shrink-0 rounded-2xl object-cover" />
                      ) : editingDish.photo_url ? (
                        <ResponsiveStorageImage src={editingDish.photo_url} alt={`Photo de ${editingDish.nom}`} loading="lazy" decoding="async" sizes="64px" className="size-14 shrink-0 rounded-2xl object-cover" />
                      ) : (
                        <span aria-hidden="true" className="grid size-14 shrink-0 place-items-center rounded-2xl bg-muted text-muted-foreground"><UtensilsCrossed className="size-6" /></span>
                      )}
                      <div className="min-w-0 flex-1">
                        <h2 id="restaurant-dish-edit-title" className="truncate text-left text-lg font-semibold leading-tight sm:text-xl">{dishName || editingDish.nom}</h2>
                        <p id="restaurant-dish-edit-description" className="mt-1 text-left text-sm text-muted-foreground">Modification du plat et de ses accompagnements</p>
                      </div>
                      <div className="flex shrink-0 flex-col items-center gap-1">
                        <Switch
                          checked={editingDish.disponible}
                          disabled={busy === `availability:${editingDish.id}`}
                          onCheckedChange={() => void changeDishAvailability(editingDish)}
                          aria-label={editingDish.disponible ? "Rendre le plat indisponible" : "Rendre le plat disponible"}
                          className="data-[state=checked]:bg-success"
                        />
                        <span className={`text-[11px] font-semibold ${editingDish.disponible ? "text-success" : "text-muted-foreground"}`}>
                          {editingDish.disponible ? "Disponible" : "Indisponible"}
                        </span>
                      </div>
                      <button
                        ref={dishEditCloseButtonRef}
                        type="button"
                        autoFocus
                        onClick={resetDishForm}
                        aria-label="Fermer la fenêtre d’édition"
                        style={{ width: 40, height: 40, flexShrink: 0, borderRadius: 12, border: "1px solid var(--border-color)", display: "grid", placeItems: "center", backgroundColor: "var(--bg-surface)", color: "var(--text-primary)", cursor: "pointer" }}
                      >
                        <X aria-hidden="true" className="size-5" />
                      </button>
                    </div>
              </header>

                  <div className="space-y-5" style={{ minHeight: 0, flex: 1, overflowY: "auto", padding: "20px 24px" }}>
                    <section aria-label="Informations du plat" className="space-y-3">
                      <div className="grid gap-3 sm:grid-cols-[minmax(0,1.5fr)_minmax(9rem,0.8fr)]">
                        <label className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>Nom du plat
                          <input value={dishName} onChange={(event) => setDishName(event.target.value)} maxLength={80} placeholder="Ex. Poulet braisé" className="mt-1.5 min-h-11 w-full rounded-xl border px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary" style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-color)", color: "var(--text-primary)" }} />
                        </label>
                        <label className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>Prix (F CFA)
                          <input value={dishPrice} onChange={(event) => setDishPrice(event.target.value.replace(/\D/g, ""))} inputMode="numeric" placeholder="6000" className="mt-1.5 min-h-11 w-full rounded-xl border px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary" style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-color)", color: "var(--text-primary)" }} />
                        </label>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-3">
                        <label className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>Temps de préparation
                          <select value={dishPreparation} onChange={(event) => setDishPreparation(event.target.value)} className="mt-1.5 min-h-11 w-full rounded-xl border px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary" style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-color)", color: "var(--text-primary)" }}>
                            {[10, 15, 20, 30, 45, 60].map((minutes) => <option key={minutes} value={minutes}>{minutes} min</option>)}
                            <option value="custom">Autre durée</option>
                          </select>
                        </label>
                        <label className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>Nombre de personnes / portion
                          <input value={dishPortion} onChange={(event) => setDishPortion(event.target.value)} list="restaurant-dish-edit-portions" maxLength={80} placeholder="Ex. 1 personne" className="mt-1.5 min-h-11 w-full rounded-xl border px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary" style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-color)", color: "var(--text-primary)" }} />
                          <datalist id="restaurant-dish-edit-portions"><option value="1 personne" /><option value="2 personnes" /><option value="À partager" /></datalist>
                        </label>
                        <label className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>Catégorie
                          <select value={dishCategory} onChange={(event) => setDishCategory(event.target.value)} className="mt-1.5 min-h-11 w-full rounded-xl border px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary" style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-color)", color: "var(--text-primary)" }}>
                            <option value="">Sans catégorie</option>
                            {availableDishCategoriesByGroup.map((group) => <optgroup key={group.id} label={group.title}>{group.categories.map((category) => <option key={category} value={category}>{category}</option>)}</optgroup>)}
                            {availableCustomDishCategories.length > 0 && <optgroup label="Catégories personnalisées">{availableCustomDishCategories.map((category) => <option key={category} value={category}>{category}</option>)}</optgroup>}
                            <option value="__new__">Créer une catégorie</option>
                          </select>
                        </label>
                      </div>
                      {dishPreparation === "custom" && (
                        <label className="block text-xs font-semibold" style={{ color: "var(--text-primary)" }}>Temps en minutes (1 à 240)
                          <input value={customPreparation} onChange={(event) => setCustomPreparation(event.target.value.replace(/\D/g, "").slice(0, 3))} type="number" min={1} max={240} inputMode="numeric" className="mt-1.5 min-h-11 w-full rounded-xl border px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary" style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-color)", color: "var(--text-primary)" }} />
                        </label>
                      )}
                      {dishCategory === "__new__" && (
                        <label className="block text-xs font-semibold" style={{ color: "var(--text-primary)" }}>Nom de la nouvelle catégorie
                          <input value={newDishCategory} onChange={(event) => setNewDishCategory(event.target.value)} maxLength={80} placeholder="Ex. Plats du jour" className="mt-1.5 min-h-11 w-full rounded-xl border px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary" style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-color)", color: "var(--text-primary)" }} />
                        </label>
                      )}
                      <label className="block text-xs font-semibold" style={{ color: "var(--text-primary)" }}>Description
                        <textarea value={dishDescription} onChange={(event) => setDishDescription(event.target.value)} maxLength={500} rows={2} placeholder="Décrivez le plat" className="mt-1.5 w-full resize-y rounded-xl border px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary" style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-color)", color: "var(--text-primary)" }} />
                      </label>
                      <label className="block text-xs font-semibold" style={{ color: "var(--text-primary)" }}>Ingrédients et allergènes
                        <textarea value={dishIngredients} onChange={(event) => setDishIngredients(event.target.value)} maxLength={500} rows={2} placeholder="Ex. poulet, tomate, arachides" className="mt-1.5 w-full resize-y rounded-xl border px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary" style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-color)", color: "var(--text-primary)" }} />
                      </label>
                    </section>

                    <section className="space-y-2" aria-label="Photo du plat">
                      <p className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>Photo</p>
                      <label htmlFor="restaurant-dish-edit-photo-upload" className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-dashed px-3 py-2 text-sm font-semibold focus-within:ring-2 focus-within:ring-primary" style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-color)", color: "var(--text-primary)" }}>
                        <ImagePlus aria-hidden="true" className="size-5 shrink-0" />
                        <span>{dishPhoto ? "Choisir une autre photo" : "Remplacer la photo du plat"}</span>
                        <input id="restaurant-dish-edit-photo-upload" type="file" accept="image/*" aria-label="Choisir une nouvelle photo du plat" onChange={(event) => { const input = event.currentTarget; const file = input.files?.[0]; if (file) void processDishPhoto(file); input.value = ""; }} className="sr-only" />
                      </label>
                      <div className="flex items-center gap-3">
                        {dishPhoto ? <img src={`data:${dishPhoto.mimeType};base64,${dishPhoto.base64}`} alt="Aperçu de la nouvelle photo" className="size-14 rounded-xl object-cover" /> : editingDish.photo_url ? <ResponsiveStorageImage src={editingDish.photo_url} alt={`Photo actuelle de ${editingDish.nom}`} loading="lazy" decoding="async" sizes="56px" className="size-14 rounded-xl object-cover" /> : null}
                        <span className="min-w-0 flex-1 text-xs text-muted-foreground">{dishPhoto ? "Nouvelle photo prête à enregistrer." : editingDish.photo_url ? "La photo actuelle sera conservée." : "Aucune photo enregistrée."}</span>
                        {dishPhoto && <button type="button" onClick={() => setDishPhoto(null)} className="min-h-10 rounded-lg px-2 text-xs font-semibold text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">Retirer</button>}
                      </div>
                    </section>

                    <section className="space-y-3 rounded-2xl border p-3" style={{ borderColor: "var(--border-color)" }} aria-labelledby="restaurant-dish-options-title">
                      <div>
                        <h3 id="restaurant-dish-options-title" className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>Accompagnements et suppléments</h3>
                        <p className="mt-1 text-xs text-muted-foreground">Gérez les options et leurs prix pour ce plat.</p>
                      </div>
                      {(editingDish.options ?? []).length === 0 ? <p className="rounded-xl bg-muted/50 p-3 text-sm text-muted-foreground">Aucun accompagnement ou supplément.</p> : (
                        <ul className="space-y-2">
                          {(editingDish.options ?? []).map((option) => (
                            <li key={option.id} className="rounded-xl border p-3" style={{ borderColor: "var(--border-color)" }}>
                              {editingOptionId === option.id ? (
                                <div className="grid min-w-0 gap-2 sm:grid-cols-2">
                                  <input aria-label="Nom de l’accompagnement" value={optionEditName} onChange={(event) => setOptionEditName(event.target.value)} maxLength={80} className="min-h-10 w-full min-w-0 rounded-lg border px-3 text-sm sm:col-span-2" style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-color)", color: "var(--text-primary)" }} />
                                  <input aria-label="Prix additionnel en F CFA" value={optionEditPrice} onChange={(event) => setOptionEditPrice(event.target.value.replace(/\D/g, ""))} inputMode="numeric" className="min-h-10 w-full min-w-0 rounded-lg border px-3 text-sm" style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-color)", color: "var(--text-primary)" }} />
                                  <select aria-label="Type d’accompagnement" value={optionEditType} onChange={(event) => setOptionEditType(event.target.value as typeof optionEditType)} className="min-h-10 w-full min-w-0 rounded-lg border px-3 text-sm" style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-color)", color: "var(--text-primary)" }}><option value="supplement">Supplément</option><option value="accompagnement">Accompagnement</option><option value="taille">Taille</option></select>
                                  <div className="flex min-w-0 flex-col gap-2 sm:col-span-2 sm:flex-row sm:justify-end">
                                    <Button type="button" size="sm" disabled={busy === `option:edit:${option.id}` || !optionEditName.trim() || !optionEditPrice} onClick={() => void saveDishOptionEdit(editingDish.id)} className="min-h-10 w-full sm:w-auto">Enregistrer</Button>
                                    <Button type="button" size="sm" variant="outline" onClick={() => setEditingOptionId(null)} className="min-h-10 w-full sm:w-auto">Annuler</Button>
                                  </div>
                                </div>
                              ) : (
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="min-w-0 flex-1 text-sm font-medium" style={{ color: "var(--text-primary)" }}>{option.nom} <span className="text-muted-foreground">({option.type}) · +{fcfa(option.prix_additionnel)}</span></span>
                                  <button type="button" disabled={busy === `option:availability:${option.id}`} onClick={() => void changeDishOptionAvailability(editingDish.id, option)} className={`min-h-10 rounded-full border px-3 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${option.actif ? "border-success/30 text-success" : "border-border text-muted-foreground"}`} aria-label={`${option.actif ? "Désactiver" : "Activer"} ${option.nom}`}>{option.actif ? "Disponible" : "Indisponible"}</button>
                                  <button type="button" onClick={() => editDishOption(option)} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" style={{ borderColor: "var(--border-color)", color: "var(--text-primary)" }}><Pencil aria-hidden="true" className="size-3.5" /> Modifier</button>
                                  <button type="button" disabled={busy === `option:delete:${option.id}`} onClick={() => void removeDishOption(editingDish.id, option)} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-destructive/30 px-3 text-xs font-semibold text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive disabled:opacity-50"><Trash2 aria-hidden="true" className="size-3.5" /> Supprimer</button>
                                </div>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                      <div className="grid min-w-0 gap-2 rounded-xl border border-dashed p-3 sm:grid-cols-2" style={{ borderColor: "var(--border-color)" }}>
                        <input aria-label="Nom du nouvel accompagnement ou supplément" value={optionName} onChange={(event) => setOptionName(event.target.value)} maxLength={80} placeholder="Nom" className="min-h-10 w-full min-w-0 rounded-lg border px-3 text-sm sm:col-span-2" style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-color)", color: "var(--text-primary)" }} />
                        <input aria-label="Prix additionnel en F CFA" value={optionPrice} onChange={(event) => setOptionPrice(event.target.value.replace(/\D/g, ""))} inputMode="numeric" placeholder="Prix (+ F)" className="min-h-10 w-full min-w-0 rounded-lg border px-3 text-sm" style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-color)", color: "var(--text-primary)" }} />
                        <select aria-label="Type de la nouvelle option" value={optionType} onChange={(event) => setOptionType(event.target.value as typeof optionType)} className="min-h-10 w-full min-w-0 rounded-lg border px-3 text-sm" style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-color)", color: "var(--text-primary)" }}><option value="supplement">Supplément</option><option value="accompagnement">Accompagnement</option><option value="taille">Taille</option></select>
                        <Button type="button" disabled={busy === `option:add:${editingDish.id}` || !optionName.trim() || !optionPrice} onClick={() => void addDishOption(editingDish.id)} className="min-h-10 w-full sm:col-span-2 sm:justify-self-end sm:w-auto"><Plus aria-hidden="true" className="size-4" /> Ajouter</Button>
                      </div>
                    </section>

                    <section className="space-y-3 rounded-2xl border p-3" style={{ borderColor: "var(--border-color)" }} aria-label="Promotion et mise en avant">
                      <p className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>Promotion et mise en avant</p>
                      <div className="grid gap-2 sm:grid-cols-3">
                        <label className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>Prix promotionnel (F CFA)
                          <input value={dishPromotionPrice} onChange={(event) => setDishPromotionPrice(event.target.value.replace(/\D/g, ""))} inputMode="numeric" placeholder="Facultatif" className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-color)", color: "var(--text-primary)" }} />
                        </label>
                        <label className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>Début de l’offre
                          <input type="datetime-local" value={dishPromotionStart} disabled={!dishPromotionPrice} onChange={(event) => setDishPromotionStart(event.target.value)} className="mt-1 w-full rounded-lg border px-2 py-2 text-xs disabled:opacity-50" style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-color)", color: "var(--text-primary)" }} />
                        </label>
                        <label className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>Fin de l’offre
                          <input type="datetime-local" value={dishPromotionEnd} disabled={!dishPromotionPrice} onChange={(event) => setDishPromotionEnd(event.target.value)} className="mt-1 w-full rounded-lg border px-2 py-2 text-xs disabled:opacity-50" style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-color)", color: "var(--text-primary)" }} />
                        </label>
                      </div>
                      {promotionError && <p role="alert" className="text-xs font-semibold text-destructive">{promotionError}</p>}
                      <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm font-semibold" style={{ borderColor: "var(--border-color)", color: "var(--text-primary)" }}><input type="checkbox" checked={dishFeatured} onChange={(event) => setDishFeatured(event.target.checked)} className="size-4 accent-[var(--brand-primary)]" /> Mettre ce plat à l’affiche</label>
                    </section>
                    {dishFormError && <p role="alert" className="text-sm font-medium text-destructive">{dishFormError}</p>}
                  </div>

              <footer className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center" style={{ flexShrink: 0, padding: "16px 24px", borderTop: "1px solid var(--border-color)", background: "var(--bg-surface)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                    <Button type="button" variant="outline" disabled={busy === `archive:${editingDish.id}`} onClick={() => void changeDishArchive(editingDish, true)} className="min-h-11 border-destructive/30 text-destructive hover:bg-destructive/5 sm:mr-auto"><Trash2 aria-hidden="true" className="size-4" /> Supprimer le plat</Button>
                    <Button type="button" disabled={busy === "dish" || !dishName.trim() || !dishPrice || !Number.isInteger(preparationMinutes) || preparationMinutes < 1 || preparationMinutes > 240 || !!promotionError || (dishCategory === "__new__" && !newDishCategory.trim())} onClick={() => void addDish()} className="min-h-11 bg-[var(--brand-primary)] text-primary-foreground hover:opacity-90">{busy === "dish" ? "Enregistrement…" : "Enregistrer les modifications"}</Button>
              </footer>
            </div>
          </div>,
          document.body,
        )}
      <Card title="Menu existant" managementTone="settings" leading={<ShoppingBag aria-hidden="true" className="size-4" />}>
        {loadError && <p role="alert" className="mb-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{loadError}</p>}
        <div role="group" aria-label="Filtrer le menu par catégorie" className="-mx-1 mb-2 flex gap-2 overflow-x-auto px-1 pb-2">
          {categoryTabs.map((category) => {
            const selected = selectedCategoryTab.id === category.id;
            const Icon = category.icon;
            return (
              <button
                key={category.id}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  setActiveRestaurantMenuCategory(category.id);
                  setActiveRestaurantMenuSubcategory("");
                }}
                className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${selected ? "border-primary bg-primary/10 text-primary" : "bg-card text-foreground hover:bg-muted"}`}
              >
                <span className={`grid size-7 place-items-center rounded-full ${selected ? "bg-primary/15" : "bg-muted"}`}>
                  <Icon aria-hidden="true" className="size-4" />
                </span>
                {category.label}
              </button>
            );
          })}
        </div>
        {selectedFamily && selectedFamily.categories.length > 1 && (
          <div role="group" aria-label={`Sous-catégories de ${selectedFamily.title}`} className="-mx-1 mb-3 flex gap-2 overflow-x-auto px-1 pb-2">
            <button
              type="button"
              aria-pressed={!selectedSubcategory}
              onClick={() => {
                setActiveRestaurantMenuSubcategory("");
              }}
              className={`min-h-9 shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${!selectedSubcategory ? "border-primary bg-primary/10 text-primary" : "bg-card text-foreground hover:bg-muted"}`}
            >
              Tout {selectedFamily.title}
            </button>
            {selectedFamily.categories.map((subcategory) => {
              const selected = selectedSubcategory === subcategory;
              return (
                <button
                  key={subcategory}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    setActiveRestaurantMenuSubcategory(subcategory);
                  }}
                  className={`min-h-9 shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${selected ? "border-primary bg-primary/10 text-primary" : "bg-card text-foreground hover:bg-muted"}`}
                >
                  {subcategory}
                </button>
              );
            })}
          </div>
        )}
        {activeDishes.length === 0 && <p className="py-3 text-sm text-muted-foreground">Aucun plat actif dans le menu.</p>}
        {activeDishes.length > 0 && visibleDishes.length === 0 && (
          <p className="py-3 text-sm text-muted-foreground">Aucun plat dans la catégorie « {selectedCategoryTab.label} ».</p>
        )}
        <div className="space-y-4">
          {visibleDishGroups.map((group) => (
            <section key={group.id} aria-labelledby={`restaurant-dish-group-${group.id}`}>
              <div className="mb-2 flex items-center justify-between gap-3 px-1">
                <h3 id={`restaurant-dish-group-${group.id}`} className="text-sm font-bold text-foreground">{group.title}</h3>
                <span className="shrink-0 text-xs text-muted-foreground">{group.dishes.length} plat{group.dishes.length > 1 ? "s" : ""}</span>
              </div>
              <div className="space-y-2">
                {Array.from({ length: Math.ceil(group.dishes.length / 2) }, (_, rowIndex) => {
                  const rowDishes = group.dishes.slice(rowIndex * 2, rowIndex * 2 + 2);
                  return (
                    <div key={`${group.id}-row-${rowIndex}`} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {rowDishes.map((dish) => {
                        const dishSummary = (
                          <span className="flex min-w-0 flex-1 items-center gap-3 text-left">
                            {dish.photo_url ? (
                              <ResponsiveStorageImage src={dish.photo_url} alt="" loading="lazy" decoding="async" sizes="48px" className="size-12 shrink-0 rounded-xl object-cover" />
                            ) : (
                              <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground">
                                <UtensilsCrossed className="size-5" />
                              </span>
                            )}
                            <span className="min-w-0 flex-1">
                              <span className="flex items-start justify-between gap-2">
                                <span className="line-clamp-2 font-semibold leading-5">{dish.nom}</span>
                                {(dish.mis_en_avant || dish.prix_promo !== null) && (
                                  <span className="flex shrink-0 flex-wrap justify-end gap-1">
                                    {dish.mis_en_avant && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">À l’affiche</span>}
                                    {dish.prix_promo !== null && <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">Promo</span>}
                                  </span>
                                )}
                              </span>
                              <span className="mt-1 block text-xs text-muted-foreground">
                                {dish.prix_promo !== null && <span className="mr-1 line-through">{fcfa(dish.prix)}</span>}
                                <span className={dish.prix_promo !== null ? "font-bold text-rose-700" : "font-semibold text-foreground"}>{fcfa(dish.prix_promo ?? dish.prix)}</span>
                                {" · "}{dish.temps_preparation} min{dish.portion ? ` · ${dish.portion}` : ""}
                              </span>
                            </span>
                          </span>
                        );
                        return (
                          <article key={dish.id} className="min-w-0">
                            {role === "restaurateur_equipe" ? (
                              <div className="flex min-h-[76px] items-center rounded-2xl border bg-card p-3">{dishSummary}</div>
                            ) : (
                              <button
                                type="button"
                                aria-haspopup="dialog"
                                aria-label={`Modifier ${dish.nom}. ${dish.disponible ? "Disponible" : "Indisponible"}, ${fcfa(dish.prix)}.`}
                                onClick={() => editDish(dish)}
                                className="flex min-h-[76px] w-full cursor-pointer items-center gap-3 rounded-2xl border bg-card p-3 text-left transition-colors duration-200 hover:border-primary/40 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                              >
                                {dishSummary}
                                <span aria-label={dish.disponible ? "Disponible" : "En rupture"} className={`size-2.5 shrink-0 rounded-full ${dish.disponible ? "bg-success" : "bg-muted-foreground/50"}`} />
                                <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                              </button>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
        {archivedDishes.length > 0 && (
          <details className="mt-3 rounded-xl border p-3">
            <summary className="cursor-pointer text-sm font-semibold">Plats supprimés ({archivedDishes.length})</summary>
            <div className="mt-2 space-y-2">
              {archivedDishes.map((dish) => (
                <div key={dish.id} className="flex items-center justify-between gap-2 border-t pt-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{dish.nom}</p>
                    <p className="text-xs text-muted-foreground">Anciennes commandes conservées</p>
                  </div>
                  {role !== "restaurateur_equipe" && (
                    <button
                      type="button"
                      disabled={busy === `restore:${dish.id}`}
                      onClick={() => void changeDishArchive(dish, false)}
                      className="shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
                    >
                      Restaurer
                    </button>
                  )}
                </div>
              ))}
            </div>
          </details>
        )}
      </Card>
      </div>
    );
  }

  if (tab === "restaurant-commandes" && ordering) {
    return (
      <div className="space-y-3">
        <Button variant="outline" onClick={() => setOrdering(false)}>
          ← Retour aux commandes
        </Button>
        <RestaurantBrowse
          code={code}
          ownRestaurant={restaurantProfile}
          done={() => {
            setOrdering(false);
            void refresh();
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <section className="flex min-w-0 flex-col gap-3 rounded-3xl border bg-card p-3 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-4" aria-label="État du restaurant">
        <div className="flex min-w-0 items-center gap-3">
          {restaurantProfile?.logo_url ? (
            <img src={restaurantProfile.logo_url} alt="" className="size-11 shrink-0 rounded-2xl border object-cover" />
          ) : (
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary"><ShoppingBag className="size-5" aria-hidden="true" /></span>
          )}
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Espace restaurant · Korhogo</p>
            <h1 className="truncate text-lg font-extrabold leading-tight text-foreground sm:text-xl">{restaurantProfile?.nom || "Votre restaurant"}</h1>
          </div>
        </div>
        <button type="button" onClick={onOpenHours} className="flex min-h-11 min-w-0 cursor-pointer items-center justify-between gap-3 rounded-2xl border border-border bg-background/70 px-3 py-2 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:justify-end" aria-label={`État du restaurant : ${restaurantProfile ? liveOpening.open ? "ouvert" : "fermé" : "chargement"}. Voir les horaires.`}>
          <span className={`inline-flex shrink-0 items-center gap-2 rounded-full px-2.5 py-1 text-xs font-bold ${liveOpening.open ? "bg-success/10 text-success" : "bg-secondary text-secondary-foreground"}`}>
            <span className={`size-2 rounded-full ${liveOpening.open ? "bg-success motion-safe:animate-pulse" : "bg-muted-foreground"}`} aria-hidden="true" />
            {!restaurantProfile ? "Chargement" : liveOpening.open ? "Ouvert" : "Fermé"}
          </span>
          <span className="min-w-0 flex-1 truncate text-xs font-medium text-muted-foreground sm:flex-none">{liveOpening.detail}</span>
          <Clock3 className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
      </section>

      <section className="grid min-w-0 grid-cols-3 gap-2 sm:gap-3" aria-label="Indicateurs du jour">
        <article className="min-w-0 rounded-2xl border bg-card p-2.5 shadow-sm sm:p-3">
          <div className="flex min-h-8 items-center gap-1.5 text-muted-foreground"><CircleDollarSign className="size-4 shrink-0 text-primary" aria-hidden="true" /><p className="min-w-0 text-[10px] font-semibold leading-tight sm:text-xs">{role === "restaurateur_equipe" ? "Commandes en cours" : "Recettes du jour"}</p></div>
          <p className="mt-2 truncate text-base font-extrabold sm:text-xl">{role === "restaurateur_equipe" ? activeIncomingOrders.length : dashboardSummary ? dashboardSummary.todayRevenue === null ? "—" : fcfa(dashboardSummary.todayRevenue) : "…"}</p>
          <p className="mt-0.5 truncate text-[10px] text-muted-foreground sm:text-xs">{role === "restaurateur_equipe" ? "À traiter" : "Commandes payées"}</p>
        </article>
        <article className="min-w-0 rounded-2xl border bg-card p-2.5 shadow-sm sm:p-3">
          <div className="flex min-h-8 items-center gap-1.5 text-muted-foreground"><Package className="size-4 shrink-0 text-primary" aria-hidden="true" /><p className="min-w-0 text-[10px] font-semibold leading-tight sm:text-xs">Commandes livrées</p></div>
          <p className="mt-2 truncate text-base font-extrabold sm:text-xl">{dashboardSummary ? dashboardSummary.deliveredToday : "…"}</p>
          <p className="mt-0.5 truncate text-[10px] text-muted-foreground sm:text-xs">Aujourd’hui</p>
        </article>
        <article className="min-w-0 rounded-2xl border bg-card p-2.5 shadow-sm sm:p-3">
          <div className="flex min-h-8 items-center gap-1.5 text-muted-foreground"><Star className="size-4 shrink-0 fill-amber-400 text-amber-500" aria-hidden="true" /><p className="min-w-0 text-[10px] font-semibold leading-tight sm:text-xs">Note moyenne</p></div>
          <p className="mt-2 truncate text-base font-extrabold sm:text-xl">{dashboardSummary?.averageRating == null ? dashboardSummary ? "Nouveau" : "…" : `★ ${dashboardSummary.averageRating.toFixed(1)}`}</p>
          <p className="mt-0.5 truncate text-[10px] text-muted-foreground sm:text-xs">{dashboardSummary ? `${dashboardSummary.ratingCount} avis` : "Restaurant"}</p>
        </article>
      </section>
      {dashboardSummaryError && !dashboardSummary && <p role="status" className="text-xs text-muted-foreground">Les indicateurs ne sont pas disponibles pour le moment.</p>}

      <div className={`grid gap-2 ${role === "restaurateur_equipe" ? "grid-cols-1" : "grid-cols-2"}`}>
        {role !== "restaurateur_equipe" && (
          <button type="button" onClick={onOpenHours} className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-full border border-border bg-card px-3 text-sm font-semibold text-foreground shadow-sm transition-colors hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            <Clock3 className="size-5" aria-hidden="true" /> Horaires
          </button>
        )}
        <Button className="min-h-12 w-full whitespace-nowrap rounded-full px-2 text-xs shadow-sm sm:px-4 sm:text-sm" onClick={() => setOrdering(true)}>
          <Plus className="size-4" /> Passer une commande
        </Button>
      </div>
      <ManagementMenuGrid>
      <Card title={<><span>Commandes entrantes</span><span aria-label={`${incomingOrderCount} nouvelle${incomingOrderCount === 1 ? "" : "s"}`} className={`inline-flex min-w-7 items-center justify-center rounded-full px-2 py-1 text-xs font-extrabold ${incomingOrderCount ? "bg-success text-success-foreground shadow-sm motion-safe:animate-pulse" : "bg-success/10 text-success"}`}>{incomingOrderCount}</span></>} managementTone="orders" leading={<ClipboardList aria-hidden="true" className="size-4" />} open={incomingOrdersOpen} onOpenChange={setIncomingOrdersOpen}>
        {loadError && <p role="alert" className="mb-2 text-sm text-destructive">{loadError}</p>}
        {orders.some((order) => !["annulee", "livree", "payee", "cloturee"].includes(order.status)) && (
          <div className="mb-3 rounded-xl bg-muted p-3 text-xs text-muted-foreground">
            <p>Pour demander l’annulation d’une commande, contactez l’administrateur. Aucune commande ne peut être annulée depuis cet espace.</p>
            <WhatsAppSupportLink
              phoneNumber={whatsAppSupportPhone}
              message={`${whatsAppGreeting}\n\nJe suis le restaurant ${restaurantProfile?.nom ?? ""} et je souhaite demander l’annulation d’une commande. Pouvez-vous m’aider ?`}
              className="mt-2 inline-flex min-h-9 items-center gap-2 rounded-lg border border-[#25D366]/30 bg-[#25D366]/10 px-3 py-1.5 font-semibold text-[#128C7E] hover:bg-[#25D366]/15"
            >
              Contacter le support
            </WhatsAppSupportLink>
          </div>
        )}
        {orders.length === 0 && <p className="text-sm text-muted-foreground">Aucune commande client pour le moment.</p>}
        {orders.map((o) => {
          const details = orderDetails[o.id];
          const isExpanded = expandedOrderId === o.id;
          return (
            <article id={`restaurant-order-${o.id}`} key={o.id} tabIndex={-1} aria-label={`Détails de la commande ${o.ref}`} className="border-b py-2 last:border-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <button
                type="button"
                aria-expanded={isExpanded}
                aria-controls={`restaurant-order-details-${o.id}`}
                onClick={() => void toggleOrderDetails(o.id)}
                className="flex min-h-16 w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <span className="min-w-0 flex-1">
                  <span className="flex min-w-0 items-center justify-between gap-2">
                    <b className="truncate">{o.ref}</b>
                    <span className={`shrink-0 text-right text-xs font-semibold ${o.status === "annulee" ? "text-destructive" : "text-primary"}`}>{o.status === "annulee" ? "Annulée par l’administrateur" : o.statut_preparation}</span>
                  </span>
                  <span className="mt-0.5 block truncate text-sm">{o.client_name}{role === "restaurateur_equipe" || o.goods === undefined ? "" : ` · ${fcfa(o.goods)}`}</span>
                  <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                    {paymentDescription(o.paiement_mode, o.payment_method) ?? "Mode de paiement non renseigné"}
                    {o.paiement_mode === "prepayes" ? ` · ${o.paiement_statut === "payes" ? "Paiement confirmé" : "À vérifier"}` : ""}
                  </span>
                  {o.sourceType === "external_api" && <span className="mt-1 inline-flex max-w-full truncate rounded-full bg-violet-500/10 px-2 py-0.5 text-[10px] font-semibold text-violet-700 dark:text-violet-300">API externe · {o.externalOrderRef}</span>}
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-primary">
                  {isExpanded ? "Masquer" : "Détails"}
                  <ChevronDown className={`size-4 transition-transform ${isExpanded ? "rotate-180" : ""}`} aria-hidden="true" />
                </span>
              </button>
              {(o.status === "ready_for_pickup" || ["prete", "chauffeur_assigne"].includes(o.statut_preparation ?? "")) && <div className="px-2"><PickupWaitTimer readyAt={o.ready_at || o.heure_prete} pickedUpAt={o.picked_up_at || o.heure_retrait} reportedAt={o.pickup_reported_at} orderId={o.id} reference={o.ref} code={code} audience="restaurant" /></div>}
              {role === "restaurateur" && <div className="flex justify-end px-2 pb-1"><ThermalTicketButton code={code} orderId={o.id} compact /></div>}
              {isExpanded && (
                <div id={`restaurant-order-details-${o.id}`} className="space-y-3 px-2 pb-3 pt-1">
                  {orderDetailsLoadingId === o.id && <p role="status" className="rounded-xl bg-secondary/60 p-3 text-sm text-muted-foreground">Chargement du détail de la commande…</p>}
                  {orderDetailsErrors[o.id] && (
                    <div role="alert" className="rounded-xl bg-destructive/5 p-3 text-sm text-destructive">
                      <p>{orderDetailsErrors[o.id]}</p>
                      <Button variant="outline" size="sm" onClick={() => void toggleOrderDetails(o.id, true)} className="mt-2">Réessayer</Button>
                    </div>
                  )}
                  {details && (
                    <>
                      <div className="grid min-w-0 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                        <div className="min-w-0 rounded-xl bg-secondary/50 p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Livraison</p><p className="mt-1 break-words text-sm font-semibold">{[details.addressLabel, details.neighborhood, details.landmark].filter(Boolean).join(" · ") || details.address || "Adresse non renseignée"}</p>{details.deliveryContact && <p className="mt-1 text-xs text-muted-foreground">{details.deliveryContact}</p>}{details.latitude != null && details.longitude != null && <a href={`https://www.google.com/maps/search/?api=1&query=${details.latitude},${details.longitude}`} target="_blank" rel="noreferrer" className="mt-1 inline-flex min-h-9 items-center font-semibold text-primary">Ouvrir la position GPS</a>}</div>
                        <div className="min-w-0 rounded-xl bg-secondary/50 p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Livreur</p><p className="mt-1 text-sm font-semibold">{details.driverName || "En attente d’affectation"}</p></div>
                        <div className="min-w-0 rounded-xl bg-secondary/50 p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Paiement</p><p className="mt-1 break-words text-sm font-semibold">{paymentDescription(details.paymentMode, details.paymentMethod) ?? "Mode non renseigné"}</p><p className="mt-1 text-xs text-muted-foreground">{details.paymentStatus === "payes" ? "Paiement confirmé" : details.paymentStatus === "en_attente" ? "Paiement en attente" : details.paymentStatus}</p>{role === "restaurateur" && details.goods !== null && details.fee !== null && <p className="mt-1 text-xs text-muted-foreground">Plats {fcfa(details.goods)} · livraison {fcfa(details.fee)}</p>}</div>
                      </div>
                      {details.latitude != null && details.longitude != null && (
                        <KorhogoMap
                          height="16rem"
                          markers={[
                            ...(details.restaurant?.latitude != null && details.restaurant.longitude != null ? [{ id: "restaurant-pickup", position: { lat: details.restaurant.latitude, lng: details.restaurant.longitude }, label: details.restaurant.name || "Restaurant", kind: "restaurant" as const }] : []),
                            { id: "customer-delivery", position: { lat: details.latitude, lng: details.longitude }, label: details.addressLabel || "Adresse client", kind: "client" as const },
                          ]}
                          route={details.restaurant?.latitude != null && details.restaurant.longitude != null
                            ? [{ lat: details.restaurant.latitude, lng: details.restaurant.longitude }, { lat: details.latitude, lng: details.longitude }]
                            : []}
                        />
                      )}
                      <div className="rounded-xl border bg-card p-3">
                        <h3 className="text-sm font-bold">Plats commandés</h3>
                        {details.items.length ? <ul className="mt-2 divide-y">
                          {details.items.map((item, index) => {
                            const itemTotal = item.unitPrice === undefined ? null : item.quantity * (item.unitPrice + (item.optionsPrice ?? 0));
                            return <li key={`${item.name}-${index}`} className="flex min-w-0 items-start justify-between gap-3 py-2 first:pt-0 last:pb-0">
                              <div className="min-w-0"><p className="break-words text-sm font-semibold">{item.quantity} × {item.name}</p>{item.options.length > 0 && <p className="mt-0.5 text-xs text-muted-foreground">Options : {item.options.join(", ")}</p>}{item.note && <p className="mt-0.5 break-words text-xs text-muted-foreground">Note : {item.note}</p>}</div>
                              {itemTotal !== null && <b className="shrink-0 text-sm">{fcfa(itemTotal)}</b>}
                            </li>;
                          })}
                        </ul> : <p className="mt-2 text-sm text-muted-foreground">Aucun plat détaillé n’est disponible pour cette commande.</p>}
                      </div>
                      <ol className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3 xl:grid-cols-5">
                        {[["Reçue", details.createdAt], ["Acceptée", details.acceptedAt], ["Prête", details.readyAt], ["Remise au livreur", details.pickedUpAt], ["Livrée", details.deliveredAt ?? details.closedAt]].map(([label, value]) => <li key={label} className="min-w-0 rounded-xl border px-2.5 py-2"><span className="block text-muted-foreground">{label}</span><b className="mt-1 block break-words">{formatRestaurantDateTime(value)}</b></li>)}
                      </ol>
                    </>
                  )}
                  {role === "restaurateur" && o.paiement_mode === "prepayes" && o.paiement_statut !== "payes" && (
                    <div className="rounded-xl bg-muted p-3">
                      <p className="text-xs font-semibold">{o.payment_method === "wave" ? "Référence Wave (facultative)" : "Référence du transfert (facultative)"}</p>
                      <p className="mt-1 break-all font-mono text-sm">{o.payment_reference || "Aucune référence fournie"}</p>
                      <p className="mt-1 text-xs text-muted-foreground">Vérifiez le transfert dans votre compte avant de confirmer, même si aucune référence n’a été saisie.</p>
                      <Button disabled={!!busy} onClick={() => void confirmPayment(o.id)} className="mt-2 w-full">{busy === `payment:${o.id}` ? "Confirmation…" : "Confirmer le paiement reçu"}</Button>
                    </div>
                  )}
                  {o.statut_preparation === "recue" && (
                    <div className="space-y-2">
                      <Button disabled={!!busy} onClick={() => runAction(o.id, "accepter")} className="w-full bg-success text-success-foreground">Accepter</Button>
                      <p className="rounded-xl bg-muted p-2 text-xs text-muted-foreground">Si vous ne pouvez pas traiter cette commande, appelez l’administrateur pour demander son annulation.</p>
                    </div>
                  )}
                  {o.statut_preparation === "acceptee" && (
                    <div className="flex gap-2">
                      <input aria-label="Temps de préparation" value={minutes} onChange={(e) => setMinutes(e.target.value.replace(/\D/g, ""))} inputMode="numeric" className="w-20 rounded-xl border bg-muted px-2 text-center" />
                      <Button disabled={!!busy} onClick={() => runAction(o.id, "preparer")} className="flex-1">En préparation</Button>
                    </div>
                  )}
                  {o.statut_preparation !== null && ["acceptee", "en_preparation"].includes(o.statut_preparation) && <>
                    {o.paiement_mode === "prepayes" && o.payment_method && o.paiement_statut !== "payes" && <p className="text-xs text-muted-foreground">Confirmez le paiement direct avant de marquer la commande prête.</p>}
                    <Button disabled={!!busy || (o.paiement_mode === "prepayes" && !!o.payment_method && o.paiement_statut !== "payes")} onClick={() => runAction(o.id, "prete")} className="w-full">Marquer prête</Button>
                  </>}
                </div>
              )}
            </article>
          );
        })}
      </Card>
      <Card title={<><span>Mes commandes lancées</span><span aria-label={`${activePlacedOrders.length} commande${activePlacedOrders.length === 1 ? "" : "s"} active${activePlacedOrders.length === 1 ? "" : "s"}`} className={`inline-flex min-w-7 items-center justify-center rounded-full px-2 py-1 text-xs font-extrabold ${activePlacedOrders.length ? "bg-primary text-primary-foreground shadow-sm motion-safe:animate-pulse" : "bg-primary/10 text-primary"}`}>{activePlacedOrders.length}</span></>} managementTone="orders" leading={<History aria-hidden="true" className="size-4" />}>
        {activePlacedOrders.length > 0 && (
          <p className="mb-3 rounded-xl bg-muted p-3 text-xs text-muted-foreground">Les commandes en cours du jour apparaissent ici. Les commandes terminées sont conservées dans l’onglet Historique.</p>
        )}
        {activePlacedOrders.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucune commande active aujourd’hui. Les commandes terminées restent consultables dans Historique.</p>
        ) : activePlacedOrders.map((order) => (
          <div key={order.id} className="border-b py-3 last:border-0">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-semibold">{order.restaurant_name}</p>
                <p className="text-xs text-muted-foreground">
                  {order.ref} · {new Date(order.created_at).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-secondary-foreground">
                {getRestaurantPlacedOrderStatus(order)}
              </span>
            </div>
            <p className="mt-1 text-sm">{fcfa(order.goods)} + livraison {fcfa(order.fee)}</p>
            {order.address && <p className="text-xs text-muted-foreground">{order.address}</p>}
            {role === "restaurateur" && <div className="mt-2"><ThermalTicketButton code={code} orderId={order.id} /></div>}
          </div>
        ))}
      </Card>
      </ManagementMenuGrid>
      {urgentActivities.length > 0 && (
        <section className="rounded-3xl border bg-card p-3 shadow-sm sm:p-4" aria-labelledby="restaurant-urgent-activity-title">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 id="restaurant-urgent-activity-title" className="font-bold text-foreground">À suivre maintenant</h2>
              <p className="text-xs text-muted-foreground">Les commandes qui demandent le plus d’attention.</p>
            </div>
            <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">{urgentActivities.length} active{urgentActivities.length === 1 ? "" : "s"}</span>
          </div>
          <ul className="grid min-w-0 gap-2 md:grid-cols-2 xl:grid-cols-3">
            {urgentActivities.map((activity) => {
              const content = (
                <div className="flex min-w-0 items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{activity.kind}</p>
                    <p className="mt-1 truncate text-sm font-bold">{activity.title}</p>
                    <p className="truncate text-xs text-muted-foreground">{activity.reference} · {new Intl.DateTimeFormat("fr-FR", { timeZone: "Africa/Abidjan", hour: "2-digit", minute: "2-digit" }).format(new Date(activity.createdAt))}</p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-bold ${activity.urgency <= 1 ? "bg-amber-500/10 text-amber-700 dark:text-amber-300" : activity.urgency === 2 ? "bg-primary/10 text-primary" : "bg-secondary text-secondary-foreground"}`}>{activity.status}</span>
                </div>
              );
              return (
                <li key={activity.id} className="min-w-0">
                  {activity.source === "incoming" ? (
                    <button
                      type="button"
                      aria-label={`Afficher le détail de la commande ${activity.reference}`}
                      onClick={() => openUrgentIncomingOrder(activity.orderId)}
                      className="w-full min-w-0 cursor-pointer rounded-2xl border bg-background/70 p-3 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      {content}
                    </button>
                  ) : (
                    <div className="min-w-0 rounded-2xl border bg-background/70 p-3">{content}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

function Login({
  onLogin,
  onBack,
  initialMode,
  initialError,
}: {
  onLogin: (u: AppUser) => void;
  onBack?: () => void;
  initialMode: LoginStartMode;
  initialError: string;
}) {
  const login = useServerFn(loginWithCode);
  const endSession = useServerFn(logoutCurrentSession);
  const [accessMode, setAccessMode] = useState<"account" | "code" | "admin" | "ceo" | "privileged-choice">(initialMode === "code" ? "code" : initialMode === "admin" ? "admin" : "account");
  const [code, setCode] = useState("");
  const [codeVisible, setCodeVisible] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [savedAccounts, setSavedAccounts] = useState<SavedAccount[]>([]);
  const [selectedSavedAccount, setSelectedSavedAccount] = useState<SavedAccount | null>(null);
  const [savedAccountSelectionRevision, setSavedAccountSelectionRevision] = useState(0);
  const submitButtonRef = useRef<HTMLButtonElement>(null);
  const customerModeBeforeAdmin = useRef<"account" | "code">(initialMode === "code" ? "code" : "account");
  const logoAdminTapTimes = useRef<number[]>([]);
  const logoEntryReturnMode = useRef<"account" | "code" | null>(null);

  useEffect(() => setSavedAccounts(readSavedAccounts()), []);

  const handleLogoActivation = () => {
    if (accessMode === "admin" || accessMode === "ceo" || accessMode === "privileged-choice") return;
    const now = Date.now();
    const recentActivations = logoAdminTapTimes.current.filter((activatedAt) => now - activatedAt <= 3000);
    recentActivations.push(now);
    if (recentActivations.length >= 5) {
      logoAdminTapTimes.current = [];
      setErr("");
      logoEntryReturnMode.current = accessMode === "code" ? "code" : "account";
      setAccessMode("privileged-choice");
      return;
    }
    logoAdminTapTimes.current = recentActivations;
  };

  const returnFromPrivilegedLogin = () => {
    logoAdminTapTimes.current = [];
    setAccessMode(logoEntryReturnMode.current ? "privileged-choice" : customerModeBeforeAdmin.current);
    setErr("");
  };

  const returnFromPrivilegedChoice = () => {
    logoAdminTapTimes.current = [];
    setAccessMode(logoEntryReturnMode.current ?? customerModeBeforeAdmin.current);
    logoEntryReturnMode.current = null;
    setErr("");
  };

  const openPrivilegedLogin = (mode: "admin" | "ceo") => {
    setCode("");
    setCodeVisible(false);
    setErr("");
    setAccessMode(mode);
  };

  const selectSavedAccount = (account: SavedAccount) => {
    setSelectedSavedAccount(account);
    setSavedAccountSelectionRevision((revision) => revision + 1);
    setErr("");
    if (account.typeConnexion === "code_vivis") {
      customerModeBeforeAdmin.current = "code";
      setAccessMode("code");
      setCode(account.identifiant);
      window.requestAnimationFrame(() => submitButtonRef.current?.focus({ preventScroll: true }));
    } else {
      customerModeBeforeAdmin.current = "account";
      setAccessMode("account");
    }
  };

  const removeSavedAccount = (account: SavedAccount) => {
    setSavedAccounts(forgetSavedAccount(account.id));
    if (selectedSavedAccount?.id === account.id) {
      setSelectedSavedAccount(null);
      if (account.typeConnexion === "code_vivis") setCode("");
    }
  };

  const submit = async () => {
    if (!code.trim()) return;
    setBusy(true);
    setErr("");
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (sessionData.session) {
        const { error: signOutError } = await supabase.auth.signOut();
        if (signOutError) throw signOutError;
      }
      const r = await login({ data: { code: code.trim() } });
      if (r.ok) {
        if (accessMode === "ceo" && r.role !== "ceo") {
          await endSession({ data: {} }).catch(() => {});
          setErr("Ce code ne correspond pas à un compte CEO.");
          return;
        }
        onLogin({
          role: r.role,
          name: r.name,
          code: r.code,
          loginType: "code_vivis",
        });
      }
      else if ("error" in r) setErr(r.error);
      else setErr("Code invalide ou désactivé.");
    } catch (reason) {
      setErr(requestErrorMessage(reason, "Connexion impossible. Vérifiez votre connexion puis réessayez."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex min-h-[100svh] w-full items-start justify-center overflow-x-hidden bg-hero px-0 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] sm:items-center sm:px-4 sm:py-8">
      <main className="w-[92vw] max-w-[420px]">
        <div className="mb-5 flex min-h-11 items-center justify-between gap-3">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex min-h-11 cursor-pointer items-center rounded-xl px-2 text-sm font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              ← Revenir à l'accueil
            </button>
          ) : <span />}
          <ThemeToggle onHero />
        </div>
        <div className="text-center">
        <div className="inline-flex rounded-3xl bg-card p-3 shadow-soft">
          <button
            type="button"
            aria-label="Logo VIVIS"
            aria-describedby="admin-login-logo-hint"
            onClick={handleLogoActivation}
            className="rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            <img
              src={vivisLogo}
              alt=""
              width={1024}
              height={1024}
              className="h-20 w-auto"
            />
          </button>
        </div>
        <span id="admin-login-logo-hint" className="sr-only">Pour afficher les accès administrateur et CEO, activez le logo cinq fois en moins de trois secondes.</span>
        <h1 className="sr-only">VIVIS</h1>
        <p className="mt-2 font-medium text-white">La logistique de Korhogo, payée par Wave.</p>
        </div>
        {(accessMode === "account" || accessMode === "code") && (
          <>
            <SavedAccountsPanel
              accounts={savedAccounts}
              onSelect={selectSavedAccount}
              onRemove={removeSavedAccount}
            />
            <div className="mb-3 mt-6 grid grid-cols-2 gap-2 rounded-2xl bg-card p-1.5">
              <button
                type="button"
                aria-pressed={accessMode === "account"}
                onClick={() => {
                  customerModeBeforeAdmin.current = "account";
                  setAccessMode("account");
                }}
                className={`min-h-10 rounded-xl px-2 text-sm font-semibold ${accessMode === "account" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
              >
                Compte client
              </button>
              <button
                type="button"
                aria-pressed={accessMode === "code"}
                onClick={() => {
                  customerModeBeforeAdmin.current = "code";
                  setAccessMode("code");
                }}
                className={`min-h-10 rounded-xl px-2 text-sm font-semibold ${accessMode === "code" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
              >
                Code VIVIS
              </button>
            </div>
          </>
        )}
        {accessMode === "privileged-choice" ? (
          <section aria-labelledby="privileged-login-title" className="mt-6 rounded-3xl bg-card p-6 text-center shadow-soft">
            <h2 id="privileged-login-title" className="text-lg font-bold">Choisir un espace de connexion</h2>
            <p className="mt-1 text-sm text-muted-foreground">Sélectionnez l’accès réservé correspondant à votre compte.</p>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <button type="button" onClick={() => openPrivilegedLogin("admin")} className="min-h-11 rounded-2xl bg-primary px-4 py-3 font-bold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                Administrateur
              </button>
              <button type="button" onClick={() => openPrivilegedLogin("ceo")} className="min-h-11 rounded-2xl bg-secondary px-4 py-3 font-bold text-secondary-foreground transition-colors hover:bg-secondary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                CEO
              </button>
            </div>
            <button type="button" onClick={returnFromPrivilegedChoice} className="mt-3 min-h-10 rounded-xl px-3 text-sm font-semibold text-muted-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              ← Retour à la connexion
            </button>
          </section>
        ) : accessMode === "account" ? (
          <ClientAccountAuth
            key={selectedSavedAccount?.typeConnexion === "code_vivis" ? "account-new" : `${selectedSavedAccount?.id ?? "account-new"}:${savedAccountSelectionRevision}`}
            initialView="login"
            initialError={initialError}
            initialMethod={selectedSavedAccount?.typeConnexion === "client_phone" ? "phone" : "email"}
            initialIdentifier={selectedSavedAccount?.typeConnexion === "code_vivis" ? "" : selectedSavedAccount?.identifiant ?? ""}
            {...(selectedSavedAccount?.authProvider ? { initialProvider: selectedSavedAccount.authProvider } : {})}
            onAuthenticated={onLogin}
          />
        ) : accessMode === "code" || accessMode === "ceo" ? (
          <div className="rounded-3xl bg-card p-6 shadow-soft">
            {accessMode === "ceo" && (
              <>
                <button type="button" onClick={returnFromPrivilegedLogin} className="mb-3 min-h-10 rounded-xl px-2 text-sm font-semibold text-muted-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                  ← Retour au choix Administrateur / CEO
                </button>
                <h2 className="mb-1 text-lg font-bold">Connexion CEO</h2>
                <p className="mb-4 text-sm text-muted-foreground">Utilisez le code d’accès CEO remis par l’administrateur.</p>
              </>
            )}
            <label
              htmlFor="vivis-access-code"
              className="text-sm font-semibold text-muted-foreground"
            >
              {accessMode === "ceo" ? "Code d’accès CEO" : "Code d’accès remis par l’administrateur"}
            </label>
            <div className="mt-2 flex items-center gap-2 rounded-2xl border bg-muted px-4 py-1.5 pl-4">
              <KeyRound className="size-5 text-muted-foreground" />
              <input
                id="vivis-access-code"
                type={codeVisible ? "text" : "password"}
                value={code}
                onChange={(event) => {
                  setCode(event.target.value);
                  setErr("");
                }}
                onKeyDown={(event) => event.key === "Enter" && void submit()}
                placeholder="VV-LVAB + 20 caractères"
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                className="min-w-0 flex-1 bg-transparent py-2 text-base tracking-wider outline-none"
              />
              <SecretVisibilityButton visible={codeVisible} onToggle={() => setCodeVisible((value) => !value)} label="le code VIVIS" />
            </div>
            {err && (
              <p role="alert" className="mt-2 text-sm text-destructive">
                {err}
              </p>
            )}
            <button
              ref={submitButtonRef}
              type="button"
              onClick={() => void submit()}
              disabled={busy || !code.trim()}
              className={`mt-4 min-h-11 w-full rounded-2xl py-3.5 font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-100 ${code.trim() ? "bg-[#E85A2A] text-white hover:bg-[#D94D20]" : "bg-[#F5D7CE] text-[#85584A]"}`}
            >
              {busy ? "Vérification…" : accessMode === "ceo" ? "Accéder à l’espace CEO" : "Entrer"}
            </button>
            <p className="mt-4 text-center text-xs text-muted-foreground">
              {accessMode === "ceo" ? "Seuls les codes CEO ouvrent cet espace." : "Cette connexion est réservée aux comptes créés par VIVIS."}
            </p>
          </div>
        ) : (
          <div className="mt-6">
            <button
              type="button"
              onClick={returnFromPrivilegedLogin}
              className="mb-3 min-h-10 rounded-xl px-2 text-sm font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              {logoEntryReturnMode.current ? "← Retour au choix Administrateur / CEO" : "← Retour à la connexion client / Code VIVIS"}
            </button>
            <AdminMfaLogin
              initialError={initialError}
              onAuthenticated={(name) => onLogin({ role: "admin", name, code: "ADMIN" })}
            />
          </div>
        )}
        <AppVersionFooter className="mt-3" onHero />
      </main>
    </div>
  );
}

function AdminMfaLogin({ initialError, onAuthenticated }: { initialError: string; onAuthenticated: (name: string) => void }) {
  const completeLogin = useServerFn(completeAdminMfaLogin);
  const beginAttempt = useServerFn(beginAdminAuthenticationAttempt);
  const finishPasswordAttempt = useServerFn(completeAdminPasswordAttempt);
  const failAttempt = useServerFn(failAdminAuthenticationAttempt);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [oneTimeCode, setOneTimeCode] = useState("");
  const [oneTimeCodeVisible, setOneTimeCodeVisible] = useState(true);
  const [factor, setFactor] = useState<{ id: string; qrCode?: string } | null>(null);
  const [error, setError] = useState(initialError);
  const [recoveryNotice, setRecoveryNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [recoveryBusy, setRecoveryBusy] = useState(false);

  const requestPasswordRecovery = async () => {
    if (!email.trim()) {
      setError("Saisissez d’abord l’adresse e-mail du compte administrateur.");
      return;
    }
    setRecoveryBusy(true);
    setError("");
    setRecoveryNotice("");
    try {
      const { error: recoveryError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: APP_URL,
      });
      if (recoveryError) throw recoveryError;
      setRecoveryNotice("Si un compte utilise cette adresse, un lien de réinitialisation a été envoyé. Vérifiez aussi les courriers indésirables.");
    } catch (reason) {
      setError(requestErrorMessage(reason, "Impossible d’envoyer le lien de réinitialisation. Réessayez plus tard."));
    } finally {
      setRecoveryBusy(false);
    }
  };

  const begin = async () => {
    setBusy(true);
    setError("");
    let attemptId: string | null = null;
    let attemptFinished = false;
    try {
      const attempt = await beginAttempt({ data: { email: email.trim(), attemptType: "admin_login" } });
      if (!attempt.allowed || !attempt.attemptId) {
        setError("Trop de tentatives échouées. Réessayez dans 15 minutes.");
        return;
      }
      attemptId = attempt.attemptId;
      const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (authError) throw authError;
      const { data: signedInSession, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !signedInSession.session) throw sessionError ?? new Error("Session administrateur introuvable.");
      await finishPasswordAttempt({ data: { attemptId, email: email.trim(), accessToken: signedInSession.session.access_token } });
      attemptFinished = true;
      const { data, error: factorError } = await supabase.auth.mfa.listFactors();
      if (factorError) throw factorError;
      const verifiedFactor = data.totp.find((item) => item.status === "verified");
      if (verifiedFactor) {
        setFactor({ id: verifiedFactor.id });
      } else {
        for (const unverifiedFactor of data.totp.filter((item) => String(item.status) === "unverified")) {
          const { error: removeFactorError } = await supabase.auth.mfa.unenroll({ factorId: unverifiedFactor.id });
          if (removeFactorError) throw removeFactorError;
        }
        const { data: enrollment, error: enrollmentError } = await supabase.auth.mfa.enroll({
          factorType: "totp",
          friendlyName: "VIVIS Administrateur",
        });
        if (enrollmentError || !enrollment?.totp) throw enrollmentError ?? new Error("Impossible de préparer le code à deux facteurs.");
        setFactor({ id: enrollment.id, qrCode: enrollment.totp.qr_code });
      }
    } catch (reason) {
      if (attemptId && !attemptFinished) {
        const failureReason: "invalid_credentials" | "verification_error" = reason instanceof Error && /invalid login credentials/i.test(reason.message)
          ? "invalid_credentials"
          : "verification_error";
        await failAttempt({ data: { attemptId, reason: failureReason } }).catch(() => {});
      }
      setError(adminLoginErrorMessage(reason));
      await supabase.auth.signOut().catch(() => {});
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    if (!factor || !/^\d{6,8}$/.test(oneTimeCode.trim())) return;
    setBusy(true);
    setError("");
    let attemptId: string | null = null;
    let attemptFinished = false;
    try {
      const attempt = await beginAttempt({ data: { email: email.trim(), attemptType: "admin_mfa" } });
      if (!attempt.allowed || !attempt.attemptId) {
        setError("Trop de tentatives 2FA échouées. Réessayez dans 15 minutes.");
        return;
      }
      attemptId = attempt.attemptId;
      const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({ factorId: factor.id });
      if (challengeError) throw challengeError;
      const { error: verifyError } = await supabase.auth.mfa.verify({
        factorId: factor.id,
        challengeId: challenge.id,
        code: oneTimeCode.trim(),
      });
      if (verifyError) throw verifyError;
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !sessionData.session) throw sessionError ?? new Error("Session administrateur introuvable.");
      const identity = await completeLogin({ data: { attemptId, email: email.trim(), accessToken: sessionData.session.access_token } });
      attemptFinished = true;
      await supabase.auth.signOut();
      onAuthenticated(identity.name);
    } catch (reason) {
      if (attemptId && !attemptFinished) {
        await failAttempt({ data: { attemptId, reason: "invalid_mfa" } }).catch(() => {});
      }
      setError(requestErrorMessage(reason, "Code à deux facteurs invalide. Réessayez."));
      await supabase.auth.signOut().catch(() => {});
      setFactor(null);
      setOneTimeCode("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="rounded-3xl bg-card p-6 shadow-soft" onSubmit={(event) => { event.preventDefault(); void (factor ? verify() : begin()); }}>
      <h2 className="text-lg font-bold">Connexion administrateur</h2>
      <p className="mt-1 text-sm text-muted-foreground">Utilisez le compte administrateur configuré et son authentification à deux facteurs.</p>
      {!factor ? (
        <div className="mt-4 space-y-3">
          <label className="block text-left text-sm font-semibold">Courriel
            <input type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1 w-full rounded-xl border bg-muted px-3 py-2.5" />
          </label>
          <label className="block text-left text-sm font-semibold">Mot de passe
            <div className="relative mt-1">
              <input type={passwordVisible ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} className="w-full rounded-xl border bg-muted px-3 py-2.5 pr-12" />
              <SecretVisibilityButton visible={passwordVisible} onToggle={() => setPasswordVisible((value) => !value)} label="le mot de passe" className="absolute right-1 top-1/2 -translate-y-1/2" />
            </div>
          </label>
          <button type="button" onClick={() => void requestPasswordRecovery()} disabled={recoveryBusy} className="min-h-10 text-sm font-semibold text-primary underline-offset-4 hover:underline disabled:opacity-60">
            {recoveryBusy ? "Envoi du lien…" : "Mot de passe oublié ?"}
          </button>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {factor.qrCode && <img src={factor.qrCode} alt="QR code de configuration de l’authentification à deux facteurs" className="mx-auto w-48 rounded-xl border bg-white p-2" />}
          <label className="block text-left text-sm font-semibold">Code de votre application d’authentification
            <div className="relative mt-1">
              <input type={oneTimeCodeVisible ? "text" : "password"} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,8}" required value={oneTimeCode} onChange={(event) => setOneTimeCode(event.target.value.replace(/\D/g, "").slice(0, 8))} className="w-full rounded-xl border bg-muted px-3 py-2.5 pr-12 text-center text-lg tracking-[0.35em]" />
              <SecretVisibilityButton visible={oneTimeCodeVisible} onToggle={() => setOneTimeCodeVisible((value) => !value)} label="le code d’authentification" className="absolute right-1 top-1/2 -translate-y-1/2" />
            </div>
          </label>
        </div>
      )}
      {recoveryNotice && <p role="status" className="mt-3 text-sm text-success">{recoveryNotice}</p>}
      {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
      <button type="submit" disabled={busy || (factor !== null && !oneTimeCode.trim())} className="mt-4 min-h-11 w-full rounded-2xl bg-primary px-4 py-3 font-bold text-primary-foreground disabled:opacity-60">
        {busy ? "Vérification…" : factor ? "Valider le code" : "Continuer"}
      </button>
    </form>
  );
}

function AdminPasswordRecovery({ onCancel, onCompleted }: { onCancel: () => void; onCompleted: () => void }) {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [confirmationVisible, setConfirmationVisible] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError("");
    if (password.length < 12) {
      setError("Choisissez un mot de passe d’au moins 12 caractères.");
      return;
    }
    if (password !== confirmation) {
      setError("Les deux mots de passe ne correspondent pas.");
      return;
    }
    setBusy(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      await supabase.auth.signOut().catch(() => {});
      onCompleted();
    } catch (reason) {
      setError(requestErrorMessage(reason, "Impossible de modifier le mot de passe. Demandez un nouveau lien."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-[100svh] w-full items-start justify-center overflow-x-hidden bg-hero px-0 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] sm:items-center sm:px-4 sm:py-8">
      <main className="w-[92vw] max-w-[420px]">
        <div className="mb-5 flex min-h-11 items-center justify-between gap-3">
          <button type="button" onClick={onCancel} className="inline-flex min-h-11 cursor-pointer items-center rounded-xl px-2 text-sm font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
            ← Revenir à la connexion
          </button>
          <ThemeToggle onHero />
        </div>
        <div className="text-center">
          <div className="inline-flex rounded-3xl bg-card p-3 shadow-soft">
            <img src={vivisLogo} alt="VIVIS" width={1024} height={1024} className="h-20 w-auto" />
          </div>
        </div>
        <form className="mt-6 rounded-3xl bg-card p-6 shadow-soft" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
          <h2 className="text-lg font-bold">Nouveau mot de passe administrateur</h2>
          <p className="mt-1 text-sm text-muted-foreground">Choisissez un mot de passe d’au moins 12 caractères.</p>
          <div className="mt-4 space-y-3">
            <label className="block text-left text-sm font-semibold">Nouveau mot de passe
              <div className="relative mt-1">
                <input type={passwordVisible ? "text" : "password"} autoComplete="new-password" minLength={12} required value={password} onChange={(event) => setPassword(event.target.value)} className="w-full rounded-xl border bg-muted px-3 py-2.5 pr-12" />
                <SecretVisibilityButton visible={passwordVisible} onToggle={() => setPasswordVisible((value) => !value)} label="le nouveau mot de passe" className="absolute right-1 top-1/2 -translate-y-1/2" />
              </div>
            </label>
            <label className="block text-left text-sm font-semibold">Confirmer le mot de passe
              <div className="relative mt-1">
                <input type={confirmationVisible ? "text" : "password"} autoComplete="new-password" minLength={12} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} className="w-full rounded-xl border bg-muted px-3 py-2.5 pr-12" />
                <SecretVisibilityButton visible={confirmationVisible} onToggle={() => setConfirmationVisible((value) => !value)} label="la confirmation du mot de passe" className="absolute right-1 top-1/2 -translate-y-1/2" />
              </div>
            </label>
          </div>
          {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
          <button type="submit" disabled={busy || !password || !confirmation} className="mt-4 min-h-11 w-full rounded-2xl bg-primary px-4 py-3 font-bold text-primary-foreground disabled:opacity-60">
            {busy ? "Mise à jour…" : "Enregistrer le nouveau mot de passe"}
          </button>
        </form>
        <AppVersionFooter className="mt-3" onHero />
      </main>
    </div>
  );
}

const CODE_CATEGORIES = [
  { id: "couriers", label: "Livreurs", roles: ["livreur"] },
  { id: "restaurants", label: "Commerces", roles: ["restaurant", "restaurateur", "restaurateur_equipe"] },
  { id: "customers", label: "Clients et particuliers", roles: ["client", "particulier"] },
  { id: "logistics", label: "Logistique", roles: ["distributeur", "fournisseur"] },
] as const;

const CODE_ROLE_LABELS: Record<string, string> = {
  ceo: "CEO",
  distributeur: "Distributeur",
  fournisseur: "Fournisseur",
  livreur: "Livreur",
  client: "Client",
  restaurant: "Commerce / Resto",
  restaurateur: "Commerce / Resto",
  restaurateur_equipe: "Équipe restaurant",
  particulier: "Particulier",
};

function defaultBusinessSpecialty(category: BusinessCategoryId) {
  return BUSINESS_CATEGORIES.find((item) => item.id === category)?.specialties[0]?.id ?? "";
}

function BusinessClassificationFields({
  category,
  specialty,
  onCategoryChange,
  onSpecialtyChange,
  validationErrors = {},
  commitCustomOnBlur = false,
}: {
  category: BusinessCategoryId | "";
  specialty: string;
  onCategoryChange: (category: BusinessCategoryId | "") => void;
  onSpecialtyChange: (specialty: string) => void;
  validationErrors?: { category?: string | undefined; specialty?: string | undefined } | undefined;
  commitCustomOnBlur?: boolean | undefined;
}) {
  const specialties = BUSINESS_CATEGORIES.find((item) => item.id === category)?.specialties ?? [];
  const id = useId();
  const [customMode, setCustomMode] = useState(false);
  const [customDraft, setCustomDraft] = useState("");
  const [customError, setCustomError] = useState("");
  const isKnownSpecialty = specialties.some((item) => item.id === specialty);
  const isCustomSelected = customMode || specialty === BUSINESS_SPECIALTY_CUSTOM_VALUE || Boolean(specialty && !isKnownSpecialty);
  const currentSpecialty = isCustomSelected ? customDraft : specialty;
  const specialtyDraftTooShort = isCustomSelected && Boolean(customDraft.trim()) && !isValidBusinessSpecialtyInput(customDraft);
  const specialtyError = validationErrors.specialty ?? (customError || (specialtyDraftTooShort ? "Saisissez une spécialité de 2 à 100 caractères." : undefined));
  useEffect(() => {
    const isKnownValue = BUSINESS_CATEGORIES.find((item) => item.id === category)?.specialties.some((item) => item.id === specialty) ?? false;
    const isCustomValue = specialty === BUSINESS_SPECIALTY_CUSTOM_VALUE
      || Boolean(specialty && !isKnownValue);
    setCustomMode(isCustomValue);
    setCustomDraft(isCustomValue && specialty !== BUSINESS_SPECIALTY_CUSTOM_VALUE ? specialty : "");
    setCustomError("");
  }, [category, specialty]);
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <FormFieldFeedback id={`${id}-category`} label="Catégorie principale" required value={category} error={validationErrors.category} valid={Boolean(category)}>
        <select
          required
          value={category}
          onChange={(event) => onCategoryChange(event.target.value as BusinessCategoryId | "")}
          className="mt-1 min-h-11 w-full rounded-xl border bg-muted px-3 py-2.5 text-sm text-foreground"
        >
          <option value="">Choisir une catégorie</option>
          {BUSINESS_CATEGORIES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
      </FormFieldFeedback>
      <FormFieldFeedback id={`${id}-specialty`} label="Spécialité du commerce" required value={currentSpecialty} error={specialtyError} valid={isBusinessSpecialtyForCategory(category, currentSpecialty)}>
        <select
          required
          disabled={!category}
          value={isCustomSelected ? BUSINESS_SPECIALTY_CUSTOM_VALUE : specialty}
          onChange={(event) => {
            if (event.target.value === BUSINESS_SPECIALTY_CUSTOM_VALUE) {
              setCustomMode(true);
              setCustomDraft("");
              setCustomError("");
              if (!commitCustomOnBlur) onSpecialtyChange(BUSINESS_SPECIALTY_CUSTOM_VALUE);
              return;
            }
            setCustomMode(false);
            setCustomDraft("");
            setCustomError("");
            onSpecialtyChange(event.target.value);
          }}
          className="mt-1 min-h-11 w-full rounded-xl border bg-muted px-3 py-2.5 text-sm text-foreground disabled:cursor-not-allowed disabled:opacity-60"
        >
          <option value="">{category ? "Choisir une spécialité" : "Choisir d’abord une catégorie"}</option>
          {specialties.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          <option value={BUSINESS_SPECIALTY_CUSTOM_VALUE}>Autre spécialité…</option>
        </select>
      </FormFieldFeedback>
      {isCustomSelected && (
        <div className="sm:col-start-2">
          <label htmlFor={`${id}-custom-specialty`} className="block text-xs font-semibold text-muted-foreground">Saisir une spécialité</label>
          <input
            id={`${id}-custom-specialty`}
            value={customDraft}
            onChange={(event) => {
              const value = event.target.value.slice(0, 100);
              setCustomDraft(value);
              setCustomError("");
              if (!commitCustomOnBlur) onSpecialtyChange(value || BUSINESS_SPECIALTY_CUSTOM_VALUE);
            }}
            maxLength={100}
            minLength={2}
            placeholder="Ex. Jus naturels et smoothies"
            aria-invalid={Boolean(specialtyError)}
            aria-describedby={specialtyError ? `${id}-specialty-error` : undefined}
            className="mt-1 min-h-11 w-full rounded-xl border bg-muted px-3 py-2.5 text-sm text-foreground"
          />
          {commitCustomOnBlur && (
            <Button
              type="button"
              size="sm"
              className="mt-2 min-h-9"
              disabled={!isBusinessSpecialtyForCategory(category, customDraft.trim())}
              onClick={() => {
                const value = customDraft.trim();
                if (!isBusinessSpecialtyForCategory(category, value)) {
                  setCustomError("Saisissez une spécialité de 2 à 100 caractères.");
                  return;
                }
                setCustomError("");
                onSpecialtyChange(value);
              }}
            >
              Enregistrer la spécialité
            </Button>
          )}
          {isValidBusinessSpecialtyInput(customDraft) && !specialtyError && <span className="mt-1 block font-normal">La spécialité personnalisée sera enregistrée pour cette catégorie.</span>}
        </div>
      )}
    </div>
  );
}

function AdminCodes({ admin }: { admin: string }) {
  const list = useServerFn(listCodes); const create = useServerFn(createCode); const toggle = useServerFn(setCodeActive);
  const createPartner = useServerFn(createRestaurant);
  const reveal = useServerFn(revealAccessCode);
  const regenerateAll = useServerFn(regenerateAllAccessCodes);
  const regenerate = useServerFn(regenerateAccessCode);
  const remove = useServerFn(deleteCode);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [rows, setRows] = useState<{ code: string; codeDisplay: string; codeCanBeRevealed: boolean; lastUsedAt: string | null; role: string; name: string; active: boolean; phone: string | null; business_category?: string | null; business_specialty?: string | null; manager_name?: string | null; postal_address?: string | null }[]>([]);
  const [businessName, setBusinessName] = useState("");
  const [managerName, setManagerName] = useState("");
  const [businessCategory, setBusinessCategory] = useState<BusinessCategoryId | "">("");
  const [businessSpecialty, setBusinessSpecialty] = useState("");
  const [postalAddress, setPostalAddress] = useState("");
  const [familyName, setFamilyName] = useState("");
  const [givenName, setGivenName] = useState("");
  const [role, setRole] = useState<"ceo" | "distributeur" | "fournisseur" | "livreur" | "restaurant" | "particulier">("livreur");
  const [generatorOpen, setGeneratorOpen] = useState(false);
  const [codesOpen, setCodesOpen] = useState(false);
  const [credentialOpen, setCredentialOpen] = useState(false);
  const [revealedCodes, setRevealedCodes] = useState<Record<string, string>>({});
  const [revealingCode, setRevealingCode] = useState<string | null>(null);
  const [copyingCode, setCopyingCode] = useState<string | null>(null);
  const [bulkCodesOpen, setBulkCodesOpen] = useState(false);
  const [bulkCodes, setBulkCodes] = useState<Array<{ accountCode: string; role: string; name: string; accessCode: string }>>([]);
  const [bulkRotating, setBulkRotating] = useState(false);
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false);
  const [selectedCodeCategory, setSelectedCodeCategory] = useState("all");
  const [newlyRegeneratedCodeIds, setNewlyRegeneratedCodeIds] = useState<Set<string>>(() => new Set());
  const [sentWhatsAppIds, setSentWhatsAppIds] = useState<Set<string>>(() => new Set());
  const isBusiness = role === "restaurant";
  const [last, setLast] = useState(""); const [lastLabel, setLastLabel] = useState("Code secret à remettre au titulaire"); const [err, setErr] = useState("");
  const refresh = () => list({ data: { admin } }).then((nextRows) => {
    setRows(nextRows);
  }).catch((e) => setErr(String(e.message ?? e)));
  const codeCategories = [...CODE_CATEGORIES, { id: "other", label: "Autres", roles: [] as string[] }].map((category) => ({
    ...category,
    rows: rows
      .filter((row) => category.id === "other"
        ? !CODE_CATEGORIES.some((group) => (group.roles as readonly string[]).includes(row.role))
        : (category.roles as readonly string[]).includes(row.role))
      .sort((a, b) => a.name.localeCompare(b.name, "fr")),
  })).filter((category) => category.rows.length > 0);
  useEffect(() => { refresh(); }, []);
  const gen = async () => {
    if (isBusiness
      ? !businessName.trim() || !managerName.trim() || !isBusinessSpecialtyForCategory(businessCategory, resolveBusinessSpecialtyValue(businessSpecialty))
      : !familyName.trim() || !givenName.trim()) return;
    try {
      const r = isBusiness
        ? await createPartner({ data: {
            code: admin,
            name: businessName.trim(),
            managerName: managerName.trim(),
            businessCategory,
            businessSpecialty: resolveBusinessSpecialtyValue(businessSpecialty),
            postalAddress: postalAddress.trim(),
            quartier: "",
            address: "",
            landmark: "",
            phone: "",
            latitude: null,
            longitude: null,
            moneyNumber: "",
            commissionPercent: 12,
            payoutMode: "hebdomadaire",
          } })
        : await create({
            data: { admin, role, familyName, givenName, postalAddress: postalAddress.trim() },
          });
      setLast(r.accessCode);
      setLastLabel("Code secret à remettre au titulaire");
      setCredentialOpen(true);
      setBusinessName("");
      setManagerName("");
      setBusinessCategory("");
      setBusinessSpecialty("");
      setPostalAddress("");
      setFamilyName("");
      setGivenName("");
      void refresh();
    } catch (e) {
      setErr(String((e as Error).message));
    }
  };
  const rotateCode = async (accountCode: string) => {
    setErr("");
    try {
      const result = await regenerate({ data: { admin, accountCode } });
      setLast(result.accessCode);
      setLastLabel("Nouveau code secret à remettre au titulaire");
      setRevealedCodes((current) => ({ ...current, [accountCode]: result.accessCode }));
      setNewlyRegeneratedCodeIds((current) => new Set(current).add(accountCode));
      setSentWhatsAppIds((current) => {
        const next = new Set(current);
        next.delete(accountCode);
        return next;
      });
      setBulkCodes((current) => current.map((item) => item.accountCode === accountCode ? { ...item, accessCode: result.accessCode } : item));
      setCredentialOpen(true);
      await refresh();
      toast.success("Code régénéré. L’ancien code ne fonctionne plus.");
    } catch (reason) {
      setErr(requestErrorMessage(reason, "Impossible de régénérer ce code."));
    }
  };
  const toggleCodeReveal = async (accountCode: string) => {
    if (revealedCodes[accountCode]) {
      setRevealedCodes((current) => {
        const next = { ...current };
        delete next[accountCode];
        return next;
      });
      return;
    }
    setRevealingCode(accountCode);
    setErr("");
    try {
      const result = await reveal({ data: { admin, accountCode } });
      setRevealedCodes((current) => ({ ...current, [accountCode]: result.accessCode }));
    } catch (reason) {
      setErr(requestErrorMessage(reason, "Impossible d’afficher ce code."));
    } finally {
      setRevealingCode(null);
    }
  };
  const copyAccessCode = async (accountCode: string) => {
    setCopyingCode(accountCode);
    setErr("");
    try {
      const result = await reveal({ data: { admin, accountCode } });
      await copyTextToClipboard(result.accessCode);
      toast.success("Code copié dans le presse-papiers.");
    } catch (reason) {
      setErr(requestErrorMessage(reason, "Impossible de copier ce code."));
    } finally {
      setCopyingCode(null);
    }
  };
  const rotateAllActiveCodes = async () => {
    const activeCount = rows.filter((row) => row.active).length;
    if (activeCount === 0) return;
    setBulkRotating(true);
    setErr("");
    try {
      const regenerated = await regenerateAll({ data: { admin } });
      setBulkCodes(regenerated);
      setRevealedCodes(Object.fromEntries(regenerated.map((item) => [item.accountCode, item.accessCode])));
      setNewlyRegeneratedCodeIds(new Set(regenerated.map((item) => item.accountCode)));
      setSentWhatsAppIds(new Set());
      setSelectedCodeCategory("unsent");
      await refresh();
      setCodesOpen(false);
      setBulkCodesOpen(true);
      toast.success(`${regenerated.length} codes actifs régénérés.`);
    } catch (reason) {
      setErr(requestErrorMessage(reason, "Impossible de régénérer tous les codes actifs."));
    } finally {
      setBulkRotating(false);
    }
  };
  const copyAllBulkCodes = () => {
    const contents = bulkCodes.map((item) => `${item.name} · ${CODE_ROLE_LABELS[item.role] ?? item.role} · ${item.accessCode}`).join("\n");
    void copyTextToClipboard(contents)
      .then(() => toast.success("Nouveaux codes copiés."))
      .catch(() => toast.error("Copie des codes impossible."));
  };
  const pendingWhatsAppRows = rows.filter((row) => newlyRegeneratedCodeIds.has(row.code) && !sentWhatsAppIds.has(row.code));
  const sendWhatsApp = (accountCode: string) => {
    const row = rows.find((item) => item.code === accountCode);
    const accessCode = revealedCodes[accountCode];
    if (!row || !accessCode || !newlyRegeneratedCodeIds.has(accountCode)) return;
    const rawPhone = row.phone?.trim() ?? "";
    if (!rawPhone) {
      toast.error("Aucun numéro de téléphone enregistré pour cet utilisateur.");
      return;
    }
    const digits = rawPhone.replace(/\D/g, "");
    const phone = digits.length === 10 && digits.startsWith("0") ? `225${digits}` : digits;
    if (!phone) {
      toast.error("Aucun numéro de téléphone enregistré pour cet utilisateur.");
      return;
    }
    const message = `Bonjour ${row.name},\nVotre accès VIVIS a été mis à jour. Voici votre nouveau code de connexion :\n\n*${accessCode}*\n\n(Votre ancienne session a été déconnectée par sécurité. Utilisez ce code sur l'application VIVIS pour vous reconnecter.)`;
    setSentWhatsAppIds((current) => new Set(current).add(accountCode));
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`, "_blank");
  };
  const removeCode = async (code: string, name: string) => {
    if (!window.confirm(`Supprimer le code de ${name} ? Cet accès sera définitivement supprimé.`)) return;
    setDeleting(code); setErr("");
    try {
      await remove({ data: { admin, code } });
      setRows((current) => current.filter((row) => row.code !== code));
      setNewlyRegeneratedCodeIds((current) => { const next = new Set(current); next.delete(code); return next; });
      setSentWhatsAppIds((current) => { const next = new Set(current); next.delete(code); return next; });
      setRevealedCodes((current) => { const next = { ...current }; delete next[code]; return next; });
      setBulkCodes((current) => current.filter((item) => item.accountCode !== code));
      window.dispatchEvent(new Event("vivis:access-code-deleted"));
      if (last === code) setLast("");
    } catch { setErr("Suppression impossible, réessayez."); }
    finally { setDeleting(null); }
  };
  return (
    <>
      <ManagementMenuGrid>
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => setGeneratorOpen(true)}
          data-tone="creation"
          className="management-menu-tile"
        >
          <span className="management-menu-label"><Plus aria-hidden="true" className="management-menu-icon" />Générer un code d'accès</span>
          <ChevronRight aria-hidden="true" className="size-5 shrink-0" />
        </button>
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => { setSelectedCodeCategory("all"); setCodesOpen(true); }}
          data-tone="codes"
          className="management-menu-tile"
        >
          <span className="management-menu-label"><Lock aria-hidden="true" className="management-menu-icon" />Codes d'accès ({rows.length})</span>
          <ChevronRight aria-hidden="true" className="size-5 shrink-0" />
        </button>
      </ManagementMenuGrid>
      <Dialog open={generatorOpen} onOpenChange={setGeneratorOpen}>
        <DialogContent className="max-h-[92dvh] w-[calc(100vw-1rem)] max-w-xl overflow-y-auto rounded-3xl p-4 sm:p-6">
          <DialogHeader><DialogTitle>Générer un code d'accès</DialogTitle></DialogHeader>
          <div className="space-y-2">
          <div className="mt-2 grid grid-cols-2 gap-2">
            {(["ceo", "distributeur", "fournisseur", "livreur", "restaurant", "particulier"] as const).map((r) => (
              <button key={r} onClick={() => setRole(r)} className={`rounded-xl py-2 text-sm font-semibold ${role === r ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground"}`}>{r === "restaurant" ? "Commerce / Resto" : CODE_ROLE_LABELS[r]}</button>
            ))}
          </div>
          {isBusiness ? (
            <div className="mt-3 space-y-2">
              <BusinessClassificationFields
                category={businessCategory}
                specialty={businessSpecialty}
                onCategoryChange={(value) => {
                  setBusinessCategory(value);
                  setBusinessSpecialty(value ? defaultBusinessSpecialty(value) : "");
                }}
                onSpecialtyChange={setBusinessSpecialty}
              />
              <label className="block text-xs font-semibold text-muted-foreground">
                Nom commercial
                <input
                  value={businessName}
                  onChange={(event) => setBusinessName(event.target.value)}
                  placeholder={businessSpecialtyPlaceholder(businessSpecialty)}
                  maxLength={100}
                  className="mt-1 w-full rounded-xl border bg-muted px-3 py-2.5 text-sm text-foreground"
                />
              </label>
              <label className="block text-xs font-semibold text-muted-foreground">
                Nom du gérant
                <input value={managerName} onChange={(event) => setManagerName(event.target.value)} maxLength={100} placeholder="Nom et prénom du gérant" className="mt-1 w-full rounded-xl border bg-muted px-3 py-2.5 text-sm text-foreground" />
              </label>
              <label className="block text-xs font-semibold text-muted-foreground">
                Adresse postale <span className="font-normal">(facultatif)</span>
                <input value={postalAddress} onChange={(event) => setPostalAddress(event.target.value)} maxLength={120} placeholder="Ex. BP 412 Korhogo" className="mt-1 w-full rounded-xl border bg-muted px-3 py-2.5 text-sm text-foreground" />
              </label>
            </div>
          ) : (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <label className="text-xs font-semibold text-muted-foreground">
                Nom
                <input
                  value={familyName}
                  onChange={(event) => setFamilyName(event.target.value)}
                  placeholder="Nom de famille"
                  maxLength={40}
                  className="mt-1 w-full rounded-xl border bg-muted px-3 py-2.5 text-sm text-foreground"
                />
              </label>
              <label className="text-xs font-semibold text-muted-foreground">
                Prénom
                <input
                  value={givenName}
                  onChange={(event) => setGivenName(event.target.value)}
                  placeholder="Prénom"
                  maxLength={40}
                  className="mt-1 w-full rounded-xl border bg-muted px-3 py-2.5 text-sm text-foreground"
                />
              </label>
            </div>
          )}
          {!isBusiness && (
            <label className="mt-2 block text-xs font-semibold text-muted-foreground">
              Adresse postale <span className="font-normal">(facultatif)</span>
              <input value={postalAddress} onChange={(event) => setPostalAddress(event.target.value)} maxLength={120} placeholder="Ex. BP 412 Korhogo" className="mt-1 w-full rounded-xl border bg-muted px-3 py-2.5 text-sm text-foreground" />
            </label>
          )}
          <button
            onClick={gen}
            disabled={isBusiness ? !businessName.trim() || !managerName.trim() || !isBusinessSpecialtyForCategory(businessCategory, resolveBusinessSpecialtyValue(businessSpecialty)) : !familyName.trim() || !givenName.trim()}
            className="mt-3 w-full rounded-2xl bg-primary py-3 font-bold text-primary-foreground disabled:opacity-50"
          >
            Générer
          </button>
          {err && <p className="mt-2 text-sm text-destructive">{err}</p>}
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={codesOpen} onOpenChange={setCodesOpen}>
        <DialogContent className="max-h-[92dvh] w-[calc(100vw-1rem)] max-w-4xl overflow-y-auto rounded-3xl p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle>Codes d'accès ({rows.length})</DialogTitle>
            <DialogDescription>Les nouveaux codes sont chiffrés et consultables dans cette liste. Les anciens secrets, stockés seulement sous forme de hash, doivent être régénérés.</DialogDescription>
          </DialogHeader>
          {rows.length === 0 && <p className="text-sm text-muted-foreground">Aucun code pour l'instant.</p>}
          {rows.length > 0 && <div className="space-y-3">
            <div className="flex flex-col gap-2 rounded-2xl border border-destructive/20 bg-destructive/5 p-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-muted-foreground">Régénérer les codes remplace les accès actuels et révoque les sessions actives. Remettez chaque nouveau code à son titulaire.</p>
              <Button
                type="button"
                variant="destructive"
                className="shrink-0"
                disabled={bulkRotating || rows.every((row) => !row.active)}
                onClick={() => setBulkConfirmOpen(true)}
              >
                {bulkRotating ? "Régénération…" : "Régénérer tous les codes actifs"}
              </Button>
            </div>
            <div role="group" aria-label="Filtrer les codes par catégorie" className="flex flex-wrap gap-2">
              <button type="button" aria-pressed={selectedCodeCategory === "all"} onClick={() => setSelectedCodeCategory("all")} className={`min-h-10 rounded-xl px-3 py-2 text-sm font-semibold ${selectedCodeCategory === "all" ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground"}`}>
                Tous ({rows.length})
              </button>
              {codeCategories.map((category) => (
                <Fragment key={category.id}>
                  <button type="button" aria-pressed={selectedCodeCategory === category.id} onClick={() => setSelectedCodeCategory(category.id)} className={`min-h-10 rounded-xl px-3 py-2 text-sm font-semibold ${selectedCodeCategory === category.id ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground"}`}>
                    {category.label} ({category.rows.length})
                  </button>
                  {category.id === "customers" && pendingWhatsAppRows.length > 0 && (
                    <button type="button" aria-pressed={selectedCodeCategory === "unsent"} onClick={() => setSelectedCodeCategory("unsent")} className={`min-h-10 rounded-xl px-3 py-2 text-sm font-semibold ${selectedCodeCategory === "unsent" ? "bg-primary text-primary-foreground" : "border border-emerald-200 bg-emerald-50 text-emerald-800"}`}>
                      Non envoyés ({pendingWhatsAppRows.length})
                    </button>
                  )}
                </Fragment>
              ))}
              {pendingWhatsAppRows.length > 0 && !codeCategories.some((category) => category.id === "customers") && (
                <button type="button" aria-pressed={selectedCodeCategory === "unsent"} onClick={() => setSelectedCodeCategory("unsent")} className={`min-h-10 rounded-xl px-3 py-2 text-sm font-semibold ${selectedCodeCategory === "unsent" ? "bg-primary text-primary-foreground" : "border border-emerald-200 bg-emerald-50 text-emerald-800"}`}>
                  Non envoyés ({pendingWhatsAppRows.length})
                </button>
              )}
            </div>
            {bulkCodes.length > 1 && (
              <p className="rounded-xl bg-success/10 px-3 py-2 text-sm font-semibold text-foreground" aria-live="polite">
                Codes transmis : {bulkCodes.filter((item) => sentWhatsAppIds.has(item.accountCode)).length} / {bulkCodes.length}
              </p>
            )}
            <div aria-live="polite" className="space-y-2">
              {selectedCodeCategory === "unsent" && pendingWhatsAppRows.length === 0 && <p className="rounded-xl bg-success/10 px-3 py-2 text-sm text-muted-foreground">Tous les nouveaux codes ont été transmis.</p>}
              {(selectedCodeCategory === "unsent" ? pendingWhatsAppRows : selectedCodeCategory === "all" ? rows : codeCategories.find((category) => category.id === selectedCodeCategory)?.rows ?? []).map((r) => (
                    <div key={r.code} className="flex flex-col items-stretch gap-2 rounded-xl bg-muted/60 p-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 break-words">
                        <p className="heading-gradient font-semibold">{r.name}</p>
                        <p className="break-all font-mono text-xs text-muted-foreground">{CODE_ROLE_LABELS[r.role] ?? r.role} · {revealedCodes[r.code] ?? r.codeDisplay}{r.manager_name ? ` · Gérant : ${r.manager_name}` : ""}</p>
                        {r.codeCanBeRevealed ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="mt-1 min-h-9 px-2"
                            disabled={revealingCode === r.code}
                            onClick={() => void toggleCodeReveal(r.code)}
                          >
                            {revealingCode === r.code ? "Chargement…" : revealedCodes[r.code] ? "Masquer le code" : "Afficher le code"}
                          </Button>
                        ) : (
                          <p className="mt-1 text-xs text-muted-foreground">Secret ancien non récupérable : régénérez ce code pour pouvoir le consulter.</p>
                        )}
                        <p className="mt-1 text-xs text-muted-foreground">Dernière utilisation : {r.lastUsedAt ? new Date(r.lastUsedAt).toLocaleString("fr-FR") : "Jamais"}</p>
                        {sentWhatsAppIds.has(r.code) && <span className="mt-1 inline-flex rounded-full border border-green-200 bg-[#DCFCE7] px-2.5 py-1 text-[11px] font-semibold text-[#166534]">Code transmis via WhatsApp</span>}
                        {r.business_category && <span className="mt-1 inline-flex rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">{businessSpecialtyLabel(r.business_specialty) ?? businessCategoryLabel(r.business_category)}</span>}
                        {r.postal_address && <p className="mt-1 text-xs text-muted-foreground">Adresse postale : {r.postal_address}</p>}
                      </div>
                      <div className="flex w-full shrink-0 flex-wrap items-center justify-end gap-1 sm:w-auto">
                        <Button size="sm" variant="secondary" disabled={!r.active} onClick={() => void rotateCode(r.code)}>
                          Régénérer le code secret
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={!r.codeCanBeRevealed || copyingCode === r.code || deleting !== null}
                          title={r.codeCanBeRevealed ? "Copier le code secret" : "Régénérez ce code avant de le copier"}
                          aria-label={`Copier le code de ${r.name}`}
                          onClick={() => void copyAccessCode(r.code)}
                        >
                          <Copy className="mr-1.5 size-4" />{copyingCode === r.code ? "Copie…" : "Copier"}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={!r.codeCanBeRevealed || !newlyRegeneratedCodeIds.has(r.code) || !revealedCodes[r.code] || deleting !== null}
                          title={newlyRegeneratedCodeIds.has(r.code) ? "Ouvrir le message WhatsApp prérempli" : "Régénérez le code avant de le transmettre"}
                          aria-label={`${sentWhatsAppIds.has(r.code) ? "Renvoyer via WhatsApp" : "Envoyer par WhatsApp"} à ${r.name}`}
                          onClick={() => sendWhatsApp(r.code)}
                          className={sentWhatsAppIds.has(r.code)
                            ? "border border-green-300 bg-[#DCFCE7] text-[#166534] hover:bg-[#DCFCE7]"
                            : newlyRegeneratedCodeIds.has(r.code) && revealedCodes[r.code]
                              ? "border border-emerald-600 bg-[#25D366] text-white hover:bg-[#20bd5a]"
                              : ""}
                        >
                          {sentWhatsAppIds.has(r.code) ? <CheckCircle2 className="mr-1.5 size-4" /> : <Send className="mr-1.5 size-4" />}
                          {sentWhatsAppIds.has(r.code) ? "Envoyé" : "WhatsApp"}
                        </Button>
                        <Button size="sm" variant="secondary" disabled={deleting !== null} onClick={() => toggle({ data: { admin, code: r.code, active: !r.active } }).then(refresh).catch(() => setErr("Modification impossible, réessayez."))}
                          className={r.active ? "bg-success text-success-foreground" : "bg-muted text-muted-foreground"}>{r.active ? "Actif" : "Désactivé"}</Button>
                        <Button size="icon" variant="ghost" className="text-destructive" disabled={deleting !== null} title="Supprimer le code" aria-label={`Supprimer le code de ${r.name}`} onClick={() => removeCode(r.code, r.name)}>
                          <Trash2 className={deleting === r.code ? "animate-pulse" : ""} />
                        </Button>
                      </div>
                    </div>
              ))}
            </div>
          </div>}
        </DialogContent>
      </Dialog>
      <Dialog open={credentialOpen} onOpenChange={(open) => { setCredentialOpen(open); if (!open) setLast(""); }}>
        <DialogContent className="max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle>Code secret créé ou régénéré</DialogTitle>
            <DialogDescription>{lastLabel}. Vous pourrez aussi le consulter ensuite dans la liste admin.</DialogDescription>
          </DialogHeader>
          <div className="rounded-2xl bg-success px-4 py-3 text-success-foreground">
            <p className="break-all font-mono text-lg font-bold tracking-wide">{last}</p>
          </div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => navigator.clipboard.writeText(last).then(() => toast.success("Code copié"))}>
              <Copy className="mr-2 size-4" /> Copier
            </Button>
            <Button type="button" onClick={() => { setCredentialOpen(false); setLast(""); }}>J’ai remis le code</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={bulkConfirmOpen} onOpenChange={setBulkConfirmOpen}>
        <DialogContent className="max-w-lg rounded-3xl">
          <DialogHeader>
            <DialogTitle>Confirmer la régénération globale</DialogTitle>
            <DialogDescription>Attention : cette action va révoquer immédiatement toutes les sessions actives (livreurs, commerces et clients). Vous devrez transmettre chaque nouveau code. Voulez-vous continuer ?</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setBulkConfirmOpen(false)} disabled={bulkRotating}>Annuler</Button>
            <Button type="button" variant="destructive" disabled={bulkRotating} onClick={() => { setBulkConfirmOpen(false); void rotateAllActiveCodes(); }}>
              {bulkRotating ? "Régénération…" : "Confirmer la régénération"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={bulkCodesOpen} onOpenChange={setBulkCodesOpen}>
        <DialogContent className="max-h-[90dvh] w-[calc(100vw-1rem)] max-w-2xl overflow-y-auto rounded-3xl p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle>Nouveaux codes actifs ({bulkCodes.length})</DialogTitle>
            <DialogDescription>Les anciens codes ont été révoqués. Remettez chaque nouveau code à la bonne personne; ils resteront consultables dans la liste admin.</DialogDescription>
          </DialogHeader>
          <div className="max-h-[55dvh] space-y-2 overflow-y-auto">
            {bulkCodes.map((item) => (
              <div key={item.accountCode} className="rounded-xl bg-muted/60 p-3">
                <p className="font-semibold">{item.name} <span className="text-xs font-normal text-muted-foreground">· {CODE_ROLE_LABELS[item.role] ?? item.role}</span></p>
                <p className="mt-1 break-all font-mono text-sm font-bold">{item.accessCode}</p>
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={copyAllBulkCodes} disabled={bulkCodes.length === 0}>
              <Copy className="mr-2 size-4" /> Copier tous les codes
            </Button>
            <Button type="button" variant="secondary" onClick={() => { setBulkCodesOpen(false); setSelectedCodeCategory("unsent"); setCodesOpen(true); }}>
              Voir les non envoyés
            </Button>
            <Button type="button" onClick={() => setBulkCodesOpen(false)}>Terminer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

type DriverProfileField = keyof Pick<
  DriverProfile,
  | "legalName"
  | "birthDate"
  | "nationality"
  | "phone"
  | "identityType"
  | "identityNumber"
  | "identityExpiresAt"
  | "licenseNumber"
  | "licenseCategory"
  | "licenseExpiresAt"
  | "vehicleType"
  | "vehicleModel"
  | "vehicleColor"
  | "vehicleRegistration"
  | "emergencyName"
  | "emergencyPhone"
  | "postalAddress"
>;

const DRIVER_PROFILE_FIELDS: { key: DriverProfileField; label: string; type?: string }[] = [
  { key: "legalName", label: "Nom légal complet" },
  { key: "birthDate", label: "Date de naissance", type: "date" },
  { key: "nationality", label: "Nationalité" },
  { key: "phone", label: "Téléphone", type: "tel" },
  { key: "identityType", label: "Type de pièce d’identité" },
  { key: "identityNumber", label: "Numéro de pièce d’identité" },
  { key: "identityExpiresAt", label: "Expiration de la pièce", type: "date" },
  { key: "licenseNumber", label: "Numéro de permis" },
  { key: "licenseCategory", label: "Catégorie de permis" },
  { key: "licenseExpiresAt", label: "Expiration du permis", type: "date" },
  { key: "vehicleType", label: "Type de véhicule" },
  { key: "vehicleModel", label: "Modèle du véhicule" },
  { key: "vehicleColor", label: "Couleur du véhicule" },
  { key: "vehicleRegistration", label: "Immatriculation" },
  { key: "emergencyName", label: "Nom du contact d’urgence" },
  { key: "emergencyPhone", label: "Téléphone du contact d’urgence", type: "tel" },
  { key: "postalAddress", label: "Adresse postale (facultatif)" },
];

function DriverProfileFields({
  profile,
  editable,
  onChange,
}: {
  profile: DriverProfile;
  editable: boolean;
  onChange?: (key: DriverProfileField, value: string) => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {DRIVER_PROFILE_FIELDS.map(({ key, label, type }) => (
        <label key={key} className="block text-xs font-semibold text-muted-foreground">
          {label}
          {editable ? (
            key === "vehicleType" ? (
              <select value={profile[key] ?? ""} onChange={(event) => onChange?.(key, event.target.value)} className="mt-1 w-full rounded-xl border bg-card px-3 py-2.5 text-sm text-foreground">
                <option value="">Non renseigné</option><option value="moto">Moto</option><option value="tricycle">Tricycle</option><option value="auto">Auto</option>
              </select>
            ) : (
              <input
                type={type ?? "text"}
                value={profile[key] ?? ""}
                onChange={(event) => onChange?.(key, event.target.value)}
                className="mt-1 w-full rounded-xl border bg-card px-3 py-2.5 text-sm text-foreground"
              />
            )
          ) : (
            <span className="mt-1 block min-h-10 rounded-xl bg-muted px-3 py-2.5 text-sm text-foreground">
              {profile[key] || "Non renseigné"}
            </span>
          )}
        </label>
      ))}
    </div>
  );
}

async function fileAsBase64(file: File) {
  if (file.size > 8_000_000) throw new Error("Le document ne doit pas dépasser 8 Mo");
  if (!["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(file.type)) {
    throw new Error("Utilisez un document PDF, JPG, PNG ou WebP");
  }
  return await new Promise<{ base64: string; mimeType: string }>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const base64 = String(reader.result).split(",")[1];
      if (base64) resolve({ base64, mimeType: file.type });
      else reject(new Error("Lecture du document impossible"));
    };
    reader.onerror = () => reject(new Error("Lecture du document impossible"));
    reader.readAsDataURL(file);
  });
}

function AdminDrivers({ admin }: { admin: string }) {
  const loadDrivers = useServerFn(listDriverCodes);
  const loadProfile = useServerFn(getDriverProfile);
  const saveProfile = useServerFn(saveDriverProfile);
  const saveDocument = useServerFn(uploadDriverDocument);
  const setActive = useServerFn(setCodeActive);
  const [drivers, setDrivers] = useState<{ code: string; name: string; active: boolean }[]>([]);
  const [selectedCode, setSelectedCode] = useState("");
  const [profile, setProfile] = useState<DriverProfile | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const refreshDrivers = useCallback(async () => {
    try {
      setDrivers(await loadDrivers({ data: { admin } }));
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Impossible de charger les livreurs");
    }
  }, [admin, loadDrivers]);
  const refreshProfile = useCallback(
    async (driverCode: string) => {
      try {
        setProfile(await loadProfile({ data: { code: admin, driverCode } }));
        setError("");
      } catch (reason) {
        setProfile(null);
        setError(reason instanceof Error ? reason.message : "Impossible de charger la fiche");
      }
    },
    [admin, loadProfile],
  );
  useEffect(() => {
    void refreshDrivers();
  }, [refreshDrivers]);
  useEffect(() => {
    setProfile(null);
    if (selectedCode) void refreshProfile(selectedCode);
  }, [selectedCode, refreshProfile]);

  const updateField = (key: DriverProfileField, value: string) => {
    setProfile((current) => (current ? { ...current, [key]: value || null } : current));
  };
  const submitProfile = async () => {
    if (!profile) return;
    setBusy(true);
    setError("");
    try {
      await saveProfile({
        data: {
          admin,
          driverCode: profile.code,
          profile: {
            legalName: profile.legalName,
            birthDate: profile.birthDate,
            nationality: profile.nationality,
            phone: profile.phone,
            identityType: profile.identityType,
            identityNumber: profile.identityNumber,
            identityExpiresAt: profile.identityExpiresAt,
            licenseNumber: profile.licenseNumber,
            licenseCategory: profile.licenseCategory,
            licenseExpiresAt: profile.licenseExpiresAt,
            vehicleType: profile.vehicleType,
            vehicleModel: profile.vehicleModel,
            affiliation: profile.affiliation,
            paymentMethod: profile.paymentMethod,
            paymentFrequency: profile.paymentFrequency,
            paymentOtherLabel: profile.paymentOtherLabel,
            vehicleRegistration: profile.vehicleRegistration,
            emergencyName: profile.emergencyName,
            emergencyPhone: profile.emergencyPhone,
            postalAddress: profile.postalAddress,
          },
        },
      });
      toast.success("Fiche livreur enregistrée");
      await Promise.all([refreshProfile(profile.code), refreshDrivers()]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Enregistrement impossible");
    } finally {
      setBusy(false);
    }
  };
  const uploadDocument = async (kind: "identity" | "license", file: File) => {
    if (!profile) return;
    setBusy(true);
    setError("");
    try {
      const payload = await fileAsBase64(file);
      await saveDocument({ data: { code: admin, driverCode: profile.code, kind, ...payload } });
      await refreshProfile(profile.code);
      toast.success("Justificatif enregistré de façon sécurisée");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Envoi du justificatif impossible");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <ManagementMenuGrid>
      <Card title={`Fiches livreurs (${drivers.length})`} managementTone="clients" leading={<UsersRound aria-hidden="true" className="size-4" />}>
        <p className="mb-3 text-xs text-muted-foreground">
          Les renseignements sont facultatifs. Sélectionnez un code créé pour compléter sa fiche.
        </p>
        {drivers.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Créez d’abord un code livreur dans l’onglet Codes.
          </p>
        )}
        <div className="space-y-2">
          {drivers.map((driver) => (
            <button
              key={driver.code}
              type="button"
              aria-expanded={selectedCode === driver.code}
              onClick={() =>
                setSelectedCode((current) => (current === driver.code ? "" : driver.code))
              }
              className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left ${selectedCode === driver.code ? "border-primary bg-primary/5" : "bg-card"}`}
            >
              <span className="min-w-0">
                <span className="heading-gradient block truncate text-sm font-bold">{driver.name}</span>
                <span className="block text-xs text-muted-foreground">
                  {driver.code} · {driver.active ? "Actif" : "Désactivé"}
                </span>
              </span>
              <UserRound className="size-5 shrink-0 text-primary" aria-hidden="true" />
            </button>
          ))}
        </div>
      </Card>
      {profile && (
        <Card title={`Fiche de ${profile.name}`} managementTone="clients" leading={<UserRound aria-hidden="true" className="size-4" />}>
          <div className="mb-4 flex items-center gap-3 rounded-xl bg-muted p-3">
            {profile.profilePhotoUrl ? (
              <img
                src={profile.profilePhotoUrl}
                alt={`Photo de ${profile.name}`}
                className="size-16 rounded-full object-cover"
              />
            ) : (
              <span className="flex size-16 items-center justify-center rounded-full bg-primary/10 text-primary">
                <UserRound />
              </span>
            )}
            <div className="min-w-0">
              <p className="heading-gradient font-semibold">{profile.legalName || profile.name}</p>
              <p className="text-xs text-muted-foreground">
                {profile.phone || "Téléphone non renseigné"} · {profile.code}
              </p>
            </div>
          </div>
          <p className="mb-3 text-xs text-muted-foreground">
            Tous les champs sont facultatifs. Les documents ne sont visibles que par
            l’administration et le livreur concerné.
          </p>
          <DriverProfileFields profile={profile} editable onChange={updateField} />
          <div className="mt-4 grid gap-3 rounded-xl border p-3 sm:grid-cols-2">
            <label className="text-xs font-semibold text-muted-foreground">Statut du livreur
              <select aria-label="Statut indépendant ou VIVIS" value={profile.affiliation} onChange={(event) => setProfile((current) => current ? { ...current, affiliation: event.target.value as DriverProfile["affiliation"] } : current)} className="mt-1 w-full rounded-xl border bg-card px-3 py-2.5 text-sm text-foreground">
                <option value="independant">Livreur indépendant</option><option value="vivis">Livreur VIVIS</option>
              </select>
            </label>
            <label className="text-xs font-semibold text-muted-foreground">Mode de paiement
              <select aria-label="Mode de paiement du livreur" value={profile.paymentMethod} onChange={(event) => setProfile((current) => current ? { ...current, paymentMethod: event.target.value as DriverProfile["paymentMethod"] } : current)} className="mt-1 w-full rounded-xl border bg-card px-3 py-2.5 text-sm text-foreground">
                <option value="wave">Wave</option><option value="orange_money">Orange Money</option><option value="especes">Espèces</option>
              </select>
            </label>
            <label className="text-xs font-semibold text-muted-foreground">Fréquence de paiement
              <select aria-label="Fréquence de paiement du livreur" value={profile.paymentFrequency} onChange={(event) => setProfile((current) => current ? { ...current, paymentFrequency: event.target.value as DriverProfile["paymentFrequency"] } : current)} className="mt-1 w-full rounded-xl border bg-card px-3 py-2.5 text-sm text-foreground">
                <option value="jour">Par jour</option><option value="semaine">Par semaine</option><option value="mois">Par mois</option><option value="autre">Autre période</option>
              </select>
            </label>
            {profile.paymentFrequency === "autre" && <label className="text-xs font-semibold text-muted-foreground">Préciser la période
              <input maxLength={80} value={profile.paymentOtherLabel ?? ""} onChange={(event) => setProfile((current) => current ? { ...current, paymentOtherLabel: event.target.value || null } : current)} className="mt-1 w-full rounded-xl border bg-card px-3 py-2.5 text-sm text-foreground" />
            </label>}
            <div className="flex items-center justify-between gap-3 rounded-xl bg-muted px-3 py-2 sm:col-span-2">
              <span className="text-sm">Compte livreur · {profile.active ? "Actif" : "Désactivé"}</span>
              <Button size="sm" variant={profile.active ? "outline" : "default"} disabled={busy} onClick={async () => {
                setBusy(true);
                try {
                  await setActive({ data: { admin, code: profile.code, active: !profile.active } });
                  await Promise.all([refreshDrivers(), refreshProfile(profile.code)]);
                  toast.success(profile.active ? "Livreur désactivé" : "Livreur réactivé");
                } catch (reason) { setError(reason instanceof Error ? reason.message : "Modification impossible"); }
                finally { setBusy(false); }
              }}>{profile.active ? "Désactiver" : "Réactiver"}</Button>
            </div>
          </div>
          <Button className="mt-4 w-full" disabled={busy} onClick={() => void submitProfile()}>
            {busy ? "Enregistrement…" : "Enregistrer la fiche"}
          </Button>
          <div className="mt-4 space-y-3 rounded-xl border p-3">
            <p className="text-sm font-bold">Justificatifs facultatifs</p>
            {(
              [
                ["identity", "Pièce d’identité", profile.identityDocumentUrl],
                ["license", "Permis de conduire", profile.licenseDocumentUrl],
              ] as const
            ).map(([kind, label, url]) => (
              <div
                key={kind}
                className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 first:border-0 first:pt-0"
              >
                <span className="text-sm">{label}</span>
                <div className="flex items-center gap-2">
                  {url && (
                    <a
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-primary"
                    >
                      <FileText className="size-4" />
                      Télécharger / consulter
                    </a>
                  )}
                  <label className="cursor-pointer rounded-lg border px-3 py-2 text-xs font-semibold">
                    Ajouter
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      className="sr-only"
                      disabled={busy}
                      onChange={(event) => {
                        const input = event.currentTarget;
                        const file = input.files?.[0];
                        if (file) void uploadDocument(kind, file);
                        input.value = "";
                      }}
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>
          {error && (
            <p role="alert" className="mt-3 text-sm text-destructive">
              {error}
            </p>
          )}
        </Card>
      )}
      </ManagementMenuGrid>
      {!profile && error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </>
  );
}

function DriverProfilePage({ code }: { code: string }) {
  const loadProfile = useServerFn(getDriverProfile);
  const updateAvatar = useServerFn(saveDriverAvatar);
  const [profile, setProfile] = useState<DriverProfile | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [profileOpen, setProfileOpen] = useState(true);

  const refresh = useCallback(async () => {
    try {
      setProfile(await loadProfile({ data: { code } }));
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Impossible de charger votre profil");
    }
  }, [code, loadProfile]);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  const uploadPhoto = async (file: File) => {
    setBusy(true);
    setError("");
    try {
      const photo = await compressRestaurantPhoto(file);
      await updateAvatar({ data: { code, base64: photo.base64, mimeType: photo.mimeType } });
      await refresh();
      toast.success("Photo de profil mise à jour");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Mise à jour de la photo impossible");
    } finally {
      setBusy(false);
    }
  };

  if (!profile) {
    return (
      <ManagementMenuGrid><Card title="Mon profil livreur" managementTone="clients" leading={<UserRound aria-hidden="true" className="size-4" />}>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">Chargement…</p>
        )}
      </Card></ManagementMenuGrid>
    );
  }
  return (
    <>
      <ManagementMenuGrid>
      <section data-management-menu="true" data-active={String(profileOpen)} className="management-menu-item">
        <button
          type="button"
          aria-expanded={profileOpen}
          aria-controls="driver-profile-content"
          onClick={() => setProfileOpen((open) => !open)}
          data-tone="clients"
          className={`management-menu-tile ${profileOpen ? "active" : ""}`}
        >
          <span className="management-menu-label"><UserRound aria-hidden="true" className="management-menu-icon" />Mon profil livreur</span>
          <ChevronRight aria-hidden="true" className={`size-5 shrink-0 transition-transform ${profileOpen ? "rotate-90" : ""}`} />
        </button>
        <div id="driver-profile-content" hidden={!profileOpen} className="management-menu-content">
          <div className="mb-4 flex flex-col items-center rounded-2xl bg-muted p-5 text-center">
            {profile.profilePhotoUrl ? (
              <img
                src={profile.profilePhotoUrl}
                alt="Votre photo de profil"
                className="size-28 rounded-full object-cover ring-4 ring-background"
              />
            ) : (
              <span className="flex size-28 items-center justify-center rounded-full bg-primary/10 text-primary">
                <UserRound className="size-12" />
              </span>
            )}
            <p className="heading-gradient mt-3 text-lg font-bold">{profile.legalName || profile.name}</p>
            <p className="text-xs text-muted-foreground">Code livreur : {profile.code}</p>
            <label className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground">
              {busy ? "Envoi…" : "Ajouter / modifier ma photo"}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                disabled={busy}
                onChange={(event) => {
                  const input = event.currentTarget;
                  const file = input.files?.[0];
                  if (file) void uploadPhoto(file);
                  input.value = "";
                }}
              />
            </label>
            {profile.profilePhotoUrl && (
              <a
                href={profile.profilePhotoUrl}
                download={`photo-profil-${profile.code}.jpg`}
                className="mt-2 text-xs font-semibold text-primary underline"
              >
                Télécharger ma photo
              </a>
            )}
          </div>
          <p className="mb-3 text-xs text-muted-foreground">
            Vos informations légales sont gérées par l’administration. Les champs non renseignés
            peuvent être complétés ultérieurement.
          </p>
          <DriverProfileFields profile={profile} editable={false} />
        </div>
      </section>
      <Card title="Mes justificatifs" managementTone="clients" leading={<FileText aria-hidden="true" className="size-4" />}>
        {profile.identityDocumentUrl || profile.licenseDocumentUrl ? (
          <div className="space-y-2">
            {profile.identityDocumentUrl && (
              <a
                href={profile.identityDocumentUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2 rounded-xl bg-muted p-3 text-sm font-semibold text-primary"
              >
                <FileText className="size-4" />
                Pièce d’identité · consulter / télécharger
              </a>
            )}
            {profile.licenseDocumentUrl && (
              <a
                href={profile.licenseDocumentUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2 rounded-xl bg-muted p-3 text-sm font-semibold text-primary"
              >
                <FileText className="size-4" />
                Permis de conduire · consulter / télécharger
              </a>
            )}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Aucun justificatif n’a été ajouté.</p>
        )}
      </Card>
      </ManagementMenuGrid>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </>
  );
}

function AdminRestaurants({ admin }: { admin: string }) {
  const load = useServerFn(listAdminRestaurants);
  const create = useServerFn(createRestaurant);
  const update = useServerFn(updateRestaurantAdmin);
  const updatePartner = useServerFn(setRestaurantPartner);
  const updateBusinessCategory = useServerFn(setRestaurantBusinessCategory);
  const [rows, setRows] = useState<AdminRestaurantRow[]>([]);
  const [name, setName] = useState("");
  const [managerName, setManagerName] = useState("");
  const [businessCategory, setBusinessCategory] = useState<BusinessCategoryId | "">("");
  const [businessSpecialty, setBusinessSpecialty] = useState("");
  const [quarter, setQuarter] = useState("");
  const [otherQuarter, setOtherQuarter] = useState("");
  const [address, setAddress] = useState("");
  const [postalAddress, setPostalAddress] = useState("");
  const [landmark, setLandmark] = useState("");
  const [phone, setPhone] = useState("");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [moneyProvider, setMoneyProvider] = useState<"Orange Money" | "MTN MoMo" | "Moov Money" | "Wave">("Wave");
  const [moneyNumber, setMoneyNumber] = useState("");
  const [commission, setCommission] = useState("12");
  const [payout, setPayout] = useState<"quotidien" | "hebdomadaire">("hebdomadaire");
  const [createdCode, setCreatedCode] = useState("");
  const [commissionEdits, setCommissionEdits] = useState<Record<string, string>>({});
  const [partnerSaving, setPartnerSaving] = useState<Record<string, boolean>>({});
  const [categorySaving, setCategorySaving] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [restaurantFormOpen, setRestaurantFormOpen] = useState(false);
  const [restaurantFormAttempted, setRestaurantFormAttempted] = useState(false);
  const [restaurantFormTouched, setRestaurantFormTouched] = useState<Record<string, boolean>>({});
  const restaurantFormIssues: FormValidationIssue[] = [
    ...(name.trim().length < 2 ? [{ id: "admin-restaurant-name", label: "Nom du commerce", message: name.trim() ? "Le nom du commerce doit contenir au moins 2 caractères." : "Saisissez le nom du commerce." }] : []),
    ...(managerName.trim().length < 2 ? [{ id: "admin-restaurant-manager", label: "Responsable", message: managerName.trim() ? "Le nom du gérant doit contenir au moins 2 caractères." : "Saisissez le nom du gérant." }] : []),
    ...(!businessCategory ? [{ id: "admin-restaurant-category", label: "Catégorie", message: "Choisissez une catégorie de commerce." }] : []),
    ...(!isBusinessSpecialtyForCategory(businessCategory, resolveBusinessSpecialtyValue(businessSpecialty)) ? [{ id: "admin-restaurant-specialty", label: "Spécialité", message: businessSpecialty === BUSINESS_SPECIALTY_CUSTOM_VALUE ? "Saisissez la spécialité du commerce (2 à 100 caractères)." : "Choisissez une spécialité correspondant à la catégorie." }] : []),
    ...(!quarter ? [{ id: "admin-restaurant-quarter", label: "Quartier", message: "Choisissez un quartier." }] : []),
    ...(quarter === "Autre" && !otherQuarter.trim() ? [{ id: "admin-restaurant-other-quarter", label: "Autre quartier", message: "Précisez le quartier." }] : []),
    ...(!Number.isFinite(Number(commission)) || Number(commission) < 0 || Number(commission) > 15 ? [{ id: "admin-restaurant-commission", label: "Commission", message: "Saisissez une commission entre 0 % et 15 %." }] : []),
  ];
  const restaurantIssueFor = (id: string) => restaurantFormIssues.find((issue) => issue.id === id);
  const showRestaurantIssue = (id: string) => restaurantFormAttempted || Boolean(restaurantFormTouched[id]);
  const touchRestaurantField = (id: string) => setRestaurantFormTouched((current) => ({ ...current, [id]: true }));
  const refresh = async () => {
    try { setRows(await load({ data: { code: admin } })); setError(""); }
    catch (e) { setError(e instanceof Error ? e.message : "Chargement impossible"); }
  };
  useEffect(() => {
    void refresh();
    const refreshAfterCodeDeletion = () => { void refresh(); };
    window.addEventListener("vivis:access-code-deleted", refreshAfterCodeDeletion);
    return () => window.removeEventListener("vivis:access-code-deleted", refreshAfterCodeDeletion);
  }, [admin]);

  const handleRestaurantPartnerChange = async (restaurant: AdminRestaurantRow, partenaire: boolean) => {
    if (partenaire && !restaurant.partenaire && rows.filter((row) => row.partenaire).length >= 2) {
      setError("Deux restaurants maximum peuvent être mis à la une.");
      return;
    }
    setPartnerSaving((current) => ({ ...current, [restaurant.id]: true }));
    setError("");
    try {
      await updatePartner({ data: { code: admin, restaurantId: restaurant.id, partenaire } });
      await refresh();
      toast.success(partenaire ? `${restaurant.nom} est à la une` : `Badge partenaire retiré de ${restaurant.nom}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Modification du badge partenaire impossible");
    } finally {
      setPartnerSaving((current) => ({ ...current, [restaurant.id]: false }));
    }
  };

  const handleRestaurantBusinessCategoryChange = async (restaurant: AdminRestaurantRow, category: BusinessCategoryId, specialty: string) => {
    setCategorySaving((current) => ({ ...current, [restaurant.id]: true }));
    setError("");
    try {
      await updateBusinessCategory({ data: { code: admin, restaurantId: restaurant.id, businessCategory: category, businessSpecialty: specialty } });
      await refresh();
      toast.success(`Catégorie de ${restaurant.nom} mise à jour`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Modification de catégorie impossible");
    } finally {
      setCategorySaving((current) => ({ ...current, [restaurant.id]: false }));
    }
  };

  const submit = async () => {
    setRestaurantFormAttempted(true);
    setError("");
    if (restaurantFormIssues.length > 0) {
      focusFirstInvalidField(restaurantFormIssues);
      return;
    }
    const commissionValue = Number(commission);
    setBusy(true);
    try {
      const result = await create({ data: {
        code: admin, name, managerName, businessCategory, businessSpecialty: resolveBusinessSpecialtyValue(businessSpecialty),
        postalAddress, quartier: quarter === "Autre" ? otherQuarter.trim() : quarter, address, landmark, phone,
        latitude: latitude ? Number(latitude) : null,
        longitude: longitude ? Number(longitude) : null,
        moneyProvider: moneyNumber ? moneyProvider : undefined,
        moneyNumber,
        commissionPercent: commissionValue, payoutMode: payout,
      } });
      setCreatedCode(result.code);
      setName(""); setManagerName(""); setBusinessCategory(""); setBusinessSpecialty(""); setQuarter(""); setOtherQuarter(""); setAddress(""); setPostalAddress(""); setLandmark(""); setPhone("");
      setLatitude(""); setLongitude(""); setMoneyNumber("");
      await refresh();
      toast.success("Commerce créé, en attente de validation");
    } catch (e) { setError(e instanceof Error ? e.message : "Création impossible"); }
    finally { setBusy(false); }
  };
  return (
    <>
      <ManagementMenuGrid>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setRestaurantFormOpen(true)}
        data-tone="creation"
        className="management-menu-tile"
      >
          <span className="management-menu-label"><Plus aria-hidden="true" className="management-menu-icon" />Ajouter un commerce / restaurant</span>
          <ChevronRight aria-hidden="true" className="size-5 shrink-0" />
      </button>
      <Dialog open={restaurantFormOpen} onOpenChange={(open) => {
        setRestaurantFormOpen(open);
        if (!open) { setRestaurantFormAttempted(false); setRestaurantFormTouched({}); }
      }}>
        <DialogContent className="max-h-[92dvh] w-[calc(100vw-1rem)] max-w-2xl overflow-y-auto rounded-3xl p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle>Ajouter un commerce / restaurant</DialogTitle>
            <DialogDescription>Saisissez les coordonnées fournies par le partenaire. Le compte créé restera en attente jusqu’à son activation.</DialogDescription>
          </DialogHeader>
          <div id="admin-restaurant-create-form" className="space-y-3">
            <div className="space-y-2">
              <FormFieldFeedback id="admin-restaurant-name" label="Nom du commerce" required value={name} error={showRestaurantIssue("admin-restaurant-name") ? restaurantIssueFor("admin-restaurant-name")?.message : undefined} valid={name.trim().length >= 2}><input required value={name} onBlur={() => touchRestaurantField("admin-restaurant-name")} onChange={(e) => setName(e.target.value)} placeholder="Nom du commerce" maxLength={100} className="w-full rounded-xl border bg-muted px-3 py-2.5" /></FormFieldFeedback>
              <BusinessClassificationFields
                category={businessCategory}
                specialty={businessSpecialty}
                onCategoryChange={(value) => {
                  setBusinessCategory(value);
                  setBusinessSpecialty(value ? defaultBusinessSpecialty(value) : "");
                }}
                onSpecialtyChange={setBusinessSpecialty}
                validationErrors={{
                  category: showRestaurantIssue("admin-restaurant-category") ? restaurantIssueFor("admin-restaurant-category")?.message : undefined,
                  specialty: showRestaurantIssue("admin-restaurant-specialty") ? restaurantIssueFor("admin-restaurant-specialty")?.message : undefined,
                }}
              />
              <FormFieldFeedback id="admin-restaurant-manager" label="Nom du gérant" required value={managerName} error={showRestaurantIssue("admin-restaurant-manager") ? restaurantIssueFor("admin-restaurant-manager")?.message : undefined} valid={managerName.trim().length >= 2}><input required value={managerName} onBlur={() => touchRestaurantField("admin-restaurant-manager")} onChange={(e) => setManagerName(e.target.value)} placeholder="Nom du gérant" maxLength={100} className="w-full rounded-xl border bg-muted px-3 py-2.5" /></FormFieldFeedback>
              <FormFieldFeedback id="admin-restaurant-quarter" label="Quartier" required value={quarter} error={showRestaurantIssue("admin-restaurant-quarter") ? restaurantIssueFor("admin-restaurant-quarter")?.message : undefined} valid={Boolean(quarter)}>
                <select required value={quarter} onChange={(e) => setQuarter(e.target.value)} className="mt-1 w-full rounded-xl border bg-muted px-3 py-2.5 text-sm text-foreground">
                  <option value="">Choisir un quartier</option>
                  {["Quartier 14", "Cocody", "Sinistré", "Petit Paris", "Koko", "Soba", "Résidentiel", "Téguéré", "Haoussabougou", "Natio Kobadara", "Autre"].map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
              </FormFieldFeedback>
              {quarter === "Autre" && <FormFieldFeedback id="admin-restaurant-other-quarter" label="Préciser le quartier" required value={otherQuarter} error={showRestaurantIssue("admin-restaurant-other-quarter") ? restaurantIssueFor("admin-restaurant-other-quarter")?.message : undefined} valid={Boolean(otherQuarter.trim())}><input required value={otherQuarter} onBlur={() => touchRestaurantField("admin-restaurant-other-quarter")} onChange={(e) => setOtherQuarter(e.target.value)} placeholder="Préciser le quartier" maxLength={100} className="w-full rounded-xl border bg-muted px-3 py-2.5" /></FormFieldFeedback>}
              <FormFieldFeedback id="admin-restaurant-address" label="Adresse" value={address}><input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Adresse" className="w-full rounded-xl border bg-muted px-3 py-2.5" /></FormFieldFeedback>
              <FormFieldFeedback id="admin-restaurant-postal-address" label="Adresse postale (facultatif)" value={postalAddress}><input value={postalAddress} onChange={(e) => setPostalAddress(e.target.value)} placeholder="Ex. BP 412 Korhogo" maxLength={120} className="w-full rounded-xl border bg-muted px-3 py-2.5" /></FormFieldFeedback>
              <FormFieldFeedback id="admin-restaurant-landmark" label="Repère local" value={landmark}><input value={landmark} onChange={(e) => setLandmark(e.target.value)} placeholder="Repère local" className="w-full rounded-xl border bg-muted px-3 py-2.5" /></FormFieldFeedback>
              <FormFieldFeedback id="admin-restaurant-phone" label="Téléphone" value={phone}><input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Téléphone" className="w-full rounded-xl border bg-muted px-3 py-2.5" /></FormFieldFeedback>
              <div className="grid grid-cols-2 gap-2">
                <input value={latitude} onChange={(e) => setLatitude(e.target.value)} inputMode="decimal" placeholder="Latitude GPS" className="w-full rounded-xl border bg-muted px-3 py-2.5" />
                <input value={longitude} onChange={(e) => setLongitude(e.target.value)} inputMode="decimal" placeholder="Longitude GPS" className="w-full rounded-xl border bg-muted px-3 py-2.5" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select value={moneyProvider} onChange={(e) => setMoneyProvider(e.target.value as typeof moneyProvider)} className="rounded-xl border bg-muted px-3 py-2.5">
                  <option>Wave</option><option>Orange Money</option><option>MTN MoMo</option><option>Moov Money</option>
                </select>
                <input value={moneyNumber} onChange={(e) => setMoneyNumber(e.target.value)} inputMode="tel" placeholder="Numéro de reversement" className="w-full rounded-xl border bg-muted px-3 py-2.5" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <FormFieldFeedback id="admin-restaurant-commission" label="Commission %" required value={commission} error={showRestaurantIssue("admin-restaurant-commission") ? restaurantIssueFor("admin-restaurant-commission")?.message : undefined} valid={Number.isFinite(Number(commission)) && Number(commission) >= 0 && Number(commission) <= 15}>
                  <input type="number" min={0} max={15} step="0.1" required value={commission} onChange={(e) => { setCommission(e.target.value); setError(""); }} inputMode="decimal" aria-label="Commission entre 0 et 15 %" className="mt-1 w-full rounded-xl border bg-muted px-3 py-2.5 text-foreground" />
                </FormFieldFeedback>
                <span className="mt-1 block text-xs text-muted-foreground">Valeur autorisée : 0 à 15 %</span>
                <label className="text-xs text-muted-foreground">Reversement
                  <select value={payout} onChange={(e) => setPayout(e.target.value as typeof payout)} className="mt-1 w-full rounded-xl border bg-muted px-3 py-2.5 text-foreground">
                    <option value="hebdomadaire">Hebdomadaire</option><option value="quotidien">Quotidien</option>
                  </select>
                </label>
              </div>
              <FormValidationSummary issues={restaurantFormAttempted ? restaurantFormIssues : []} />
              <Button disabled={busy} onClick={submit} className="w-full">{busy ? "Création…" : "Créer le commerce"}</Button>
            </div>
            {createdCode && (
              <button onClick={() => navigator.clipboard.writeText(createdCode).then(() => toast.success("Code copié"))} className="mt-3 w-full rounded-xl bg-success p-3 text-left font-bold text-success-foreground">
                Code restaurateur : {createdCode} (appuyer pour copier)
              </button>
            )}
            {error && <p className="mt-2 text-sm text-destructive">{error}</p>}
          </div>
        </DialogContent>
      </Dialog>
      <Card title={`Commerces enregistrés (${rows.length})`} managementTone="clients" leading={<UsersRound aria-hidden="true" className="size-4" />}>
        <ManagementMenuGrid>
        {rows.map((restaurant) => (
          <AccordionSection key={restaurant.id} title={`${restaurant.nom} · ${restaurant.statut}`} managementTone="clients" contentClassName="space-y-2">
            <p className="text-xs text-muted-foreground">{restaurant.quartier || "Quartier non renseigné"} · {restaurant.telephone || "Téléphone non renseigné"}</p>
            {(restaurant.manager_name || restaurant.postal_address) && <p className="text-xs text-muted-foreground">{restaurant.manager_name ? `Gérant : ${restaurant.manager_name}` : ""}{restaurant.manager_name && restaurant.postal_address ? " · " : ""}{restaurant.postal_address ? `Adresse postale : ${restaurant.postal_address}` : ""}</p>}
            {restaurant.access.map((access) => (
              <p key={access.code} className="mt-1 text-xs">Code : {access.code} · {access.active ? "Actif" : "Désactivé"}</p>
            ))}
            <fieldset disabled={!restaurant.businessCategoryFeatureAvailable || categorySaving[restaurant.id]} className="space-y-2 disabled:opacity-60">
              <BusinessClassificationFields
                category={(restaurant.business_category as BusinessCategoryId | null) ?? ""}
                specialty={restaurant.business_specialty ?? ""}
                commitCustomOnBlur
                onCategoryChange={(category) => {
                  if (category) void handleRestaurantBusinessCategoryChange(restaurant, category, defaultBusinessSpecialty(category));
                }}
                onSpecialtyChange={(specialty) => {
                  const category = restaurant.business_category as BusinessCategoryId | null;
                  if (category && specialty) void handleRestaurantBusinessCategoryChange(restaurant, category, specialty);
                }}
              />
            </fieldset>
            {!restaurant.businessCategoryFeatureAvailable && <p className="text-xs text-muted-foreground">Appliquez la migration des profils pour gérer catégorie et spécialité.</p>}
            <RestaurantApiIntegration admin={admin} restaurantId={restaurant.id} restaurantName={restaurant.nom} />
            <label className="flex min-h-12 items-center gap-3 rounded-xl border border-amber-300/60 bg-amber-50/70 px-3 py-2 text-sm font-semibold text-amber-950 dark:bg-amber-950/20 dark:text-amber-100">
              <input
                type="checkbox"
                checked={restaurant.partenaire}
                disabled={!restaurant.partnerFeatureAvailable || partnerSaving[restaurant.id] || (!restaurant.partenaire && rows.filter((row) => row.partenaire).length >= 2)}
                onChange={(event) => void handleRestaurantPartnerChange(restaurant, event.currentTarget.checked)}
                aria-label={`Mettre ${restaurant.nom} à la une comme partenaire VIVIS`}
                className="size-4 accent-amber-600"
              />
              <span className="min-w-0 flex-1">{partnerSaving[restaurant.id] ? "Mise à jour…" : restaurant.partnerFeatureAvailable ? "À la une · Partenaire VIVIS" : "Partenaire · migration de base requise"}</span>
              {restaurant.partenaire && <Star aria-hidden="true" className="size-4 fill-current" />}
            </label>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <select aria-label={`Statut ${restaurant.nom}`} value={restaurant.statut} onChange={async (e) => {
                try {
                  await update({ data: {
                    code: admin, restaurantId: restaurant.id, status: e.target.value as "en_attente" | "actif" | "ferme" | "suspendu",
                    commissionPercent: restaurant.taux_commission_bps / 100, payoutMode: restaurant.mode_reversement,
                  } });
                  await refresh();
                } catch (err) { setError(err instanceof Error ? err.message : "Modification impossible"); }
              }} className="rounded-xl border bg-muted px-2 py-2 text-sm">
                <option value="en_attente">En attente</option><option value="actif">Actif</option><option value="ferme">Fermé</option><option value="suspendu">Suspendu</option>
              </select>
              <select aria-label={`Reversement ${restaurant.nom}`} value={restaurant.mode_reversement} onChange={async (e) => {
                try {
                  await update({ data: {
                    code: admin, restaurantId: restaurant.id, status: restaurant.statut,
                    commissionPercent: restaurant.taux_commission_bps / 100, payoutMode: e.target.value as "quotidien" | "hebdomadaire",
                  } });
                  await refresh();
                } catch (err) { setError(err instanceof Error ? err.message : "Modification impossible"); }
              }} className="rounded-xl border bg-muted px-2 py-2 text-sm">
                <option value="hebdomadaire">Hebdomadaire</option><option value="quotidien">Quotidien</option>
              </select>
            </div>
            <div className="mt-3 grid grid-cols-[1fr_auto] items-end gap-2 rounded-xl border p-3">
              <label className="text-xs font-semibold text-muted-foreground">Commission VIVIS (%)
                <input aria-label={`Commission de ${restaurant.nom}`} type="number" min="0" max="15" step="0.1"
                  value={commissionEdits[restaurant.id] ?? String(restaurant.taux_commission_bps / 100)}
                  onChange={(event) => setCommissionEdits((current) => ({ ...current, [restaurant.id]: event.target.value }))}
                  className="mt-1 w-full rounded-xl border bg-muted px-3 py-2 text-sm text-foreground" />
              </label>
              <Button size="sm" variant="outline" disabled={busy} onClick={async () => {
                const commissionPercent = Number(commissionEdits[restaurant.id] ?? restaurant.taux_commission_bps / 100);
                if (!Number.isFinite(commissionPercent) || commissionPercent < 0 || commissionPercent > 15) {
                  setError("La commission doit être comprise entre 0 % et 15 %.");
                  return;
                }
                try {
                  await update({ data: { code: admin, restaurantId: restaurant.id, status: restaurant.statut, commissionPercent, payoutMode: restaurant.mode_reversement } });
                  await refresh();
                  toast.success(`Commission de ${restaurant.nom} mise à jour`);
                } catch (err) { setError(err instanceof Error ? err.message : "Modification de la commission impossible"); }
              }}>Enregistrer</Button>
            </div>
          </AccordionSection>
        ))}
        {rows.length === 0 && <p className="text-sm text-muted-foreground">Aucun restaurant en base.</p>}
        </ManagementMenuGrid>
      </Card>
      </ManagementMenuGrid>
    </>
  );
}

const WELCOME: Record<Role, string> = {
  admin: "Espace d'administration : gérez les codes d'accès, les stocks et les indicateurs VIVIS.",
  ceo: "Pilotez l’activité VIVIS à Korhogo depuis votre espace de direction.",
  distributeur: "Suivez vos bons de commande, vos factures et l'état de vos stocks.",
  fournisseur: "Gérez les stocks de votre dépôt et vos approvisionnements.",
  livreur: "Prêt pour vos tournées ? Consultez vos courses disponibles et vos gains.",
  client: "Commandez repas, courses et colis, puis suivez chaque livraison.",
  restaurant: "Lancez vos livraisons de repas et commandez vos provisions en toute simplicité.",
  restaurateur: "Gérez les commandes entrantes, le menu et l'activité de votre restaurant.",
  restaurateur_equipe: "Accédez aux commandes et au menu de votre restaurant, sans les données financières.",
  particulier: "Expédiez vos colis et suivez vos envois en temps réel.",
};

const TABS: Record<Role, { id: string; label: string; icon: typeof Bell }[]> = {
  admin: [
    { id: "commandes", label: "Commandes", icon: ClipboardList },
    { id: "drivers", label: "Livreurs", icon: Truck },
    { id: "restaurants", label: "Commerces", icon: ShoppingBag },
    { id: "finances", label: "Finances", icon: Wallet },
    { id: "plus", label: "Réglages", icon: Settings },
  ],
  ceo: [],
  distributeur: [
    { id: "bons", label: "Bons", icon: ClipboardList }, { id: "stats", label: "Stats", icon: BarChart3 }, { id: "factures", label: "Factures", icon: Receipt },
    { id: "stocks", label: "Stocks", icon: Boxes }, { id: "carte", label: "Carte", icon: MapPin }, { id: "regles", label: "Règles", icon: Settings },
  ],
  fournisseur: [{ id: "stocks", label: "Stocks", icon: Boxes }, { id: "api", label: "API", icon: Plug }],
  livreur: [{ id: "courses", label: "Courses", icon: Truck }, { id: "carte", label: "Itinéraire", icon: MapPin }, { id: "wallet", label: "Portefeuille", icon: Wallet }, { id: "activite", label: "Activité", icon: History }, { id: "profile", label: "Profil", icon: UserRound }],
  client: [
    { id: "commander", label: "Restaurants", icon: ShoppingBag },
    { id: "colis", label: "Colis", icon: Package },
    { id: "suivi", label: "Suivi", icon: Truck },
    { id: "profil", label: "Profil", icon: UserRound },
  ],
  restaurant: [{ id: "lancer", label: "Repas", icon: UtensilsCrossed }, { id: "bon", label: "Provisions", icon: ClipboardList }, { id: "commander", label: "Catalogue", icon: ShoppingBag }, { id: "suivi", label: "Suivi", icon: Package }, { id: "historique", label: "Historique", icon: History }],
  restaurateur: [{ id: "restaurant-commandes", label: "Commandes", icon: ClipboardList }, { id: "restaurant-menu", label: "Menu", icon: ShoppingBag }, { id: "restaurant-clients", label: "Clients", icon: UserRound }, { id: "restaurant-profile", label: "Profil", icon: Settings }, { id: "restaurant-sales", label: "Ventes", icon: BarChart3 }, { id: "historique", label: "Historique", icon: History }],
  restaurateur_equipe: [{ id: "restaurant-commandes", label: "Commandes", icon: ClipboardList }, { id: "restaurant-menu", label: "Menu", icon: ShoppingBag }, { id: "restaurant-clients", label: "Clients", icon: UserRound }, { id: "historique", label: "Historique", icon: History }],
  particulier: [{ id: "colis", label: "Nouveau colis", icon: Package }, { id: "profil", label: "Profil", icon: UserRound }, { id: "suivi", label: "Suivi", icon: Truck }, { id: "historique", label: "Historique", icon: History }],
};

const CLIENT_PROFILE_SECTIONS = [
  { id: "account", label: "Compte", icon: UserRound },
  { id: "settings", label: "Paramètres", icon: Settings },
  { id: "support", label: "Règles et support", icon: LifeBuoy },
  { id: "address", label: "Mes adresses", icon: MapPin },
  { id: "history", label: "Historique", icon: History },
  { id: "stats", label: "Stats", icon: BarChart3 },
] as const;
type ClientProfileSection = (typeof CLIENT_PROFILE_SECTIONS)[number]["id"];
const CLIENT_PROFILE_DOT_COLORS: Record<ClientProfileSection, string> = {
  account: "#F59E0B",
  settings: "#3B82F6",
  support: "#3B82F6",
  address: "#22A055",
  history: "#14B8A6",
  stats: "#8B5CF6",
};

const ADMIN_PLUS_SECTIONS = [
  { id: "regles", label: "Règles et support", icon: Settings, tone: "settings" },
  { id: "hero", label: "Page d’accueil", icon: ImagePlus, tone: "creation" },
  { id: "tarifs", label: "Tarifs", icon: MapPin, tone: "payments" },
  { id: "codes", label: "Codes", icon: KeyRound, tone: "codes" },
  { id: "carnet", label: "Carnet", icon: UserRound, tone: "clients" },
  { id: "stats", label: "Stats", icon: BarChart3, tone: "finance" },
  { id: "historique", label: "Historique", icon: History, tone: "orders" },
] as const;
type AdminPlusSection = (typeof ADMIN_PLUS_SECTIONS)[number]["id"];
type AdminFinanceSection = "paiements" | "portefeuilles";

const ORDER_STATUS_LABELS: Record<string, string> = {
  bon: "Bon en attente de facture",
  nouvelle: "Nouvelle commande",
  acceptee: "Acceptée",
  en_preparation: "En préparation",
  prete: "Prête à récupérer",
  ready_for_pickup: "Prête à récupérer",
  chauffeur_assigne: "Livreur attribué",
  retiree: "Récupérée par le livreur",
  en_livraison: "En livraison",
  livree: "Livrée",
  payee: "Payée",
  annulee: "Annulée",
  cloturee: "Clôturée",
};

const ORDER_KIND_LABELS: Record<string, string> = {
  repas: "Repas",
  restaurant: "Restaurant",
  catalogue: "Catalogue",
  colis: "Colis",
  course: "Course",
  bon: "Provisions",
};

function orderKindLabel(kind: string) {
  return ORDER_KIND_LABELS[kind] ?? kind;
}

function orderEventSummary(event: OrderNotificationEvent) {
  if (event.event_type === "created") {
    return event.status === "bon" ? "Bon de commande créé" : "Nouvelle commande créée";
  }
  const changes: string[] = [];
  if (event.previous_status !== event.status) {
    changes.push(`Commande : ${ORDER_STATUS_LABELS[event.status] ?? event.status.replaceAll("_", " ")}`);
  }
  if (event.previous_restaurant_status !== event.restaurant_status && event.restaurant_status) {
    changes.push(`Préparation : ${ORDER_STATUS_LABELS[event.restaurant_status] ?? event.restaurant_status.replaceAll("_", " ")}`);
  }
  if (event.previous_payment_status !== event.payment_status && event.payment_status) {
    changes.push(`Paiement : ${event.payment_status.replaceAll("_", " ")}`);
  }
  return changes.join(" · ") || "Commande mise à jour";
}

function notificationTabForRole(role: Role) {
  if (role === "admin") return "commandes";
  if (role === "restaurateur" || role === "restaurateur_equipe") return "restaurant-commandes";
  if (role === "livreur") return "courses";
  if (role === "distributeur") return "bons";
  if (role === "fournisseur") return "stocks";
  return "suivi";
}

const ABIDJAN_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Abidjan",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function abidjanDateKey(value: string | Date) {
  return ABIDJAN_DATE_FORMATTER.format(typeof value === "string" ? new Date(value) : value);
}

async function showForegroundPush(payload: import("firebase/messaging").MessagePayload, registration: ServiceWorkerRegistration) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  const data = payload.data ?? {};
  const title = payload.notification?.title || data["title"] || "VIVIS";
  const body = payload.notification?.body || data["body"] || "Vous avez une nouvelle notification.";
  const options: NotificationOptions & { renotify: boolean; vibrate: number[] } = {
    body,
    icon: "/favicon.png",
    badge: "/favicon.png",
    tag: data["notificationTag"] || data["orderId"] || `vivis-${Date.now()}`,
    requireInteraction: true,
    renotify: true,
    vibrate: [250, 100, 250],
    silent: false,
    data: { ...data, path: data["path"] || "/" },
  };
  await registration.showNotification(title, options);
}

type ListedOrderRecord = Awaited<ReturnType<typeof listOrders>>[number];

function mapListedOrder(row: ListedOrderRecord): Order {
  return {
    id: row.ref,
    dbId: row.id,
    client: row.client_name,
    depotId: "d1",
    lines: row.lines,
    mode: row.mode === "bloquee" ? "bloquee" : "modifiable",
    status: row.status === "bon" ? "bon"
      : ["planifiee", "nouvelle", "restaurant_recue"].includes(row.status) ? "en_attente"
      : row.status === "livree" ? "livree"
      : ["acceptee", "ready_for_pickup", "chauffeur_assigne", "retiree"].includes(row.status) ? "en_livraison"
      : row.status === "annulee" ? "annulee" : "payee",
    rawStatus: row.status,
    cancelReason: row.motif_annulation,
    fee: row.fee,
    goods: row.goods,
    description: row.description,
    address: row.address,
    lat: row.lat,
    lng: row.lng,
    deliveryQuartier: row.delivery_quartier,
    deliveryAddressLabel: row.delivery_address_label,
    deliveryLandmark: row.delivery_landmark,
    ...(row.sourceType ? { sourceType: row.sourceType } : {}),
    ...(row.externalOrderRef ? { externalOrderRef: row.externalOrderRef } : {}),
    ...(row.kind ? { kind: row.kind as NonNullable<Order["kind"]> } : {}),
    restaurantId: row.restaurantId ?? row.restaurant_id,
    restaurantName: row.restaurantName ?? null,
    restaurantLat: row.restaurantLat ?? null,
    restaurantLng: row.restaurantLng ?? null,
    ...(row.restaurantItems ? { restaurantItems: row.restaurantItems } : {}),
    ...(row.restaurantReviews ? { restaurantReviews: row.restaurantReviews } : {}),
    restaurantStatus: row.statut_preparation,
    ...(row.invoices ? { invoices: row.invoices } : {}),
    restaurantDeliveredAt: row.restaurant_delivered_at,
    deliveredAt: row.delivered_at ?? row.deliveredAt,
    receivedAt: row.created_at,
    readyAt: row.ready_at ?? row.heure_prete,
    pickedUpAt: row.picked_up_at ?? row.heure_retrait,
    closedAt: row.heure_cloture,
    archivedAt: row.archived_at,
    restaurantCommission: row.commission_vivis,
    restaurantNet: row.part_restaurant,
    driverEarning: row.delivery_driver_amount,
    vivisDeliveryEarning: row.delivery_vivis_amount,
    distributorEarning: row.delivery_distributor_amount,
    driverSharePercent: row.delivery_driver_share_percent,
    pickupAddress: row.pickup_address,
    pickupContact: row.pickup_contact,
    parcelDirection: row.parcel_direction as "send" | "receive" | null,
    pickupScheduledAt: row.pickup_scheduled_at,
    deliveryContact: row.delivery_contact,
    paymentMode: row.paiement_mode as PaymentTiming,
    paymentMethod: row.payment_method as PaymentMethod | null,
    paymentStatus: row.paiement_statut,
    paymentReference: row.payment_reference,
    deliveryConfirmationCode: row.deliveryConfirmationCode ?? null,
    gpsTrackingEnabled: row.gps_tracking_enabled,
    driverLat: row.driver_lat,
    driverLng: row.driver_lng,
    driverLocationUpdatedAt: row.driver_location_updated_at,
    gpsTrack: (row.gps_track ?? []).map((point: any) => ({ lat: point.lat, lng: point.lng, capturedAt: point.captured_at })),
    driver: row.driver_name,
    driverCode: row.driver_code,
    createdAt: row.created_at,
    acceptedAt: row.accepted_at,
    adminAssignedAt: row.admin_assigned_at,
    ...(row.paid_at ? { paidAt: row.paid_at } : {}),
    rating: row.rating,
    review: row.review,
    refusals: row.refusals,
  };
}

async function copyTextToClipboard(value: string) {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(value);
    return;
  }
  const input = document.createElement("textarea");
  input.value = value;
  input.style.position = "fixed";
  input.style.opacity = "0";
  document.body.append(input);
  input.select();
  const copied = document.execCommand("copy");
  input.remove();
  if (!copied) throw new Error("Copie impossible sur cet appareil");
}

function Shell({ user, store, onLogout, onUserNameChange }: { user: { role: Role; name: string; code: string; allowedRoles?: string[]; activeView?: "ceo" | "driver" | "admin" | "restaurant" | null; adminMfaVerified?: boolean; linkedDriverCode?: string | null; linkedRestaurantCode?: string | null; linkedRestaurantId?: string | null; loginType?: SavedConnectionType; loginIdentifier?: string; accountAuthenticated?: true }; store: Store; onLogout: () => void; onUserNameChange: (name: string) => void }) {
  const tabs = TABS[user.role];
  const switcherActiveView: SwitchableRole | null = user.activeView
    ?? (user.role === "ceo" ? "ceo" : user.role === "livreur" ? "driver" : user.role === "admin" ? "admin"
      : ["restaurant", "restaurateur", "restaurateur_equipe"].includes(user.role) ? "restaurant" : null);
  const restaurantPendingCount = user.role === "restaurateur" || user.allowedRoles?.includes("restaurant")
    ? store.orders.filter((order) => (!user.linkedRestaurantId || order.restaurantId === user.linkedRestaurantId)
      && (order.rawStatus === "restaurant_recue" || order.rawStatus === "recue" || order.restaurantStatus === "recue")).length
    : 0;
  const navigationTabs = user.role === "restaurateur"
    ? [
        { id: "restaurant-commandes", label: "Commandes", icon: ClipboardList },
        { id: "restaurant-menu", label: "Menu", icon: ShoppingBag },
        { id: "historique", label: "Historique", icon: History },
        { id: "restaurant-profile", label: "Profil", icon: Settings },
      ]
    : tabs;
  const [tab, setTab] = useState(user.role === "admin" ? "commandes" : tabs[0]?.id ?? "historique");
  const [roleSwitchBusy, setRoleSwitchBusy] = useState(false);
  const [requestedAssignmentOrderId, setRequestedAssignmentOrderId] = useState<string | null>(null);
  const [restaurantHoursShortcut, setRestaurantHoursShortcut] = useState(false);
  const restaurantProfileTabSelected = user.role === "restaurateur"
    && ["restaurant-profile", "restaurant-clients", "restaurant-sales"].includes(tab);
  const [welcomeVisible, setWelcomeVisible] = useState(true);
  useEffect(() => {
    setWelcomeVisible(true);
    const timer = window.setTimeout(() => setWelcomeVisible(false), 5000);
    return () => window.clearTimeout(timer);
  }, [user.code]);
  const [clientProfileSection, setClientProfileSection] = useState<ClientProfileSection>("account");
  const [supportDialogOpen, setSupportDialogOpen] = useState(false);
  const [supportOrderId, setSupportOrderId] = useState<string | null>(null);
  const [customerCodeCopied, setCustomerCodeCopied] = useState(false);
  const [restaurantReorder, setRestaurantReorder] = useState<RestaurantReorderRequest | null>(null);
  const reorderSequence = useRef(0);
  const clearRestaurantReorder = useCallback(() => setRestaurantReorder(null), []);
  const startRestaurantReorder = useCallback((order: Order) => {
    if (!order.restaurantId || !order.restaurantItems?.length) {
      toast.error("Les plats de cette commande ne sont pas disponibles pour une nouvelle commande.");
      return;
    }
    reorderSequence.current += 1;
    setRestaurantReorder({
      requestId: reorderSequence.current,
      orderRef: order.id,
      restaurantId: order.restaurantId,
      items: order.restaurantItems.map((item) => ({
        dishId: item.dishId,
        quantity: item.quantity,
        ...(item.optionsPrice === undefined ? {} : { optionsPrice: item.optionsPrice }),
      })),
    });
    setTab("commander");
  }, []);
  const [adminFinanceSection, setAdminFinanceSection] = useState<AdminFinanceSection>("paiements");
  const [adminPlusSection, setAdminPlusSection] = useState<AdminPlusSection | null>(null);
  const [headerCartItemCount, setHeaderCartItemCount] = useState(0);
  const [headerCartOpenRequest, setHeaderCartOpenRequest] = useState(0);
  const navRef = useRef<HTMLElement | null>(null);
  const [restaurantProfile, setRestaurantProfile] = useState<RestaurantProfile | null>(null);
  const showRestaurantIdentity = user.role === "restaurateur" || user.role === "restaurateur_equipe";
  const compactHeaderIdentity = user.role === "client" || user.role === "restaurateur";
  const loadWallets = useServerFn(getWallets);
  const changeRoleView = useServerFn(switchCeoRoleView);
  const loadDriverRating = useServerFn(getDriverRatingSummary);
  const loadDeliverySettings = useServerFn(getDeliverySettings);
  const loadDriverAvailability = useServerFn(getDriverAvailability);
  const saveDriverAvailability = useServerFn(setDriverAvailability);
  const loadCustomerLocation = useServerFn(getCustomerDeliveryLocation);
  const saveCustomerLocationFn = useServerFn(saveCustomerDeliveryLocation);
  const loadCustomerProfile = useServerFn(getCustomerProfile);
  const loadWhatsAppSupport = useServerFn(getWhatsAppSupportSettings);
  const [customerProfilePhotoUrl, setCustomerProfilePhotoUrl] = useState<string | null>(null);
  const [customerPhone, setCustomerPhone] = useState<string | null>(null);
  const [whatsAppSupport, setWhatsAppSupport] = useState<WhatsAppSupportSettings | null>(null);
  const loadOrderNotifications = useServerFn(listOrderNotifications);
  const loadSupplierStockNotifications = useServerFn(listSupplierStockNotifications);
  const loadAdminSignupNotifications = useServerFn(listAdminSignupNotifications);
  const loadNotificationReadState = useServerFn(getNotificationReadState);
  const saveNotificationReadState = useServerFn(markNotificationsRead);
  const updatePresence = useServerFn(heartbeatUserPresence);
  const loadOnlineUserCount = useServerFn(getOnlineUserCount);
  const loadOnlineUsers = useServerFn(getOnlineUsers);
  const [customerLocation, setCustomerLocation] = useState<CustomerDeliveryLocation | null>(null);
  const [customerLocationLoading, setCustomerLocationLoading] = useState(false);
  const [customerLocationError, setCustomerLocationError] = useState("");
  const [walletSummary, setWalletSummary] = useState<WalletSummary | null>(null);
  const [walletLoading, setWalletLoading] = useState(false);
  const [walletError, setWalletError] = useState("");
  const [driverRatingSummary, setDriverRatingSummary] = useState<Awaited<ReturnType<typeof getDriverRatingSummary>> | null>(null);
  const [orderNotificationEvents, setOrderNotificationEvents] = useState<OrderNotificationEvent[]>([]);
  const [stockNotificationEvents, setStockNotificationEvents] = useState<SupplierStockEvent[]>([]);
  const [signupNotificationEvents, setSignupNotificationEvents] = useState<AdminSignupEvent[]>([]);
  const [orderNotificationUnreadCount, setOrderNotificationUnreadCount] = useState(0);
  const [stockNotificationUnreadCount, setStockNotificationUnreadCount] = useState(0);
  const [signupNotificationUnreadCount, setSignupNotificationUnreadCount] = useState(0);
  const [onlineUserCount, setOnlineUserCount] = useState<number | null>(null);
  const [onlineUsersOpen, setOnlineUsersOpen] = useState(false);
  const [onlineUsers, setOnlineUsers] = useState<OnlinePresenceUser[]>([]);
  const [onlineUsersLoading, setOnlineUsersLoading] = useState(false);
  const [onlineUsersError, setOnlineUsersError] = useState("");
  const [onlineUsersRetryKey, setOnlineUsersRetryKey] = useState(0);
  const [storeAlertsSeenCount, setStoreAlertsSeenCount] = useState(0);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const notificationsRootRef = useRef<HTMLDivElement | null>(null);
  const latestOrderEventId = useRef(0);
  const lastSeenOrderEventId = useRef(0);
  const latestStockEventId = useRef(0);
  const lastSeenStockEventId = useRef(0);
  const latestSignupEventId = useRef(0);
  const lastSeenSignupEventId = useRef(0);
  const notificationProducts = useRef(store.products);
  useEffect(() => { notificationProducts.current = store.products; }, [store.products]);
  useEffect(() => {
    const sessionId = window.crypto.randomUUID();
    let active = true;
    let sending = false;
    const sendHeartbeat = () => {
      if (!active || sending) return;
      sending = true;
      void updatePresence({ data: { code: user.code, sessionId } })
        .catch(() => {})
        .finally(() => { sending = false; });
    };
    const refreshOnVisibility = () => {
      if (document.visibilityState === "visible") sendHeartbeat();
    };
    sendHeartbeat();
    const timer = window.setInterval(sendHeartbeat, 30_000);
    window.addEventListener("focus", sendHeartbeat);
    document.addEventListener("visibilitychange", refreshOnVisibility);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", sendHeartbeat);
      document.removeEventListener("visibilitychange", refreshOnVisibility);
    };
  }, [updatePresence, user.code]);
  useEffect(() => {
    if (user.role !== "admin") {
      setOnlineUserCount(null);
      return;
    }
    let active = true;
    const refreshOnlineCount = async () => {
      try {
        const result = await loadOnlineUserCount({ data: { code: user.code } });
        if (active) setOnlineUserCount(result.count);
      } catch { /* Keep the last count visible while the next refresh retries. */ }
    };
    void refreshOnlineCount();
    const timer = window.setInterval(() => void refreshOnlineCount(), 15_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [loadOnlineUserCount, user.code, user.role]);
  useEffect(() => {
    if (user.role !== "admin" || !onlineUsersOpen) return;
    let active = true;
    let refreshing = false;
    const refreshOnlineUsers = async () => {
      if (!active || refreshing) return;
      refreshing = true;
      setOnlineUsersLoading(true);
      try {
        const result = await loadOnlineUsers({ data: { code: user.code } });
        if (active) {
          setOnlineUsers(result.users);
          setOnlineUserCount(result.users.length);
          setOnlineUsersError("");
        }
      } catch (error) {
        if (active) setOnlineUsersError(error instanceof Error ? error.message : "Impossible de charger les utilisateurs en ligne.");
      } finally {
        refreshing = false;
        if (active) setOnlineUsersLoading(false);
      }
    };
    void refreshOnlineUsers();
    const timer = window.setInterval(() => void refreshOnlineUsers(), 15_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [loadOnlineUsers, onlineUsersOpen, onlineUsersRetryKey, user.code, user.role]);
  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const settings = await loadWhatsAppSupport({ data: { code: user.code } });
        if (active) setWhatsAppSupport(settings);
      } catch { /* Keep the current support button state if settings cannot be refreshed. */ }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 30_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [loadWhatsAppSupport, user.code]);
  const [deliveryShareError, setDeliveryShareError] = useState("");
  const [driverAvailable, setDriverAvailable] = useState<boolean | null>(null);
  const [driverDiscipline, setDriverDiscipline] = useState<{ dailyLatePickups: number; suspendedUntil: string | null } | null>(null);
  const [availabilityBusy, setAvailabilityBusy] = useState(false);
  const [availabilityError, setAvailabilityError] = useState("");
  const canViewWallets = user.role === "admin" || user.role === "livreur";
  const setDriverShare = store.setDriverShare;
  const activeInnerSection = user.role === "client" && tab === "profil"
    ? clientProfileSection
    : user.role === "admin" && tab === "finances"
      ? adminFinanceSection
      : user.role === "admin" && tab === "plus"
        ? adminPlusSection
        : "";
  const showAppVersionFooter = (user.role === "admin" && tab === "plus")
    || (user.role === "restaurateur" && tab === "restaurant-profile")
    || (user.role === "restaurateur_equipe" && ["restaurant-commandes", "restaurant-menu"].includes(tab))
    || (user.role === "livreur" && tab === "profile")
    || ((user.role === "client" || user.role === "particulier") && tab === "profil")
    || (user.role === "distributeur" && tab === "regles")
    || (user.role === "fournisseur" && tab === "api")
    || (user.role === "restaurant" && tab === "historique");
  useEffect(() => {
    if (!notificationsOpen) return;
    const dismissOnOutsidePointer = (event: PointerEvent) => {
      const root = notificationsRootRef.current;
      if (root && event.target instanceof Node && !root.contains(event.target)) {
        setNotificationsOpen(false);
      }
    };
    document.addEventListener("pointerdown", dismissOnOutsidePointer);
    return () => document.removeEventListener("pointerdown", dismissOnOutsidePointer);
  }, [notificationsOpen]);
  useEffect(() => {
    if (!tabs.some(({ id }) => id === tab)) setTab(tabs[0]?.id ?? "historique");
  }, [tab, tabs]);
  useEffect(() => {
    if (tab !== "plus") setAdminPlusSection(null);
  }, [tab]);
  useEffect(() => {
    const nav = navRef.current;
    const activeTab = nav?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    if (!nav || !activeTab) return;
    nav.scrollTo({
      left: activeTab.offsetLeft - (nav.clientWidth - activeTab.offsetWidth) / 2,
      behavior: "smooth",
    });
  }, [tab]);
  useEffect(() => {
    if (user.role !== "livreur") return;
    let active = true;
    const refreshDiscipline = () => void loadDriverAvailability({ data: { code: user.code } })
      .then((result) => {
        if (active) {
          setDriverAvailable(result.available);
          setDriverDiscipline({ dailyLatePickups: result.dailyLatePickups, suspendedUntil: result.suspendedUntil });
          setAvailabilityError("");
        }
      })
      .catch(() => {
        if (active) setAvailabilityError("Impossible de charger votre disponibilité.");
      });
    refreshDiscipline();
    const timer = window.setInterval(refreshDiscipline, 30_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [loadDriverAvailability, user.code, user.role]);
  useEffect(() => {
    if (user.role !== "client") return;
    let active = true;
    setCustomerLocationLoading(true);
    void loadCustomerLocation({ data: { code: user.code } })
      .then((location) => {
        if (!active) return;
        setCustomerLocation(location);
        setCustomerLocationError("");
      })
      .catch((error) => {
        if (active) setCustomerLocationError(error instanceof Error ? error.message : "Impossible de charger votre adresse.");
      })
      .finally(() => { if (active) setCustomerLocationLoading(false); });
    return () => { active = false; };
  }, [loadCustomerLocation, user.code, user.role]);
  useEffect(() => {
    if (!["client", "particulier"].includes(user.role)) {
      setCustomerProfilePhotoUrl(null);
      setCustomerPhone(null);
      return;
    }
    let active = true;
    setCustomerProfilePhotoUrl(null);
    void loadCustomerProfile({ data: { code: user.code } })
      .then((profile) => {
        if (!active) return;
        setCustomerProfilePhotoUrl(profile.photoUrl);
        setCustomerPhone(profile.phone);
      })
      .catch(() => {
        if (!active) return;
        setCustomerProfilePhotoUrl(null);
        setCustomerPhone(null);
      });
    return () => { active = false; };
  }, [loadCustomerProfile, user.code, user.role]);
  const saveCustomerLocation = async (location: CustomerDeliveryLocation) => {
    const saved = await saveCustomerLocationFn({ data: { code: user.code, ...location } });
    setCustomerLocation(saved);
    setCustomerLocationError("");
    const parts = splitDeliveryAddress(saved.address);
    if (parts.neighborhood && parts.details.trim()) {
      try {
        const currentAddresses = await listClientAddresses({ data: { code: user.code } });
        const alreadySaved = currentAddresses.some((address: any) =>
          normalizeNeighborhood(address.neighborhood) === normalizeNeighborhood(parts.neighborhood)
          && address.landmark.trim().toLocaleLowerCase("fr") === parts.details.trim().toLocaleLowerCase("fr"),
        );
        if (!alreadySaved) {
          await saveClientAddress({ data: {
            code: user.code,
            iconType: "home",
            label: "Maison",
            neighborhood: parts.neighborhood,
            landmark: parts.details,
            latitude: saved.lat,
            longitude: saved.lng,
            isDefault: !currentAddresses.some((address: any) => address.isDefault),
          } });
        }
      } catch {
        toast.warning("Adresse GPS enregistrée. Vous pouvez l’ajouter au carnet depuis Mes adresses.");
      }
    }
    return saved;
  };
  const toggleDriverAvailability = async () => {
    if (driverAvailable === null || availabilityBusy) return;
    setAvailabilityBusy(true);
    setAvailabilityError("");
    try {
      const result = await saveDriverAvailability({ data: { code: user.code, available: !driverAvailable } });
      setDriverAvailable(result.available);
      await refresh();
    } catch (error) {
      setAvailabilityError(error instanceof Error ? error.message : "Impossible d'enregistrer votre disponibilité. Réessayez.");
    } finally {
      setAvailabilityBusy(false);
    }
  };
  useEffect(() => {
    const refresh = async () => {
      try {
        const settings = await loadDeliverySettings({ data: { code: user.code } });
        setDriverShare(settings.driverShare);
        setDeliveryShareError("");
      } catch {
        setDeliveryShareError("Impossible de charger le partage des frais de livraison. Les montants affichés peuvent être incomplets.");
      }
    };
    void refresh();
    const timer = setInterval(() => void refresh(), 10000);
    return () => clearInterval(timer);
  }, [loadDeliverySettings, setDriverShare, user.code]);
  const refreshWallets = async () => {
    if (!canViewWallets) return;
    setWalletLoading(true);
    try { setWalletSummary(await loadWallets({ data: { code: user.code } })); setWalletError(""); }
    catch { setWalletError("Impossible de charger les portefeuilles. Réessayez."); }
    finally { setWalletLoading(false); }
  };
  useEffect(() => {
    if (!canViewWallets) return;
    void refreshWallets();
    const timer = setInterval(() => void refreshWallets(), 10000);
    return () => clearInterval(timer);
  }, [user.code]);
  useEffect(() => {
    if (user.role !== "livreur") {
      setDriverRatingSummary(null);
      return;
    }
    let active = true;
    const refreshRating = () => loadDriverRating({ data: { code: user.code } })
      .then((summary) => { if (active) setDriverRatingSummary(summary); })
      .catch(() => {});
    void refreshRating();
    const timer = setInterval(() => void refreshRating(), 60000);
    return () => { active = false; clearInterval(timer); };
  }, [loadDriverRating, user.code, user.role]);
  const list = useServerFn(listOrders);
  const loadInventory = useServerFn(getInventory);
  const refreshInventory = async () => {
    try {
      const inventory = await loadInventory({ data: { code: user.code } });
      store.setProducts(inventory.products); store.setDepots(inventory.depots); store.setInventoryError("");
    } catch { store.setInventoryError("Impossible de charger les produits et stocks."); throw new Error("Actualisation des stocks impossible"); }
    finally { store.setInventoryLoading(false); }
  };
  useEffect(() => {
    void refreshInventory().catch(() => {});
    const timer = setInterval(() => void refreshInventory().catch(() => {}), 10000);
    return () => clearInterval(timer);
  }, [user.code]);
  const refresh = () => list({ data: { code: user.code } })
    .then((rows) => {
      store.setOrders(rows.map(mapListedOrder));
      store.setOrderSyncError("");
      store.setOrdersLoaded(true);
    })
    .catch((error) => {
      store.setOrderSyncError(requestErrorMessage(error, "Impossible d’actualiser vos commandes."));
      store.setOrdersLoaded(true);
    });
  useEffect(() => { refresh(); const t = setInterval(refresh, ["livreur", "restaurateur", "restaurateur_equipe"].includes(user.role) ? 3000 : ["admin", "client"].includes(user.role) ? 5000 : 10000); return () => clearInterval(t); }, []);
  useEffect(() => {
    const storageKey = `vivis-order-events-seen:${user.code}`;
    let storedCursor: string | null = null;
    let storedStockCursor: string | null = null;
    try {
      storedCursor = localStorage.getItem(storageKey);
      storedStockCursor = localStorage.getItem(`vivis-stock-events-seen:${user.code}`);
      if (storedCursor === null && user.role === "admin") {
        storedCursor = localStorage.getItem(`vivis-admin-order-events-seen:${user.code}`);
      }
    } catch { /* unavailable storage */ }
    const localOrderCursor = storedCursor === null ? 0 : Number(storedCursor);
    const localStockCursor = storedStockCursor === null ? 0 : Number(storedStockCursor);
    const safeOrderCursor = Number.isSafeInteger(localOrderCursor) && localOrderCursor >= 0 ? localOrderCursor : 0;
    const safeStockCursor = Number.isSafeInteger(localStockCursor) && localStockCursor >= 0 ? localStockCursor : 0;
    let active = true;
    let fetching = false;
    let initialized = false;
    const refreshEvents = async () => {
      if (!active || fetching) return;
      fetching = true;
      try {
        if (!initialized) {
          const [savedState, history] = await Promise.all([
            loadNotificationReadState({ data: { code: user.code } }).catch(() => null),
            loadOrderNotifications({ data: { code: user.code, afterId: 0, history: true } }),
          ]);
          if (!active) return;
          const lastHistoryId = history.at(-1)?.id ?? 0;
          const orderCursor = savedState
            ? Math.max(savedState.orderEventId, safeOrderCursor)
            : storedCursor === null ? lastHistoryId : safeOrderCursor;
          const stockCursor = savedState
            ? Math.max(savedState.stockEventId, safeStockCursor)
            : safeStockCursor;
          if (!savedState || orderCursor > savedState.orderEventId || stockCursor > savedState.stockEventId) {
            void saveNotificationReadState({ data: { code: user.code, orderEventId: orderCursor, stockEventId: stockCursor, signupEventId: latestSignupEventId.current } }).catch(() => {});
          }
          const unread = orderCursor < lastHistoryId
            ? await loadOrderNotifications({ data: { code: user.code, afterId: orderCursor } })
            : [];
          if (!active) return;
          const merged = new Map([...history, ...unread].map((event) => [event.id, event]));
          setOrderNotificationEvents([...merged.values()].sort((left, right) => left.id - right.id).slice(-200));
          lastSeenOrderEventId.current = orderCursor;
          latestOrderEventId.current = Math.max(lastHistoryId, unread.at(-1)?.id ?? 0);
          setOrderNotificationUnreadCount(unread.length);
          initialized = true;
          try {
            localStorage.setItem(storageKey, String(orderCursor));
            localStorage.setItem(`vivis-stock-events-seen:${user.code}`, String(stockCursor));
          } catch { /* server state remains authoritative */ }
          return;
        }
        const events = await loadOrderNotifications({ data: { code: user.code, afterId: latestOrderEventId.current } });
        if (!active) return;
        if (events.length > 0) {
          latestOrderEventId.current = events[events.length - 1]!.id;
          setOrderNotificationEvents((current) => [...current, ...events].slice(-200));
          const unread = events.filter((event: any) => event.id > lastSeenOrderEventId.current);
          setOrderNotificationUnreadCount((count) => count + unread.length);
          for (const event of events) {
            const title = `Commande ${event.order_ref} · ${orderEventSummary(event)}`;
            const description = `${event.client_name} · ${orderKindLabel(event.kind)}`;
            toast.info(title, { description });
          }
        }
      } catch { /* retry on the next short polling interval */ }
      finally {
        fetching = false;
      }
    };
    void refreshEvents();
    const timer = setInterval(() => void refreshEvents(), 2000);
    return () => { active = false; clearInterval(timer); };
  }, [loadOrderNotifications, loadNotificationReadState, saveNotificationReadState, user.code, user.role]);
  useEffect(() => {
    if (user.role !== "fournisseur") return;
    const storageKey = `vivis-stock-events-seen:${user.code}`;
    let storedCursor: string | null = null;
    try { storedCursor = localStorage.getItem(storageKey); } catch { /* unavailable storage */ }
    const localStockCursor = storedCursor === null ? 0 : Number(storedCursor);
    const safeStockCursor = Number.isSafeInteger(localStockCursor) && localStockCursor >= 0 ? localStockCursor : 0;
    let active = true;
    let fetching = false;
    let initialized = false;
    const refreshStockEvents = async () => {
      if (!active || fetching) return;
      fetching = true;
      try {
        if (!initialized) {
          const [savedState, history] = await Promise.all([
            loadNotificationReadState({ data: { code: user.code } }).catch(() => null),
            loadSupplierStockNotifications({ data: { code: user.code, afterId: 0, history: true } }),
          ]);
          if (!active) return;
          const lastHistoryId = history.at(-1)?.id ?? 0;
          const stockCursor = savedState
            ? Math.max(savedState.stockEventId, safeStockCursor)
            : storedCursor === null ? lastHistoryId : safeStockCursor;
          const orderCursor = savedState?.orderEventId ?? 0;
          if (!savedState || stockCursor > savedState.stockEventId) {
            void saveNotificationReadState({ data: { code: user.code, orderEventId: orderCursor, stockEventId: stockCursor, signupEventId: latestSignupEventId.current } }).catch(() => {});
          }
          const unread = stockCursor < lastHistoryId
            ? await loadSupplierStockNotifications({ data: { code: user.code, afterId: stockCursor } })
            : [];
          if (!active) return;
          const merged = new Map([...history, ...unread].map((event) => [event.id, event]));
          setStockNotificationEvents([...merged.values()].sort((left, right) => left.id - right.id).slice(-100));
          lastSeenStockEventId.current = stockCursor;
          latestStockEventId.current = Math.max(lastHistoryId, unread.at(-1)?.id ?? 0);
          setStockNotificationUnreadCount(unread.length);
          initialized = true;
          try { localStorage.setItem(storageKey, String(stockCursor)); } catch { /* server state remains authoritative */ }
          return;
        }
        const events = await loadSupplierStockNotifications({ data: { code: user.code, afterId: latestStockEventId.current } });
        if (!active) return;
        if (events.length > 0) {
          latestStockEventId.current = events[events.length - 1]!.id;
          setStockNotificationEvents((current) => [...current, ...events].slice(-100));
          const unread = events.filter((event: any) => event.id > lastSeenStockEventId.current);
          setStockNotificationUnreadCount((count) => count + unread.length);
          for (const event of events) {
            const title = event.event_type === "low_stock" ? "Stock fournisseur bas" : "Stock fournisseur réapprovisionné";
            const quantity = event.previous_quantity == null
              ? `${event.quantity} unités disponibles`
              : `${event.previous_quantity} → ${event.quantity} unités`;
            const productName = notificationProducts.current.find((product) => product.id === event.product_id)?.name ?? event.product_id;
            toast.info(title, { description: `${productName} · ${quantity}` });
          }
        }
      } catch { /* retry on the next short polling interval */ }
      finally {
        fetching = false;
      }
    };
    void refreshStockEvents();
    const timer = setInterval(() => void refreshStockEvents(), 3000);
    return () => { active = false; clearInterval(timer); };
  }, [loadSupplierStockNotifications, loadNotificationReadState, saveNotificationReadState, user.code, user.role]);
  useEffect(() => {
    if (user.role !== "admin") {
      setSignupNotificationEvents([]);
      setSignupNotificationUnreadCount(0);
      latestSignupEventId.current = 0;
      lastSeenSignupEventId.current = 0;
      return;
    }
    let active = true;
    let fetching = false;
    let initialized = false;
    const knownEventIds = new Set<number>();
    const refreshSignupEvents = async () => {
      if (!active || fetching) return;
      fetching = true;
      try {
        if (!initialized) {
          const [savedState, history] = await Promise.all([
            loadNotificationReadState({ data: { code: user.code } }).catch(() => null),
            loadAdminSignupNotifications({ data: { code: user.code, afterId: 0, history: true } }),
          ]);
          if (!active) return;
          const signupCursor = savedState?.signupEventId ?? 0;
          history.forEach((event) => knownEventIds.add(event.id));
          setSignupNotificationEvents(history);
          latestSignupEventId.current = history.at(-1)?.id ?? 0;
          lastSeenSignupEventId.current = signupCursor;
          setSignupNotificationUnreadCount(history.filter((event) => event.id > signupCursor).length);
          initialized = true;
          return;
        }

        // Re-read a small overlap so a signup committed just after a prior poll is still picked up.
        const events = await loadAdminSignupNotifications({
          data: { code: user.code, afterId: Math.max(0, latestSignupEventId.current - 100) },
        });
        if (!active) return;
        const freshEvents = events.filter((event) => {
          if (knownEventIds.has(event.id)) return false;
          knownEventIds.add(event.id);
          return true;
        });
        if (freshEvents.length === 0) return;
        latestSignupEventId.current = Math.max(latestSignupEventId.current, ...freshEvents.map((event) => event.id));
        setSignupNotificationEvents((current) => {
          const merged = new Map([...current, ...freshEvents].map((event) => [event.id, event]));
          return [...merged.values()].sort((left, right) => left.id - right.id);
        });
        const unread = freshEvents.filter((event) => event.id > lastSeenSignupEventId.current);
        setSignupNotificationUnreadCount((count) => count + unread.length);
        for (const event of unread) {
          const contact = [event.email, event.phone].filter(Boolean).join(" · ");
          toast.info("Nouvelle inscription", {
            description: [event.display_name, contact].filter(Boolean).join(" · "),
          });
        }
      } catch { /* retry on the next short polling interval */ }
      finally { fetching = false; }
    };
    void refreshSignupEvents();
    const timer = window.setInterval(() => void refreshSignupEvents(), 3000);
    return () => { active = false; window.clearInterval(timer); };
  }, [loadAdminSignupNotifications, loadNotificationReadState, user.code, user.role]);
  const session = { code: user.code, refresh: async () => { await Promise.all([refresh(), refreshWallets()]); } };
  const onAccountDeleted = () => {
    const loginType = user.loginType ?? "code_vivis";
    const identifier = user.loginIdentifier ?? user.code;
    const savedId = `${loginType}:${normalizeSavedIdentifier(loginType, identifier)}`;
    forgetSavedAccount(savedId);
    localStorage.removeItem("vivis_code");
    void supabase.auth.signOut();
    window.location.assign("/");
  };
  const switchView = async (view: SwitchableRole) => {
    setRoleSwitchBusy(true);
    try {
      await changeRoleView({ data: { view } });
      sessionStorage.setItem("vivis-active-view", view);
      sessionStorage.setItem("vivis-role-switch-toast", view === "ceo" ? "Retour sur l’Espace CEO" : view === "driver" ? "Basculé en Mode Livreur" : view === "admin" ? "Passé en Espace Admin" : "Passé en Espace Restaurant");
      window.location.assign(view === "ceo" ? "/ceo-workspace" : "/");
    } catch (reason) {
      setRoleSwitchBusy(false);
      toast.error(reason instanceof Error ? reason.message : "Changement d’espace impossible.");
    }
  };
  const ownDriverWallet = user.role === "livreur"
    ? walletSummary?.drivers.find((wallet) => wallet.code === user.code)
    : undefined;
  const todayDriverTransactions = (ownDriverWallet?.transactions ?? []).filter((transaction) =>
    transaction.action === "order" && transaction.date && abidjanDateKey(transaction.date) === abidjanDateKey(new Date()),
  );
  const todayDriverEarnings = todayDriverTransactions.reduce((total, transaction) => total + transaction.driver, 0);
  const alerted = useRef(new Set<string>());
  useEffect(() => {
    if (!["admin", "restaurant", "restaurateur", "restaurateur_equipe"].includes(user.role)) return;
    const check = () => {
      for (const o of store.orders) {
        if (o.status !== "en_attente" || !o.createdAt || alerted.current.has(o.id)) continue;
        if (Date.now() - new Date(o.createdAt).getTime() < 3 * 60 * 1000) continue;
        alerted.current.add(o.id);
        const msg = `La commande ${o.id}${user.role === "admin" ? ` de ${o.client}` : ""} n'a été acceptée par aucun livreur depuis 3 minutes.`;
        toast.warning("Commande sans livreur", { description: msg, duration: 15000, closeButton: true });
      }
    };
    check(); const t = setInterval(check, 15000); return () => clearInterval(t);
  }, [store.orders, user.role]);
  const watchesLate = ["admin", "restaurant", "restaurateur", "restaurateur_equipe"].includes(user.role);
  const receivesPush = true;
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 15000); return () => clearInterval(t); }, []);
  const lateOrders = watchesLate ? store.orders.filter((o) =>
    o.status === "en_attente"
    && o.createdAt
    && Date.now() - new Date(o.createdAt).getTime() >= 3 * 60 * 1000
    && (user.role !== "admin" || (o.rawStatus === "nouvelle" && !o.driverCode && !!o.dbId)),
  ) : [];
  const distributorUnreadStockCount = user.role === "distributeur" ? Math.max(0, store.alerts.length - storeAlertsSeenCount) : 0;
  const notificationCount = orderNotificationUnreadCount
    + (user.role === "admin" ? signupNotificationUnreadCount : 0)
    + (user.role === "fournisseur" ? stockNotificationUnreadCount : 0)
    + distributorUnreadStockCount;
  const notificationRows = [
    ...orderNotificationEvents.map((event) => ({
      key: `order-${event.id}`,
      title: event.event_type === "created" ? `Nouvelle commande ${event.order_ref}` : `${event.order_ref} · ${orderEventSummary(event)}`,
      detail: `${orderKindLabel(event.kind)} · ${event.client_name}`,
      createdAt: event.created_at,
      unread: event.id > lastSeenOrderEventId.current,
      targetTab: notificationTabForRole(user.role),
    })),
    ...(user.role === "admin" ? signupNotificationEvents.map((event) => ({
      key: `signup-${event.id}`,
      title: "Nouvelle inscription",
      detail: [event.display_name, event.email, event.phone].filter(Boolean).join(" · "),
      createdAt: event.created_at,
      unread: event.id > lastSeenSignupEventId.current,
      targetTab: "codes",
    })) : []),
    ...stockNotificationEvents.map((event) => {
      const productName = notificationProducts.current.find((product) => product.id === event.product_id)?.name ?? event.product_id;
      const quantity = event.previous_quantity == null ? `${event.quantity} unités` : `${event.previous_quantity} → ${event.quantity} unités`;
      return {
        key: `stock-${event.id}`,
        title: event.event_type === "low_stock" ? "Stock fournisseur bas" : "Stock réapprovisionné",
        detail: `${productName} · ${quantity}`,
        createdAt: event.created_at,
        unread: event.id > lastSeenStockEventId.current,
        targetTab: "stocks",
      };
    }),
    ...(user.role === "distributeur" ? store.alerts.map((detail, index) => ({
      key: `local-stock-${index}-${detail}`,
      title: "Alerte de stock",
      detail,
      createdAt: "",
      unread: index < distributorUnreadStockCount,
      targetTab: "stocks",
    })) : []),
  ].sort((left, right) => (Date.parse(right.createdAt) || 0) - (Date.parse(left.createdAt) || 0))
    .slice(0, user.role === "admin" ? 200 + signupNotificationEvents.length : 40);
  const [pushOn, setPushOn] = useState(false);
  const foregroundPushUnsubscribe = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!receivesPush || typeof Notification === "undefined" || Notification.permission !== "granted" || window.top !== window.self) return;
    let active = true;
    let unsubscribe: (() => void) | null = null;
    enablePush().then(async (r) => {
      if (!active || r.status !== "registered") return;
      await registerPushToken({ data: { code: user.code, token: r.token } });
      const stop = await listenForForegroundPush(showForegroundPush);
      if (!active) {
        stop();
        return;
      }
      unsubscribe = stop;
      foregroundPushUnsubscribe.current = stop;
      setPushOn(true);
    }).catch(() => {});
    return () => {
      active = false;
      unsubscribe?.();
      if (foregroundPushUnsubscribe.current === unsubscribe) foregroundPushUnsubscribe.current = null;
    };
  }, [user.code, receivesPush]);
  const turnOnPush = async () => {
    try {
      const r = await enablePush();
      if (r.status === "registered") {
        await registerPushToken({ data: { code: user.code, token: r.token } });
        foregroundPushUnsubscribe.current?.();
        foregroundPushUnsubscribe.current = await listenForForegroundPush(showForegroundPush);
        localStorage.setItem("vivis-push", user.code);
        setPushOn(true);
        toast.success("Notifications activées");
      }
      else if (r.status === "open-in-new-tab") toast.error("Ouvrez l'application dans son propre onglet pour activer les notifications.");
      else if (r.status === "denied") toast.error("Notifications bloquées : autorisez-les dans les réglages du navigateur.");
      else if (r.status === "unsupported") toast.error("Ce navigateur ne prend pas en charge les notifications. Sur iPhone, ajoutez d'abord l'application à l'écran d'accueil.");
      else toast.error("Mettez à jour la connexion Firebase en sélectionnant Include web push.");
    } catch { toast.error("Impossible d'activer les notifications"); }
  };
  if (user.role === "livreur") return <><DriverAlarm store={store} session={session} />{renderShell()}</>;
  return renderShell();
  function renderShell() {
  const trackedDriverCode = user.role === "livreur"
    ? user.code
    : user.activeView !== "driver" && user.allowedRoles?.includes("driver")
      ? user.linkedDriverCode ?? null
      : null;
  return (
    <div className={`app-shell relative isolate mx-auto min-h-screen w-full ${user.role === "client" ? "max-w-2xl sm:max-w-3xl lg:max-w-5xl" : "max-w-md sm:max-w-3xl lg:max-w-5xl"} bg-background pb-[calc(6rem+env(safe-area-inset-bottom))]`}>
      <LegalConsentGate code={user.code} role={user.role} />
      {trackedDriverCode && <DriverGpsTracker code={trackedDriverCode} orders={store.orders} />}
      <img src={vivisLogo} alt="" aria-hidden width={1024} height={1024} className="pointer-events-none fixed left-1/2 top-[55%] z-0 w-[min(78vw,40rem)] -translate-x-1/2 -translate-y-1/2 select-none opacity-[0.03]" />
      <header className={`bg-hero app-shell-header px-4 sm:px-6 lg:px-8 ${compactHeaderIdentity ? "pb-4 pt-4 rounded-b-[1.5rem]" : "pb-6 pt-6 rounded-b-[2rem]"} ${user.role === "livreur" ? "text-white" : ""}`}>
        <div className="flex min-w-0 items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            {showRestaurantIdentity && (
              restaurantProfile?.logo_url ? (
                <img
                  src={restaurantProfile.logo_url}
                  alt=""
                  className={`${compactHeaderIdentity ? "size-10" : "size-12"} shrink-0 rounded-2xl border border-hero-foreground/20 object-cover shadow-sm`}
                />
              ) : (
                <span className={`flex ${compactHeaderIdentity ? "size-10" : "size-12"} shrink-0 items-center justify-center rounded-2xl border border-hero-foreground/20 bg-primary/15 text-hero-foreground`}>
                  <UtensilsCrossed size={23} aria-hidden="true" />
                </span>
              )
            )}
            {["client", "particulier"].includes(user.role) && (
              <button
                type="button"
                aria-label="Ouvrir mon profil"
                onClick={() => {
                  if (user.role === "client") setClientProfileSection("account");
                  setTab("profil");
                }}
                className={`flex ${compactHeaderIdentity ? "size-10" : "size-12"} shrink-0 items-center justify-center overflow-hidden rounded-full border border-hero-foreground/30 bg-hero-foreground/15 text-hero-foreground shadow-sm`}
              >
                {customerProfilePhotoUrl ? (
                  <img
                    src={customerProfilePhotoUrl}
                    alt=""
                    onError={() => setCustomerProfilePhotoUrl(null)}
                    className="size-full object-cover"
                  />
                ) : (
                  <UserRound className="size-6" aria-hidden="true" />
                )}
              </button>
            )}
            <div className="min-w-0">
              {!compactHeaderIdentity && <p className="text-xs uppercase tracking-widest opacity-80">{user.role}</p>}
              <h2
                style={user.role === "livreur" || user.role === "client" ? { backgroundImage: "none", color: "#fff", WebkitTextFillColor: "#fff" } : undefined}
                className={`truncate font-bold ${user.role === "livreur" ? "text-base leading-tight sm:text-lg" : compactHeaderIdentity ? `text-lg leading-tight ${user.role === "client" ? "text-white" : "text-neutral-950"}` : "text-xl"}`}
              >{user.name}</h2>
              {user.role === "admin" && (
                <button
                  type="button"
                  aria-haspopup="dialog"
                  aria-expanded={onlineUsersOpen}
                  aria-label={onlineUserCount === null ? "Afficher les utilisateurs en ligne" : `Afficher les ${onlineUserCount} utilisateurs en ligne`}
                  onClick={() => setOnlineUsersOpen(true)}
                  className="mt-1 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-hero-foreground/10 px-2 py-0.5 text-[11px] font-medium text-hero-foreground transition-colors hover:bg-hero-foreground/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hero-foreground"
                >
                  <span className="relative inline-flex size-2 shrink-0" aria-hidden="true">
                    <span className="absolute inline-flex size-full rounded-full bg-success opacity-60 motion-safe:animate-ping" />
                    <span className="relative inline-flex size-2 rounded-full bg-success" />
                  </span>
                  {onlineUserCount === null
                    ? "Utilisateurs en ligne : …"
                    : `${onlineUserCount} utilisateur${onlineUserCount === 1 ? "" : "s"} en ligne`}
                </button>
              )}
              {user.role === "client" && (
                <button
                  type="button"
                  onClick={() => void copyTextToClipboard(user.code).then(() => {
                    setCustomerCodeCopied(true);
                    toast.success("Code VIVIS copié");
                  }).catch(() => toast.error("Copie impossible sur cet appareil"))}
                  className="mt-1 inline-flex max-w-full items-center gap-1.5 rounded-full border border-white/30 bg-white/15 px-2.5 py-1 text-[10px] font-semibold text-white transition-colors hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  aria-label={`Copier le code VIVIS ${user.code}`}
                >
                  <span className="truncate font-mono">Code VIVIS · {user.code}</span>
                  {customerCodeCopied ? <Check className="size-3 shrink-0" aria-hidden="true" /> : <Copy className="size-3 shrink-0" aria-hidden="true" />}
                </button>
              )}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            {!compactHeaderIdentity && <ThemeToggle onHero />}
            {switcherActiveView && user.allowedRoles && <RoleSwitcher
              activeView={switcherActiveView}
              allowedRoles={user.allowedRoles.filter((role) => role !== "admin" || user.adminMfaVerified)}
              onChange={(view) => void switchView(view)}
              disabled={roleSwitchBusy}
              restaurantBadgeCount={restaurantPendingCount}
            />}
            {user.role === "client" && tab === "commander" && (
              <button
                type="button"
                disabled={headerCartItemCount === 0}
                onClick={() => setHeaderCartOpenRequest((request) => request + 1)}
                aria-label={`Ouvrir le panier · ${headerCartItemCount} article${headerCartItemCount === 1 ? "" : "s"}`}
                title="Ouvrir le panier"
                className="relative grid min-h-11 min-w-11 place-items-center rounded-full p-2 text-hero-foreground transition-colors hover:bg-hero-foreground/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hero-foreground disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ShoppingCart aria-hidden="true" className="size-6" />
                <span className="absolute -right-0.5 -top-0.5 min-w-5 rounded-full bg-primary px-1 text-center text-xs font-bold text-primary-foreground">
                  {headerCartItemCount > 99 ? "99+" : headerCartItemCount}
                </span>
              </button>
            )}
            <div ref={notificationsRootRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  const opening = !notificationsOpen;
                  setNotificationsOpen(opening);
                  if (opening) {
                    const orderSeenId = latestOrderEventId.current;
                    const stockSeenId = latestStockEventId.current;
                    const signupSeenId = latestSignupEventId.current;
                    lastSeenOrderEventId.current = orderSeenId;
                    lastSeenStockEventId.current = stockSeenId;
                    lastSeenSignupEventId.current = signupSeenId;
                    setOrderNotificationUnreadCount(0);
                    if (user.role === "fournisseur") setStockNotificationUnreadCount(0);
                    if (user.role === "admin") setSignupNotificationUnreadCount(0);
                    if (user.role === "distributeur") setStoreAlertsSeenCount(store.alerts.length);
                    void saveNotificationReadState({
                      data: {
                        code: user.code,
                        orderEventId: orderSeenId,
                        stockEventId: stockSeenId,
                        signupEventId: signupSeenId,
                      },
                    }).catch(() => {});
                    try {
                      localStorage.setItem(`vivis-order-events-seen:${user.code}`, String(orderSeenId));
                      if (user.role === "fournisseur") localStorage.setItem(`vivis-stock-events-seen:${user.code}`, String(stockSeenId));
                    } catch { /* unavailable storage */ }
                  }
                }}
                aria-label={`Notifications${notificationCount ? `, ${notificationCount} non lues` : ""}`}
                aria-expanded={notificationsOpen}
                aria-controls="user-notifications"
                className="relative grid min-h-11 min-w-11 place-items-center rounded-full p-2 text-hero-foreground hover:bg-hero-foreground/10"
              >
                <Bell className="size-6" />
                {notificationCount > 0 && (
                  <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-destructive px-1 text-center text-xs font-bold text-destructive-foreground">
                    {notificationCount > 99 ? "99+" : notificationCount}
                  </span>
                )}
              </button>
              {notificationsOpen && (
                <section id="user-notifications" aria-label="Notifications" className="absolute right-0 top-full z-50 mt-3 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border bg-card p-3 text-card-foreground shadow-xl">
                  <div className="mb-2 flex items-center justify-between gap-3">
                  <p className="font-bold">{user.role === "admin" ? "Notifications administrateur" : `Notifications · ${user.role}`}</p>
                    <button type="button" onClick={() => setNotificationsOpen(false)} className="text-xs font-semibold text-muted-foreground">Fermer</button>
                  </div>
                  <div role="log" aria-live="polite" className="max-h-80 space-y-2 overflow-y-auto">
                    {notificationRows.length === 0 && <p className="py-3 text-sm text-muted-foreground">Aucune notification pour le moment.</p>}
                    {notificationRows.map((notification) => (
                      <button
                        key={notification.key}
                        type="button"
                        onClick={() => { setTab(notification.targetTab); setNotificationsOpen(false); }}
                        className={`w-full rounded-xl p-2 text-left hover:bg-muted ${notification.unread ? "bg-primary/5" : "bg-muted/50"}`}
                      >
                        <span className="block text-sm font-semibold">{notification.title}</span>
                        <span className="mt-1 block text-xs text-muted-foreground">{notification.detail}</span>
                        {notification.createdAt && <span className="mt-1 block text-[10px] text-muted-foreground">{new Intl.DateTimeFormat("fr-FR", { timeZone: "Africa/Abidjan", dateStyle: "short", timeStyle: "short" }).format(new Date(notification.createdAt))}</span>}
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </div>
            {!compactHeaderIdentity && <button type="button" onClick={onLogout} aria-label="Déconnexion" title="Déconnexion" className="grid min-h-11 min-w-11 place-items-center rounded-full hover:bg-hero-foreground/10"><LogOut className="size-5" /></button>}
          </div>
        </div>
        {user.role === "livreur" && (
          <div className="mt-3 flex min-w-0 items-center justify-between gap-3">
            <p className="min-w-0 truncate text-2xl font-extrabold text-white sm:text-3xl">
              {walletSummary ? fcfa(walletSummary.driver) : "…"}
              <span className="ml-2 text-sm font-semibold text-white">Portefeuille</span>
            </p>
            <button
              type="button"
              onClick={() => setTab("wallet")}
              className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border border-white/45 bg-white/10 px-3 text-sm font-semibold text-white transition hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <Wallet className="size-4" aria-hidden="true" />Détails
            </button>
          </div>
        )}
        {user.role === "livreur" && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-hero-foreground/20 bg-hero-foreground/10 p-3">
            <div>
              <p className="text-sm font-semibold text-white">Disponibilité</p>
              <p className="text-xs text-white/85">
                {driverAvailable === null ? "Chargement…" : driverAvailable ? "Vous recevez les nouvelles courses" : "Vous ne recevez pas de nouvelles courses"}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={driverAvailable === true}
              aria-label={driverAvailable ? "Passer indisponible" : "Passer disponible"}
              disabled={driverAvailable === null || availabilityBusy || Boolean(driverDiscipline?.suspendedUntil)}
              onClick={() => void toggleDriverAvailability()}
              className="inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-white/40 bg-white/10 px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span aria-hidden="true" className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${driverAvailable ? "bg-success" : "bg-muted-foreground/50"}`}>
                <span className={`absolute left-1 top-1 size-4 rounded-full bg-white transition-transform ${driverAvailable ? "translate-x-5" : "translate-x-0"}`} />
              </span>
              {availabilityBusy ? "Enregistrement…" : driverAvailable ? "En ligne" : driverAvailable === false ? "Hors ligne" : "Chargement…"}
            </button>
            {availabilityError && <p role="alert" className="w-full text-xs text-white">{availabilityError}</p>}
            {driverDiscipline && <div className="w-full"><DriverPickupDiscipline sessionCode={user.code} driverCode={user.code} dailyLatePickups={driverDiscipline.dailyLatePickups} suspendedUntil={driverDiscipline.suspendedUntil} /></div>}
            {driverAvailable === null && availabilityError && (
              <button
                type="button"
                onClick={() => {
                  setAvailabilityError("");
                  void loadDriverAvailability({ data: { code: user.code } })
                    .then((result) => { setDriverAvailable(result.available); setDriverDiscipline({ dailyLatePickups: result.dailyLatePickups, suspendedUntil: result.suspendedUntil }); })
                    .catch(() => setAvailabilityError("Impossible de charger votre disponibilité."));
                }}
                className="text-xs font-semibold underline"
              >
                Réessayer
              </button>
            )}
          </div>
        )}
      </header>
      {receivesPush && !pushOn && (
        <Button onClick={turnOnPush} variant="outline" className="mx-4 mt-4 h-auto w-[calc(100%-2rem)] whitespace-normal py-3"><Bell className="size-4 shrink-0" />Activer les notifications</Button>
      )}
      {lateOrders.map((o) => (
        <div key={o.id} role="alert" className="mx-4 mt-4 flex items-center justify-between gap-2 rounded-2xl border border-destructive/40 bg-destructive/10 p-3 text-sm font-semibold text-destructive">
          <span>⚠ Commande {o.id}{user.role === "admin" ? ` de ${o.client}` : ""} sans livreur depuis plus de 3 minutes.</span>
          {user.role === "admin" && <Button size="sm" variant="outline" onClick={() => {
            if (!o.dbId) {
              toast.error("Impossible d’ouvrir l’attribution de cette commande.");
              return;
            }
            setRequestedAssignmentOrderId(o.dbId);
            setTab("commandes");
          }}>Attribuer</Button>}
        </div>
      ))}
      {user.role === "distributeur" && store.alerts.length > 0 && (
        <div className="mx-4 mt-4 rounded-2xl bg-accent p-3 text-sm font-semibold text-accent-foreground">⚠ Seuil critique — {store.alerts[0]}</div>
      )}
      {user.role === "client" && <RestaurantReviewReminder orders={store.orders} session={session} />}
      {user.role === "client" && <ClientDeliveryClosureFlow orders={store.orders} session={session} />}
      <main className="min-w-0 space-y-5 px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
        <div hidden={!welcomeVisible || (user.role === "client" && tab === "commander")} className="rounded-2xl border bg-card p-4 shadow-sm">
          <p className="font-bold">Bienvenue <span className="heading-gradient">{user.name}</span> 👋</p>
          <p className="mt-1 text-sm text-muted-foreground">{WELCOME[user.role]}</p>
        </div>
        <AccordionGroup key={`${tab}-${activeInnerSection}`}>
        {tab === "codes" && <AdminCodes admin={user.code} />}
        {tab === "commandes" && user.role === "admin" && (
          <AdminOrders
            session={session}
            requestedAssignmentOrderId={requestedAssignmentOrderId}
            onAssignmentRequestHandled={() => setRequestedAssignmentOrderId(null)}
          />
        )}
        {tab === "drivers" && user.role === "admin" && <AdminDrivers admin={user.code} />}
        {tab === "profile" && user.role === "livreur" && <div className="space-y-4"><DriverProfilePage code={user.code} /><LegalAccountControls code={user.code} onDeleted={onAccountDeleted} /></div>}
        {tab === "profil" && user.role === "particulier" && (
          <div className="space-y-4">
            <ClientProfilePage code={user.code} onNameUpdated={onUserNameChange} onPhotoUpdated={setCustomerProfilePhotoUrl} />
            <LegalAccountControls code={user.code} onDeleted={onAccountDeleted} />
          </div>
        )}
        {tab === "profil" && user.role === "client" && (
          <section className="space-y-4">
            <nav aria-label="Rubriques du profil" className="grid grid-cols-6 gap-2">
              {CLIENT_PROFILE_SECTIONS.map((section) => (
                <button
                  key={section.id}
                  type="button"
                  aria-pressed={section.id === "support" ? supportDialogOpen : clientProfileSection === section.id}
                  onClick={() => {
                    if (section.id === "support") {
                      setSupportOrderId(null);
                      setSupportDialogOpen(true);
                    } else setClientProfileSection(section.id);
                  }}
                  className={`col-span-3 flex min-h-14 min-w-0 items-center gap-2 rounded-2xl border px-3 py-2.5 text-left text-sm font-semibold transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:col-span-2 sm:min-h-16 sm:px-3 ${clientProfileSection === section.id ? "border-primary/30 bg-primary/10 text-primary" : "bg-card text-muted-foreground hover:text-foreground"}`}
                >
                  <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: CLIENT_PROFILE_DOT_COLORS[section.id], boxShadow: `0 0 0 3px ${CLIENT_PROFILE_DOT_COLORS[section.id]}2e` }} />
                  <section.icon className="size-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{section.label}</span>
                </button>
              ))}
            </nav>
            {clientProfileSection === "account" && (
              <ClientProfilePage
                code={user.code}
                onNameUpdated={onUserNameChange}
                onPhotoUpdated={setCustomerProfilePhotoUrl}
              />
            )}
            {clientProfileSection === "settings" && (
              <div className="space-y-3">
                <section className="flex items-center justify-between gap-4 rounded-3xl border bg-card p-5 shadow-sm">
                  <div>
                    <h3 className="font-semibold">Apparence</h3>
                    <p className="mt-1 text-sm text-muted-foreground">Changer le thème de l’application.</p>
                  </div>
                  <ThemeToggle />
                </section>
                <section className="space-y-4 rounded-3xl border bg-card p-5 shadow-sm">
                  <div className="flex items-start gap-3">
                    <Bell className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
                    <div>
                      <h3 className="font-semibold">Notifications</h3>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {pushOn ? "Les notifications sont activées sur cet appareil." : "Recevez une alerte quand votre commande évolue."}
                      </p>
                    </div>
                  </div>
                  {!pushOn && <Button onClick={turnOnPush} variant="outline"><Bell className="size-4" />Activer les notifications</Button>}
                </section>
              </div>
            )}
            {clientProfileSection === "address" && (
              <ClientAddresses code={user.code} />
            )}
            {clientProfileSection === "history" && <OrderHistory store={store} user={user} session={session} onReorder={startRestaurantReorder} />}
            {clientProfileSection === "stats" && <ClientSpendingStats code={user.code} />}
            <div className="space-y-3 border-t pt-4">
              <button
                type="button"
                onClick={() => { setSupportOrderId(null); setSupportDialogOpen(true); }}
                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#25D366]/30 bg-[#25D366]/10 px-4 py-2.5 text-sm font-semibold text-[#128C7E] hover:bg-[#25D366]/15"
              >
                <LifeBuoy aria-hidden="true" className="size-4" />Ouvrir le support client
              </button>
              <Button variant="outline" onClick={onLogout} className="w-full text-destructive hover:text-destructive">
                <LogOut className="size-4" />Se déconnecter
              </Button>
              <LegalAccountControls code={user.code} onDeleted={onAccountDeleted} />
            </div>
          </section>
        )}
        {tab === "finances" && user.role === "admin" && (
          <section className="space-y-4">
            <nav aria-label="Rubriques des finances" className="grid grid-cols-2 gap-2 rounded-2xl border bg-card p-1.5">
              {([
                { id: "paiements", label: "Paiements" },
                { id: "portefeuilles", label: "Portefeuilles" },
              ] as const).map((section) => (
                <button
                  key={section.id}
                  type="button"
                  aria-pressed={adminFinanceSection === section.id}
                  onClick={() => setAdminFinanceSection(section.id)}
                  className={`rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors ${adminFinanceSection === section.id ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground"}`}
                >
                  {section.label}
                </button>
              ))}
            </nav>
            {adminFinanceSection === "paiements" && <DriverPayments code={user.code} summary={walletSummary} refreshSummary={refreshWallets} />}
            {adminFinanceSection === "portefeuilles" && <Wallets summary={walletSummary} admin adminCode={user.code} loading={walletLoading} error={walletError} refresh={refreshWallets} />}
          </section>
        )}
        {tab === "plus" && user.role === "admin" && (
          <section className="space-y-4">
            <nav aria-label="Rubriques supplémentaires de l’administration" className="management-menu-grid management-menu-grid--many">
              {ADMIN_PLUS_SECTIONS.map((section) => (
                <button
                  key={section.id}
                  type="button"
                  data-tone={section.tone}
                  aria-haspopup="dialog"
                  onClick={() => setAdminPlusSection(section.id)}
                  className={`management-menu-tile management-menu-section-tile ${adminPlusSection === section.id ? "active" : ""}`}
                >
                  <section.icon className="management-menu-section-icon" aria-hidden="true" />
                  <span className="management-menu-label">{section.label}</span>
                </button>
              ))}
            </nav>
            <Dialog open={adminPlusSection !== null} onOpenChange={(open) => { if (!open) setAdminPlusSection(null); }}>
              <DialogContent className="max-h-[92dvh] w-[calc(100vw-1rem)] max-w-5xl overflow-y-auto rounded-3xl p-4 sm:p-6">
                <DialogHeader>
                  <DialogTitle>{ADMIN_PLUS_SECTIONS.find((section) => section.id === adminPlusSection)?.label ?? "Réglages"}</DialogTitle>
                </DialogHeader>
                {adminPlusSection === "regles" && <div className="space-y-4">
                  <Rules store={store} code={user.code} shareError={deliveryShareError} canManageShare refreshAfterCounterReset={async () => {
                    store.setLedger({ distributor: 0, vivis: 0, driver: 0, ca: 0 });
                    await Promise.all([refresh(), refreshWallets()]);
                  }} />
                  <WhatsAppSupportAdmin code={user.code} onSaved={setWhatsAppSupport} />
                  <FneIssuerSettings code={user.code} scope="vivis" />
                  <ThermalPrinterSettings code={user.code} scope="vivis" />
                </div>}
                {adminPlusSection === "tarifs" && <DeliveryPricingAdmin code={user.code} />}
                {adminPlusSection === "codes" && <AdminCodes admin={user.code} />}
                {adminPlusSection === "carnet" && <AddressBook code={user.code} title="Carnet des clients fréquents" />}
                {adminPlusSection === "stats" && <Stats store={store} walletSummary={walletSummary} />}
                {adminPlusSection === "historique" && <OrderHistory store={store} user={user} session={session} onWalletsChanged={refreshWallets} />}
                {adminPlusSection === "hero" && <PublicHeroAdmin code={user.code} />}
              </DialogContent>
            </Dialog>
          </section>
        )}
        {tab === "restaurants" && <AdminRestaurants admin={user.code} />}
        {tab === "restaurant-clients" && (user.role === "restaurateur" || user.role === "restaurateur_equipe") && (
          <section className="space-y-3">
            {user.role === "restaurateur" && <Button variant="outline" onClick={() => setTab("restaurant-profile")} className="w-full justify-start"><ChevronRight className="size-4 rotate-180" />Retour au profil</Button>}
            <AddressBook code={user.code} title="Clients fréquents" />
          </section>
        )}
        {tab === "stats" && user.role !== "client" && user.role !== "admin" && (user.role === "livreur" ? <DriverStats store={store} code={user.code} /> : <Stats store={store} walletSummary={walletSummary} />)}
        {tab === "activite" && user.role === "livreur" && (
          <div className="space-y-5">
            <DriverStats store={store} code={user.code} />
            <OrderHistory store={store} user={user} session={session} />
          </div>
        )}
        {tab === "factures" && <Invoices store={store} />}
        {tab === "stocks" && <Inventory products={store.products} depots={store.depots} code={user.code} only={user.role === "fournisseur" ? "d2" : undefined} loading={store.inventoryLoading} error={store.inventoryError} refresh={refreshInventory} />}
        {tab === "carte" && <MapView store={store} route={user.role === "livreur"} session={session} />}
        {tab === "regles" && user.role !== "admin" && <div className="space-y-4"><Rules store={store} code={user.code} shareError={deliveryShareError} canManageShare={false} refreshAfterCounterReset={async () => {
          store.setLedger({ distributor: 0, vivis: 0, driver: 0, ca: 0 });
          await Promise.all([refresh(), refreshWallets()]);
        }} /><LegalAccountControls code={user.code} onDeleted={onAccountDeleted} /></div>}
        {tab === "api" && <div className="space-y-4"><ApiPanel />{user.role === "fournisseur" && <LegalAccountControls code={user.code} onDeleted={onAccountDeleted} />}</div>}
        {tab === "restaurant-sales" && user.role === "restaurateur" && <Button variant="outline" onClick={() => setTab("restaurant-profile")} className="mb-3 w-full justify-start"><ChevronRight className="size-4 rotate-180" />Retour au profil</Button>}
        {(tab === "restaurant-commandes" || tab === "restaurant-menu" || tab === "restaurant-sales" || tab === "restaurant-profile") && (
          <RestaurantDesk
            code={user.code}
            role={user.role}
            tab={tab}
            whatsAppSupportPhone={whatsAppSupport?.enabled ? whatsAppSupport.phoneNumber : ""}
            whatsAppGreeting={whatsAppSupport?.greeting.trim() || "Bonjour, j'ai besoin d'aide concernant ma commande."}
            onProfileUpdated={setRestaurantProfile}
            onOpenHours={() => { setRestaurantHoursShortcut(true); setTab("restaurant-profile"); }}
          />
        )}
        {tab === "restaurant-commandes" && user.role === "restaurateur_equipe" && <LegalAccountControls code={user.code} onDeleted={onAccountDeleted} />}
        {tab === "restaurant-profile" && user.role === "restaurateur" && (
          <section aria-label="Préférences et compte" className="mt-4 space-y-3">
            <ManagementMenuGrid>
            <RestaurantHoursSettings
              code={user.code}
              profile={restaurantProfile}
              expandRequest={restaurantHoursShortcut}
              onExpandRequestHandled={() => setRestaurantHoursShortcut(false)}
              onSaved={(hours) => setRestaurantProfile((current) => current ? { ...current, horaires: hours } : current)}
            />
            <button type="button" data-tone="finance" onClick={() => setTab("restaurant-sales")} className="management-menu-tile">
              <span className="management-menu-icon-wrap"><Wallet className="management-menu-icon" aria-hidden="true" /></span>
              <span className="management-menu-label management-menu-label--stacked"><span>Portefeuille</span><span className="management-menu-subtitle">Solde et retraits · Voir le solde</span></span>
              <ChevronRight className="size-5 shrink-0" aria-hidden="true" />
            </button>
            <button type="button" data-tone="clients" onClick={() => setTab("restaurant-clients")} className="management-menu-tile">
              <span className="management-menu-icon-wrap"><UsersRound className="management-menu-icon" aria-hidden="true" /></span>
              <span className="management-menu-label management-menu-label--stacked"><span>Clients</span><span className="management-menu-subtitle">Liste et historique des clients</span></span>
              <ChevronRight className="size-5 shrink-0" aria-hidden="true" />
            </button>
            {whatsAppSupport?.enabled && whatsAppSupport.phoneNumber.replace(/\D/g, "").length > 0 && <WhatsAppSupportLink
              phoneNumber={whatsAppSupport?.enabled ? whatsAppSupport.phoneNumber : ""}
              message={whatsAppSupport?.greeting.trim() || "Bonjour, j'ai besoin d'aide concernant mon restaurant."}
              managementTone="settings"
              className="management-menu-tile"
            >
              <span className="management-menu-label management-menu-label--stacked"><span>Contacter le service client</span><span className="management-menu-subtitle">Assistance via WhatsApp</span></span>
              <ChevronRight className="size-5 shrink-0" aria-hidden="true" />
            </WhatsAppSupportLink>}
            </ManagementMenuGrid>
            <div className="flex items-center justify-between gap-4 rounded-3xl border bg-card p-4 shadow-sm">
              <div>
                <h3 className="font-semibold">Apparence</h3>
                <p className="mt-1 text-sm text-muted-foreground">Changer le thème de l’application.</p>
              </div>
              <ThemeToggle />
            </div>
            <FneIssuerSettings code={user.code} scope="restaurant" />
            <Button variant="outline" onClick={onLogout} className="w-full text-destructive hover:text-destructive">
              <LogOut className="size-4" />Se déconnecter
            </Button>
            <LegalAccountControls code={user.code} onDeleted={onAccountDeleted} />
          </section>
        )}
        {tab === "courses" && <Courses
          store={store}
          session={session}
          todayEarnings={todayDriverEarnings}
          todayDelivered={driverRatingSummary?.deliveredToday ?? null}
          ratingSummary={driverRatingSummary}
          onOpenItinerary={() => setTab("carte")}
        />}
        {tab === "historique" && user.role !== "client" && user.role !== "admin" && <>
          <OrderHistory store={store} user={user} session={session} />
          {user.role === "restaurant" && <LegalAccountControls code={user.code} onDeleted={onAccountDeleted} />}
        </>}
        {tab === "wallet" && canViewWallets && user.role !== "admin" && <Wallets summary={walletSummary} admin={false} loading={walletLoading} error={walletError} refresh={refreshWallets} />}
        {tab === "commander" && user.role === "client" && (
          <>
            <RestaurantBrowse
              code={user.code}
              defaultLocation={customerLocation}
              defaultPhone={customerPhone}
              reorderRequest={restaurantReorder}
              onReorderHandled={clearRestaurantReorder}
              onCartItemCountChange={setHeaderCartItemCount}
              openCartRequest={headerCartOpenRequest}
              done={() => setTab("suivi")}
            />
            {!customerLocationLoading && !customerLocation && (
              <CustomerDeliveryLocationSettings
                location={customerLocation}
                loading={customerLocationLoading}
                error={customerLocationError}
                onSave={saveCustomerLocation}
                compact
              />
            )}
          </>
        )}
        {tab === "commander" && user.role !== "client" && <ClientOrder store={store} session={session} done={() => setTab("suivi")} />}
        {tab === "lancer" && user.role === "restaurant" && (
          <RestaurantMealOrder code={user.code} session={session} done={() => setTab("suivi")} />
        )}
        {tab === "lancer" && user.role !== "restaurant" && user.role !== "client" && (
          <LaunchCourse session={session} done={() => setTab("suivi")} />
        )}
        {tab === "colis" && <ParcelForm session={session} done={() => setTab("suivi")} />}
        {tab === "suivi" && <ClientTrack
          store={store}
          session={session}
          onSupport={user.role === "client" || user.role === "particulier" ? (orderId) => {
            setSupportOrderId(orderId);
            setSupportDialogOpen(true);
          } : undefined}
        />}
        {tab === "bon" && user.role !== "client" && <PurchaseOrderForm session={session} done={() => setTab("suivi")} />}
        {tab === "bons" && <PurchaseOrders store={store} session={session} />}
        </AccordionGroup>
        {showAppVersionFooter && <AppVersionFooter className="pt-3 pb-20" />}
      </main>
      {user.role === "admin" && (
        <Dialog open={onlineUsersOpen} onOpenChange={setOnlineUsersOpen}>
          <DialogContent className="max-h-[88dvh] w-[calc(100vw-1rem)] max-w-lg overflow-y-auto rounded-3xl p-4 sm:p-6">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <UsersRound aria-hidden="true" className="size-5 text-primary" />
                Utilisateurs en ligne ({onlineUserCount ?? onlineUsers.length})
              </DialogTitle>
              <DialogDescription>Comptes actifs sur VIVIS au cours des 90 dernières secondes. La liste s’actualise automatiquement.</DialogDescription>
            </DialogHeader>
            {onlineUsersLoading && <p role="status" className="text-xs text-muted-foreground">Actualisation de la liste…</p>}
            {onlineUsersError && (
              <div role="alert" className="rounded-2xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
                <p>{onlineUsersError}</p>
                <button type="button" onClick={() => setOnlineUsersRetryKey((value) => value + 1)} className="mt-2 min-h-9 rounded-full border border-current px-3 text-xs font-bold">Réessayer</button>
              </div>
            )}
            {!onlineUsersLoading && !onlineUsersError && onlineUsers.length === 0 && (
              <p className="rounded-2xl border border-border bg-card p-4 text-center text-sm text-muted-foreground">Aucun autre utilisateur n’est en ligne pour le moment.</p>
            )}
            {onlineUsers.length > 0 && (
              <div role="list" aria-label="Liste des utilisateurs en ligne" className="max-h-[55dvh] space-y-2 overflow-y-auto pr-1">
                {onlineUsers.map((onlineUser) => (
                  <article key={onlineUser.code} role="listitem" className="flex min-w-0 items-center gap-3 rounded-2xl border border-border bg-card p-3">
                    <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><UserRound className="size-5" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold text-foreground">{onlineUser.name}</span>
                      <span className="mt-0.5 block truncate text-xs capitalize text-muted-foreground">{onlineUser.role.replaceAll("_", " ")} · {onlineUser.code}</span>
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-success/10 px-2 py-1 text-[10px] font-bold text-success"><span aria-hidden="true" className="size-1.5 rounded-full bg-success" />En ligne</span>
                  </article>
                ))}
              </div>
            )}
          </DialogContent>
        </Dialog>
      )}
      {(user.role === "client" || user.role === "particulier") && (
        <Dialog open={supportDialogOpen} onOpenChange={(open) => {
          setSupportDialogOpen(open);
          if (!open) setSupportOrderId(null);
        }}>
          <DialogContent className="client-support-dialog max-h-[92dvh] w-[calc(100vw-1rem)] max-w-2xl overflow-y-auto rounded-3xl p-0">
            <ClientSupportContent
              code={user.code}
              customerName={user.name}
              orders={store.orders}
              initialOrderId={supportOrderId}
            />
          </DialogContent>
        </Dialog>
      )}
      <nav ref={navRef} aria-label="Navigation principale" className={`shell-nav fixed bottom-3 left-1/2 z-50 flex w-[calc(100%-1.5rem)] ${["client", "admin", "restaurateur", "livreur"].includes(user.role) ? "max-w-[40rem] justify-between overflow-hidden" : "max-w-[26rem] justify-start overflow-x-auto snap-x snap-mandatory"} -translate-x-1/2 gap-1 scroll-smooth rounded-[1.75rem] border border-background/60 bg-background/40 p-1.5 shadow-[0_10px_40px_-10px_color-mix(in_oklab,var(--foreground)_35%,transparent),inset_0_1px_0_color-mix(in_oklab,var(--background)_90%,transparent)] backdrop-blur-2xl backdrop-saturate-150`}>
        <span aria-hidden className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-background to-transparent" />
        <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-1/2 rounded-t-[1.75rem] bg-gradient-to-b from-background/50 to-transparent" />
        {navigationTabs.map((t) => {
          const selected = tab === t.id || (t.id === "restaurant-profile" && restaurantProfileTabSelected);
          return (
            <button key={t.id} onClick={() => setTab(t.id)} aria-pressed={selected} className={`shell-nav-button relative flex min-h-[3.5rem] ${["client", "admin", "restaurateur", "livreur"].includes(user.role) ? "min-w-0 flex-1 px-0.5 text-[11px] sm:text-xs" : "min-w-[4.25rem] shrink-0 snap-center px-2 text-xs"} flex-col items-center justify-center gap-0.5 whitespace-normal break-words text-center leading-tight rounded-[1.25rem] py-1.5 font-semibold transition-all duration-300 ${selected ? "shell-nav-active bg-primary/15 text-primary shadow-[inset_0_1px_0_color-mix(in_oklab,var(--background)_80%,transparent)] ring-1 ring-primary/20" : "text-muted-foreground hover:text-foreground"}`}>
              <t.icon className={`shell-nav-icon size-5 transition-transform duration-300 ${selected ? "scale-110" : ""}`} />{t.label}
            </button>
          );
        })}
      </nav>
    </div>
  );
  }
}

const RESTAURANT_OPENING_DAYS = [
  { id: "lundi", label: "Lundi" },
  { id: "mardi", label: "Mardi" },
  { id: "mercredi", label: "Mercredi" },
  { id: "jeudi", label: "Jeudi" },
  { id: "vendredi", label: "Vendredi" },
  { id: "samedi", label: "Samedi" },
  { id: "dimanche", label: "Dimanche" },
] as const;

type RestaurantOpeningHours = Record<(typeof RESTAURANT_OPENING_DAYS)[number]["id"], string>;

type RestaurantDayHours = {
  status: "unset" | "open" | "closed";
  opensAt: string;
  closesAt: string;
};

type RestaurantHoursForm = Record<(typeof RESTAURANT_OPENING_DAYS)[number]["id"], RestaurantDayHours>;

function readRestaurantOpeningHours(value: unknown): RestaurantHoursForm {
  const stored = value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
  return Object.fromEntries(RESTAURANT_OPENING_DAYS.map(({ id }) => [
    id,
    parseRestaurantDayHours(typeof stored[id] === "string" ? stored[id] : ""),
  ])) as RestaurantHoursForm;
}

function parseRestaurantDayHours(value: string): RestaurantDayHours {
  if (/^\s*ferm(?:é|e)\s*$/i.test(value)) return { status: "closed", opensAt: "09:00", closesAt: "22:00" };
  const match = value.match(/(\d{1,2})(?::|h)(\d{2})?\s*[-–à]\s*(\d{1,2})(?::|h)(\d{2})?/i);
  if (!match) return { status: "unset", opensAt: "09:00", closesAt: "22:00" };
  const formatTime = (hour: string, minute?: string) => `${hour.padStart(2, "0")}:${minute ?? "00"}`;
  return {
    status: "open",
    opensAt: formatTime(match[1]!, match[2]),
    closesAt: formatTime(match[3]!, match[4]),
  };
}

function serializeRestaurantOpeningHours(hours: RestaurantHoursForm): RestaurantOpeningHours {
  return Object.fromEntries(RESTAURANT_OPENING_DAYS.map(({ id }) => {
    const day = hours[id];
    const value = day.status === "closed"
      ? "Fermé"
      : day.status === "open" ? `${day.opensAt} - ${day.closesAt}` : "";
    return [id, value];
  })) as RestaurantOpeningHours;
}

function getRestaurantLiveOpening(profile: RestaurantProfile | null) {
  if (!profile) return { open: false, detail: "Chargement des horaires…" };
  if (!profile.ouvert) return { open: false, detail: "Boutique désactivée" };

  const weekdayIds: Record<string, (typeof RESTAURANT_OPENING_DAYS)[number]["id"]> = {
    monday: "lundi",
    tuesday: "mardi",
    wednesday: "mercredi",
    thursday: "jeudi",
    friday: "vendredi",
    saturday: "samedi",
    sunday: "dimanche",
  };
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Africa/Abidjan",
    weekday: "long",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const dayId = weekdayIds[values["weekday"]?.toLowerCase() ?? ""];
  if (!dayId) return { open: false, detail: "Horaires indisponibles" };

  const schedule = readRestaurantOpeningHours(profile.horaires);
  const dayIds = RESTAURANT_OPENING_DAYS.map(({ id }) => id);
  const currentIndex = dayIds.indexOf(dayId);
  const previousDay = dayIds[(currentIndex + dayIds.length - 1) % dayIds.length]!;
  const current = schedule[dayId];
  const previous = schedule[previousDay];
  const currentMinutes = Number(values["hour"] ?? 0) * 60 + Number(values["minute"] ?? 0);
  const toMinutes = (time: string) => {
    const [hour, minute] = time.split(":").map(Number);
    return (hour ?? 0) * 60 + (minute ?? 0);
  };
  const formatHour = (time: string) => time.replace(":", "h");

  if (previous.status === "open" && toMinutes(previous.opensAt) > toMinutes(previous.closesAt) && currentMinutes < toMinutes(previous.closesAt)) {
    return { open: true, detail: `Ferme à ${formatHour(previous.closesAt)}` };
  }
  if (current.status === "closed") return { open: false, detail: "Fermé aujourd’hui" };
  if (current.status !== "open") return { open: false, detail: "Horaires à configurer" };

  const opensAt = toMinutes(current.opensAt);
  const closesAt = toMinutes(current.closesAt);
  const openNow = opensAt < closesAt
    ? currentMinutes >= opensAt && currentMinutes < closesAt
    : currentMinutes >= opensAt;
  if (openNow) return { open: true, detail: `Ferme à ${formatHour(current.closesAt)}` };
  if (currentMinutes < opensAt) return { open: false, detail: `Ouvre à ${formatHour(current.opensAt)}` };
  return { open: false, detail: `Fermé depuis ${formatHour(current.closesAt)}` };
}

function RestaurantHoursSettings({
  code,
  profile,
  expandRequest,
  onExpandRequestHandled,
  onSaved,
}: {
  code: string;
  profile: RestaurantProfile | null;
  expandRequest: boolean;
  onExpandRequestHandled: () => void;
  onSaved: (hours: RestaurantOpeningHours) => void;
}) {
  const saveHours = useServerFn(setRestaurantOpen);
  const hoursPanelId = useId();
  const [hours, setHours] = useState<RestaurantHoursForm>(() => readRestaurantOpeningHours(profile?.horaires));
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setHours(readRestaurantOpeningHours(profile?.horaires));
  }, [profile?.id, profile?.horaires]);

  useEffect(() => {
    if (!expandRequest) return;
    setExpanded(true);
    onExpandRequestHandled();
  }, [expandRequest, onExpandRequestHandled]);

  const save = async () => {
    if (!profile) return;
    const invalidDay = RESTAURANT_OPENING_DAYS.find(({ id }) => {
      const day = hours[id];
      return day.status === "open" && (!day.opensAt || !day.closesAt || day.opensAt === day.closesAt);
    });
    if (invalidDay) {
      setError(`Choisissez deux heures différentes pour le ${invalidDay.label.toLowerCase()}.`);
      return;
    }
    setError("");
    setBusy(true);
    try {
      const savedHours = serializeRestaurantOpeningHours(hours);
      await saveHours({ data: { code, open: profile.ouvert, hours: savedHours } });
      onSaved(savedHours);
      toast.success("Horaires d’ouverture enregistrés");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Impossible d’enregistrer les horaires";
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };
  const configuredDays = RESTAURANT_OPENING_DAYS.filter(({ id }) => hours[id].status !== "unset").length;

  return (
    <section data-management-menu="true" data-active={String(expanded)} className="management-menu-item">
      <button type="button" aria-expanded={expanded} aria-controls={hoursPanelId} onClick={() => setExpanded((value) => !value)} data-tone="settings" className={`management-menu-tile ${expanded ? "active" : ""}`}>
        <span className="management-menu-icon-wrap"><Clock3 aria-hidden="true" className="management-menu-icon" /></span>
        <span className="management-menu-label management-menu-label--stacked"><span>Horaires d’ouverture</span><span className="management-menu-subtitle">{configuredDays ? `${configuredDays} jour${configuredDays > 1 ? "s" : ""} configuré${configuredDays > 1 ? "s" : ""}` : "Configurer les heures d’ouverture et de fermeture"}</span></span>
        <ChevronDown className={`size-5 shrink-0 transition-transform ${expanded ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      <div id={hoursPanelId} hidden={!expanded} className="management-menu-content space-y-3">
        <p className="text-xs text-muted-foreground">Choisissez si le restaurant est ouvert ou fermé, puis sélectionnez ses heures de service.</p>
        <div className="space-y-2">
          {RESTAURANT_OPENING_DAYS.map(({ id, label }) => {
            const day = hours[id];
            return <div key={id} className="rounded-xl border bg-background/70 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold">{label}</span>
                <select
                  aria-label={`Statut du ${label.toLowerCase()}`}
                  value={day.status}
                  onChange={(event) => {
                    const status = event.target.value as RestaurantDayHours["status"];
                    setError("");
                    setHours((current) => ({ ...current, [id]: {
                      ...current[id],
                      status,
                      ...(status === "open" && !current[id].opensAt ? { opensAt: "09:00" } : {}),
                      ...(status === "open" && !current[id].closesAt ? { closesAt: "22:00" } : {}),
                    } }));
                  }}
                  className={`min-h-10 rounded-full border px-3 text-sm font-semibold ${day.status === "open" ? "border-success/30 bg-success/10 text-success" : day.status === "closed" ? "border-destructive/20 bg-destructive/5 text-destructive" : "bg-card text-muted-foreground"}`}
                >
                  <option value="unset">À définir</option>
                  <option value="open">Ouvert</option>
                  <option value="closed">Fermé</option>
                </select>
              </div>
              {day.status === "open" && <div className="mt-3 grid grid-cols-2 gap-2">
                <label className="min-w-0 text-xs font-medium text-muted-foreground">Ouvre à
                  <input aria-label={`Heure d’ouverture du ${label.toLowerCase()}`} type="time" value={day.opensAt} onChange={(event) => { setError(""); setHours((current) => ({ ...current, [id]: { ...current[id], opensAt: event.target.value } })); }} className="mt-1 min-h-11 w-full min-w-0 rounded-xl border bg-card px-2 text-sm text-foreground" />
                </label>
                <label className="min-w-0 text-xs font-medium text-muted-foreground">Ferme à
                  <input aria-label={`Heure de fermeture du ${label.toLowerCase()}`} type="time" value={day.closesAt} onChange={(event) => { setError(""); setHours((current) => ({ ...current, [id]: { ...current[id], closesAt: event.target.value } })); }} className="mt-1 min-h-11 w-full min-w-0 rounded-xl border bg-card px-2 text-sm text-foreground" />
                </label>
              </div>}
            </div>;
          })}
        </div>
        {error && <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
        <Button disabled={!profile || busy} onClick={() => void save()} className="w-full">{busy ? "Enregistrement…" : "Enregistrer les horaires"}</Button>
      </div>
    </section>
  );
}

function DriverAlarm({ store, session }: { store: Store; session: Session }) {
  const accept = useServerFn(acceptOrder);
  const refuseFn = useServerFn(refuseOrder);
  const [ask, setAsk] = useState(false);
  const [refused, setRefused] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => { try { setRefused(JSON.parse(localStorage.getItem("vivis_refused") ?? "[]")); } catch { /* ignore */ } }, []);
  const pending = store.orders.filter((o) => o.status === "en_attente" && !refused.includes(o.id));
  const o = pending[0];
  const ringing = !!o;
  useEffect(() => {
    if (!ringing) return;
    let ctx: AudioContext | null = null;
    try { ctx = new AudioContext(); } catch { /* no audio */ }
    const beep = () => {
      if (ctx) {
        if (ctx.state === "suspended") ctx.resume().catch(() => {});
        [0, 0.25, 0.5].forEach((t, i) => {
          const osc = ctx!.createOscillator(); const g = ctx!.createGain();
          osc.type = "square"; osc.frequency.value = i % 2 ? 660 : 990;
          g.gain.setValueAtTime(0.25, ctx!.currentTime + t); g.gain.exponentialRampToValueAtTime(0.001, ctx!.currentTime + t + 0.22);
          osc.connect(g).connect(ctx!.destination); osc.start(ctx!.currentTime + t); osc.stop(ctx!.currentTime + t + 0.23);
        });
      }
      navigator.vibrate?.([400, 150, 400]);
    };
    beep();
    const t = setInterval(beep, 1500);
    const unlock = () => ctx?.resume().catch(() => {});
    window.addEventListener("pointerdown", unlock);
    return () => { clearInterval(t); window.removeEventListener("pointerdown", unlock); navigator.vibrate?.(0); ctx?.close().catch(() => {}); };
  }, [ringing]);
  if (!o) return null;
  const a = amounts(o, store.tiers, store.products); const s = splitOrderFee(a.fee, store.driverShare, o.kind);
  const refuse = async (reason: (typeof REFUSAL_REASONS)[number]) => {
    const next = [...refused, o.id].slice(-200); setRefused(next); localStorage.setItem("vivis_refused", JSON.stringify(next)); setMsg(""); setAsk(false);
    if (o.dbId) await refuseFn({ data: { code: session.code, id: o.dbId, reason } }).catch(() => {});
  };
  const take = async () => {
    if (!o.dbId) return; setBusy(true); setMsg("");
    try { const r = await accept({ data: { code: session.code, id: o.dbId } }); if (!r.ok) setMsg("Déjà prise par un autre livreur"); await session.refresh(); }
    catch { setMsg("Erreur, réessayez."); } finally { setBusy(false); }
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/60 p-4">
      <div className="w-full max-w-sm animate-pulse-slow rounded-3xl bg-card p-5 shadow-soft ring-4 ring-destructive">
        <div className="flex items-center gap-2 text-destructive"><Bell className="size-6 animate-bounce" /><p className="font-extrabold uppercase">Nouvelle commande{pending.length > 1 ? ` (${pending.length})` : ""}</p></div>
        <p className="mt-3 text-lg font-bold">{o.client}</p>
        <p className="text-sm text-muted-foreground">{o.description ?? o.lines.map((l) => `${l.qty}× ${store.products.find((p) => p.id === l.productId)?.name}`).join(", ")}</p>
        <div className="mt-2 flex justify-between text-sm"><span>Montant {fcfa(a.goods)}</span><span>Livraison {fcfa(a.fee)}</span></div>
        <Where o={o} />
        <p className="mt-2 text-sm">Votre gain : <b className="text-success">{fcfa(s.driver)}</b></p>
        {msg && <p className="mt-2 text-sm font-semibold text-destructive">{msg}</p>}
        {ask && (
          <div className="mt-3 space-y-1.5 rounded-2xl bg-muted p-3">
            <p className="text-sm font-bold">Motif du refus</p>
            {REFUSAL_REASONS.map((r) => <button key={r} onClick={() => void refuse(r)} className="block w-full rounded-xl bg-card px-3 py-2 text-left text-sm font-semibold">{r}</button>)}
            <button onClick={() => setAsk(false)} className="w-full py-1 text-xs text-muted-foreground">Annuler</button>
          </div>
        )}
        <div className="mt-4 grid grid-cols-2 gap-3">
          <button onClick={() => setAsk(true)} className="rounded-2xl bg-muted py-3 font-bold">Refuser</button>
          <button onClick={take} disabled={busy} className="rounded-2xl bg-primary py-3 font-bold text-primary-foreground disabled:opacity-60">{busy ? "…" : "Accepter"}</button>
        </div>
      </div>
    </div>
  );
}

const Card = ({ title, children, expanded = false, defaultOpen = false, managementTone, leading, open, onOpenChange }: { title?: React.ReactNode; children: React.ReactNode; expanded?: boolean; defaultOpen?: boolean; managementTone?: ManagementMenuTone; leading?: React.ReactNode; open?: boolean; onOpenChange?: (open: boolean) => void }) => title ? expanded ? (
  <section className="rounded-3xl bg-card p-4 shadow-soft">
    <h2 className="font-bold">{title}</h2>
    <div className="pt-3"><AccordionGroup>{children}</AccordionGroup></div>
  </section>
) : (
  <AccordionSection title={title} leading={leading} defaultOpen={defaultOpen} {...(open === undefined ? {} : { open })} {...(onOpenChange ? { onOpenChange } : {})} {...(managementTone ? { managementTone } : {})} className="rounded-3xl bg-card p-4 shadow-soft" contentClassName="pt-3">
    {children}
  </AccordionSection>
) : (
  <section className="rounded-3xl bg-card p-4 shadow-soft"><AccordionGroup>{children}</AccordionGroup></section>
);

const RevenueHistoryCharts = lazy(() => import("@/components/dashboard-charts").then((module) => ({ default: module.RevenueHistoryCharts })));
const StockAvailabilityChart = lazy(() => import("@/components/dashboard-charts").then((module) => ({ default: module.StockAvailabilityChart })));
const DriverEarningsChart = lazy(() => import("@/components/dashboard-charts").then((module) => ({ default: module.DriverEarningsChart })));
const CustomerSpendingChart = lazy(() => import("@/components/dashboard-charts").then((module) => ({ default: module.CustomerSpendingChart })));

function ChartLoadingFallback() {
  return <div role="status" className="grid h-44 place-items-center rounded-2xl bg-muted/50 text-sm text-muted-foreground">Chargement du graphique…</div>;
}

function Stats({ store, walletSummary }: { store: Store; walletSummary: WalletSummary | null }) {
  const k = {
    ...store.ledger,
    ...(walletSummary ? {
      distributor: walletSummary.distributor,
      vivis: walletSummary.vivis,
      driver: walletSummary.driver,
    } : {}),
  };
  const history = store.orders.filter((o) => o.status === "payee").map((o) => {
    const currentSplit = splitOrderFee(o.fee ?? 0, store.driverShare, o.kind);
    const split = o.driverEarning != null
      ? { driver: o.driverEarning, vivis: o.vivisDeliveryEarning ?? 0, distributor: o.distributorEarning ?? 0 }
      : currentSplit;
    return {
      m: o.id,
      ca: (o.goods ?? 0) / 1000000,
      ret: split.distributor / 1000000,
      vivis: (split.vivis + (o.restaurantCommission ?? 0)) / 1000000,
      liv: split.driver / 1000000,
    };
  });
  const stockData = store.products.map((p) => ({ name: p.name.split(" ")[0] ?? p.name, ...Object.fromEntries(store.depots.map((d) => [d.name.replace("Dépôt ", ""), d.stock[p.id]])) }));
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        {[["CA brut (session)", k.ca], ["Part distributeur", k.distributor], ["Marge VIVIS", k.vivis], ["Gains livreurs", k.driver]].map(([l, v]) => (
          <div key={l} className="rounded-2xl bg-card p-3 shadow-soft"><p className="text-xs text-muted-foreground">{l}</p><p className="text-lg font-extrabold">{fcfa(v as number)}</p></div>
        ))}
      </div>
      <ManagementMenuGrid>
      <Card title="Évolution des gains (M FCFA)" managementTone="finance" leading={<BarChart3 aria-hidden="true" className="size-4" />}>
        <Suspense fallback={<ChartLoadingFallback />}>
          <RevenueHistoryCharts history={history} />
        </Suspense>
      </Card>
      <Card title="État des stocks" managementTone="finance" leading={<Boxes aria-hidden="true" className="size-4" />}>
        <Suspense fallback={<ChartLoadingFallback />}>
          <StockAvailabilityChart
            data={stockData}
            depotSeries={store.depots.map((depot, index) => ({ key: depot.name.replace("Dépôt ", ""), fill: `var(--chart-${index + 1})` }))}
          />
        </Suspense>
      </Card>
      </ManagementMenuGrid>
    </>
  );
}

function DriverStats({ store, code }: { store: Store; code: string }) {
  const s = driverStats(store.orders, store.driverShare, code);
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        {[["Gains (livraisons payées)", fcfa(s.earnings)], ["En attente de paiement", fcfa(s.pending)], ["Livraisons payées", String(s.paid)], ["Moyenne par livraison", fcfa(s.average)]].map(([l, v]) => (
          <div key={l} className="rounded-2xl bg-card p-3 shadow-soft"><p className="text-xs text-muted-foreground">{l}</p><p className="text-lg font-extrabold">{v}</p></div>
        ))}
      </div>
      <ManagementMenuGrid>
      <Card title="Gains par jour (7 jours)" managementTone="finance" leading={<BarChart3 aria-hidden="true" className="size-4" />}>
        <Suspense fallback={<ChartLoadingFallback />}><DriverEarningsChart data={s.byDay} /></Suspense>
      </Card>
      <Card title="Répartition par type" managementTone="finance" leading={<BarChart3 aria-hidden="true" className="size-4" />}>
        {s.byKind.length === 0 && <p className="text-sm text-muted-foreground">Aucune livraison payée pour l'instant.</p>}
        {s.byKind.map((k) => (
          <div key={k.kind} className="flex items-center justify-between py-1.5 text-sm"><span>{k.label} · {k.count}</span><b>{fcfa(k.earnings)}</b></div>
        ))}
        <p className="mt-2 text-xs text-muted-foreground">{s.ongoing} en cours · marchandise livrée {fcfa(s.goods)}</p>
      </Card>
      </ManagementMenuGrid>
    </>
  );
}

function ClientSpendingStats({ code }: { code: string }) {
  const loadStats = useServerFn(getClientSpending);
  const [stats, setStats] = useState<Awaited<ReturnType<typeof getClientSpending>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void loadStats({ data: { code } })
      .then((result) => { if (active) setStats(result); })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : "Impossible de charger vos statistiques.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [code, loadStats, reload]);

  if (loading) return <ManagementMenuGrid><Card title="Analyse de vos dépenses" managementTone="finance" leading={<BarChart3 aria-hidden="true" className="size-4" />}><p className="text-sm text-muted-foreground">Chargement de vos statistiques…</p></Card></ManagementMenuGrid>;
  if (error || !stats) {
    return (
      <ManagementMenuGrid><Card title="Analyse de vos dépenses" managementTone="finance" leading={<BarChart3 aria-hidden="true" className="size-4" />}>
        <p role="alert" className="text-sm text-destructive">{error || "Statistiques indisponibles."}</p>
        <Button className="mt-3" variant="outline" onClick={() => setReload((value) => value + 1)}>Réessayer</Button>
      </Card></ManagementMenuGrid>
    );
  }

  const maxKindAmount = Math.max(0, ...stats.byKind.map((kind) => kind.amount));
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        {[
          ["Total dépensé", fcfa(stats.total)],
          ["Dépenses (7 jours)", fcfa(stats.last7Days)],
          ["Commandes payées", String(stats.paid)],
          ["Panier moyen", fcfa(stats.average)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-2xl bg-card p-3 shadow-soft">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="text-lg font-extrabold">{value}</p>
          </div>
        ))}
      </div>
      <ManagementMenuGrid>
      <Card title="Évolution des dépenses (7 jours)" managementTone="finance" leading={<BarChart3 aria-hidden="true" className="size-4" />}>
        {stats.paid === 0 && <p className="mb-2 text-sm text-muted-foreground">Aucune commande payée pour le moment.</p>}
        <Suspense fallback={<ChartLoadingFallback />}><CustomerSpendingChart data={stats.byDay} formatCurrency={fcfa} /></Suspense>
      </Card>
      <Card title="Dépenses par service" managementTone="finance" leading={<BarChart3 aria-hidden="true" className="size-4" />}>
        {stats.byKind.length === 0 ? (
          <p className="text-sm text-muted-foreground">Vos dépenses apparaîtront ici après votre première commande payée.</p>
        ) : (
          <div className="space-y-3">
            {stats.byKind.map((kind) => (
              <div key={kind.kind}>
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span>{kind.label} · {kind.count}</span>
                  <b>{fcfa(kind.amount)}</b>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${maxKindAmount ? (kind.amount / maxKindAmount) * 100 : 0}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
        <p className="mt-3 text-xs text-muted-foreground">Seules les commandes payées sont comptabilisées.</p>
      </Card>
      </ManagementMenuGrid>
    </>
  );
}

function Invoices({ store }: { store: Store }) {
  return (
    <Card title="Factures émises" managementTone="orders" leading={<FileText aria-hidden="true" className="size-4" />}>
      <div className="space-y-2">
        {store.orders.filter((o) => o.status !== "bon").map((o) => {
          const t = o.goods ?? orderTotal(o.lines, store.products);
          return (
            <div key={o.id} className="rounded-2xl bg-muted p-3">
              <div className="flex justify-between font-semibold"><span>{o.id} · {o.client}</span><span>{fcfa(t)}</span></div>
              <div className="mt-2 flex items-center justify-between text-xs">
                <Status s={o.status} />
                <div className="flex gap-1">
                  {(["bloquee", "modifiable"] as const).map((m) => (
                    <button key={m} disabled={o.status === "payee"} onClick={() => store.setOrders((os) => os.map((x) => (x.id === o.id ? { ...x, mode: m } : x)))}
                      className={`rounded-full px-2.5 py-1 font-semibold ${o.mode === m ? "bg-primary text-primary-foreground" : "bg-card"}`}>{m === "bloquee" ? "Bloquée" : "Modifiable"}</button>
                  ))}
                  {o.status === "en_attente" && <button onClick={() => store.setOrders((os) => os.map((x) => (x.id === o.id ? { ...x, status: "en_livraison" } : x)))} className="rounded-full bg-success px-2.5 py-1 font-semibold text-success-foreground">Envoyer</button>}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

const Status = ({ s }: { s: Order["status"] }) => {
  const m = { bon: ["Bon envoyé", "bg-muted text-muted-foreground border"], en_attente: ["Nouvelle", "bg-secondary text-secondary-foreground"], en_livraison: ["En livraison", "bg-accent text-accent-foreground"], livree: ["Livrée", "bg-success/10 text-success"], payee: ["Payée", "bg-success text-success-foreground"], annulee: ["Annulée", "bg-destructive/10 text-destructive"] }[s];
  return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${m[1]}`}>{m[0]}</span>;
};

function HistoryStatus({ order }: { order: Order }) {
  if (order.rawStatus === "livree") {
    return <span className="rounded-full bg-success/10 px-2.5 py-1 text-xs font-semibold text-success">Livrée · à encaisser</span>;
  }
  return <Status s={order.status} />;
}

function ApiPanel() {
  return (
    <Card title="API universelle de synchronisation" managementTone="settings" leading={<Plug aria-hidden="true" className="size-4" />}>
      <p className="text-sm text-muted-foreground">Connectez Odoo, Sage ou tout logiciel tiers à votre stock VIVIS.</p>
      <pre className="mt-3 overflow-x-auto rounded-2xl bg-foreground p-3 text-xs text-background">{`PUT /api/v1/depots/d2/stock
Authorization: Bearer <clé>
{ "items": [{ "sku": "p1", "qty": 42 }] }`}</pre>
      <p className="mt-3 text-xs text-muted-foreground">Webhooks sortants : stock.low, order.paid.</p>
    </Card>
  );
}

function DriverGpsControl({ order, session }: { order: Order; session: Session }) {
  const saveTracking = useServerFn(setOrderGpsTracking);
  const [busy, setBusy] = useState(false);
  if (!order.dbId || order.status !== "en_livraison" || order.restaurantStatus === "livree") return null;
  const toggle = async () => {
    setBusy(true);
    try {
      const result = await saveTracking({ data: {
        code: session.code,
        orderId: order.dbId!,
        enabled: !order.gpsTrackingEnabled,
      } });
      await session.refresh();
      toast.success(result.enabled ? "Partage GPS activé" : "Partage GPS arrêté");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Impossible de modifier le suivi GPS");
    } finally { setBusy(false); }
  };
  return (
    <div className="mt-3 rounded-xl bg-muted p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold">{order.gpsTrackingEnabled ? "Votre GPS partage la position de cette commande" : "Partage GPS désactivé"}</p>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => void toggle()}>
          {busy ? "…" : order.gpsTrackingEnabled ? "Arrêter" : "Activer le GPS"}
        </Button>
      </div>
      {!order.gpsTrackingEnabled && <p className="mt-1 text-xs text-muted-foreground">Votre position sera visible par le client et l'administrateur jusqu'à la clôture.</p>}
      <OrderGpsMap order={order} />
    </div>
  );
}

function MapView({ store, route, session }: { store: Store; route?: boolean | undefined; session: Session }) {
  if (route) {
    const activeOrders = store.orders.filter((order) =>
      order.driverCode === session.code
      && order.status === "en_livraison"
      && order.rawStatus !== "livree"
      && order.restaurantStatus !== "livree",
    );
    return (
      <Card title={`Suivi GPS de mes courses (${activeOrders.length})`}>
        {activeOrders.length === 0 && <p className="text-sm text-muted-foreground">Aucune livraison active à suivre.</p>}
        {activeOrders.map((order) => (
          <div key={order.id} className="border-b py-3 last:border-0">
            <p className="font-semibold">{order.id} · {order.client}</p>
            <Where o={order} />
            <DriverGpsControl order={order} session={session} />
          </div>
        ))}
      </Card>
    );
  }
  const active = store.orders.find((o) => o.status === "en_livraison");
  const from = store.depots.find((d) => d.id === active?.depotId) ?? store.depots[0]!;
  const dest = { x: 62, y: 24 };
  return (
    <Card title={route ? "Itinéraire de la course" : "Dépôts à Korhogo"}>
      <svg viewBox="0 0 100 90" className="w-full rounded-2xl bg-secondary">
        <path d="M0 45 H100 M50 0 V90 M10 10 L90 80 M15 75 L85 15" stroke="var(--card)" strokeWidth="2.5" fill="none" />
        <circle cx="50" cy="45" r="18" fill="none" stroke="var(--card)" strokeWidth="2" />
        <text x="4" y="86" fontSize="4" fill="var(--muted-foreground)">Korhogo</text>
        {route && <polyline points={`${from.x},${from.y} ${from.x},${dest.y + 10} ${dest.x},${dest.y}`} fill="none" stroke="var(--primary)" strokeWidth="1.5" strokeDasharray="3 2" />}
        {store.depots.map((d) => (
          <g key={d.id}><circle cx={d.x} cy={d.y} r="3" fill="var(--chart-4)" /><text x={d.x + 4} y={d.y + 1.5} fontSize="3.5" fill="var(--foreground)">{d.name}</text></g>
        ))}
        {route && <g><circle cx={dest.x} cy={dest.y} r="3" fill="var(--accent)" /><text x={dest.x + 4} y={dest.y + 1.5} fontSize="3.5">{active?.client ?? "Client"}</text></g>}
      </svg>
      {route && active && <p className="mt-3 text-sm">≈ 3,2 km · 9 min en moto depuis <b>{from.name}</b></p>}
    </Card>
  );
}

function WhatsAppSupportAdmin({ code, onSaved }: { code: string; onSaved: (settings: WhatsAppSupportSettings) => void }) {
  const load = useServerFn(getWhatsAppSupportSettings);
  const save = useServerFn(saveWhatsAppSupportSettings);
  const [enabled, setEnabled] = useState(false);
  const [phoneNumber, setPhoneNumber] = useState("");
  const [greeting, setGreeting] = useState("Bonjour, j'ai besoin d'aide concernant ma commande.");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void load({ data: { code } })
      .then((settings) => {
        if (!active) return;
        setEnabled(settings.enabled);
        setPhoneNumber(settings.phoneNumber);
        setGreeting(settings.greeting);
        setError("");
      })
      .catch((reason) => {
        if (active) setError(reason instanceof Error ? reason.message : "Impossible de charger les réglages WhatsApp.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [code, load, reloadKey]);

  const submit = async () => {
    setSaving(true);
    setError("");
    try {
      const settings = await save({ data: { code, enabled, phoneNumber, greeting } });
      setEnabled(settings.enabled);
      setPhoneNumber(settings.phoneNumber);
      setGreeting(settings.greeting);
      onSaved(settings);
      toast.success("Paramètres WhatsApp enregistrés");
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Impossible d'enregistrer les réglages WhatsApp.";
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card title="Service Client WhatsApp" leading={<Settings aria-hidden="true" className="size-4" />}>
      <p className="-mt-2 mb-4 text-sm text-muted-foreground">Configurez le contact et le message qui seront utilisés par les clients et les restaurants.</p>
      {loading ? <p className="text-sm text-muted-foreground">Chargement des réglages…</p> : <>
        <label className="flex items-center justify-between gap-4 rounded-xl bg-muted p-3">
          <span>
            <span className="block text-sm font-semibold">Activer le service client WhatsApp</span>
            <span className="mt-0.5 block text-xs text-muted-foreground">Désactivé, les boutons WhatsApp sont masqués dans l’application.</span>
          </span>
          <input type="checkbox" role="switch" aria-label="Activer le service client WhatsApp" checked={enabled}
            onChange={(event) => setEnabled(event.target.checked)} className="size-5 shrink-0 accent-primary" />
        </label>
        <label className="mt-3 block text-sm font-semibold">
          Numéro WhatsApp Business
          <input type="tel" inputMode="tel" autoComplete="tel" value={phoneNumber} maxLength={30}
            onChange={(event) => setPhoneNumber(event.target.value.replace(/[^\d+\s()-]/g, ""))}
            placeholder="2250700000000" className="mt-1 w-full rounded-xl border bg-background px-3 py-2.5 font-normal" />
          <span className="mt-1 block text-xs font-normal text-muted-foreground">Format international, avec ou sans +. Les espaces et signes seront supprimés à l’enregistrement.</span>
        </label>
        <label className="mt-3 block text-sm font-semibold">
          Message d’accueil pré-rempli
          <textarea value={greeting} onChange={(event) => setGreeting(event.target.value)} maxLength={500} rows={3}
            placeholder="Bonjour, j'ai besoin d'aide concernant ma commande."
            className="mt-1 w-full rounded-xl border bg-background px-3 py-2.5 font-normal" />
        </label>
        {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
        <Button disabled={saving || loading} onClick={() => void submit()} className="mt-4 w-full">
          {saving ? "Enregistrement…" : "Enregistrer les réglages WhatsApp"}
        </Button>
        {!loading && error && <Button variant="outline" onClick={() => setReloadKey((current) => current + 1)} className="mt-2 w-full">Réessayer le chargement</Button>}
      </>}
    </Card>
  );
}

function Rules({ store, code, shareError, canManageShare, refreshAfterCounterReset }: { store: Store; code: string; shareError: string; canManageShare: boolean; refreshAfterCounterReset: () => Promise<void> }) {
  const save = useServerFn(saveDeliverySettings);
  const resetCounters = useServerFn(resetAdminCounters);
  const loadMetricsResetAt = useServerFn(getMetricsResetAt);
  const [driverSharePercent, setDriverSharePercent] = useState(Math.round(store.driverShare * 100));
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [resetAt, setResetAt] = useState<string | null>(null);
  const [resetSetupError, setResetSetupError] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  useEffect(() => {
    let active = true;
    void loadMetricsResetAt({ data: { code } })
      .then(({ resetAt: savedResetAt }) => { if (active) { setResetAt(savedResetAt); setResetSetupError(""); } })
      .catch((reason) => {
        if (active) {
          setResetAt(null);
          setResetSetupError(reason instanceof Error ? reason.message : "La migration de remise à zéro n'est pas appliquée.");
        }
      });
    return () => { active = false; };
  }, [code, loadMetricsResetAt]);
  useEffect(() => {
    if (!dirty) setDriverSharePercent(Math.round(store.driverShare * 100));
  }, [store.driverShare, dirty]);
  const driverShare = driverSharePercent / 100;
  const ex = splitFee(2000, driverShare);
  const normalExample = splitOrderFee(2000, driverShare, "repas");
  const submit = async () => {
    setSaving(true);
    setError("");
    try {
      const settings = await save({ data: { code, driverSharePercent } });
      store.setDriverShare(settings.driverShare);
      setDirty(false);
      toast.success("Répartition des frais enregistrée");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible d'enregistrer la répartition");
    } finally {
      setSaving(false);
    }
  };
  const submitCounterReset = async () => {
    if (!window.confirm("Remettre à zéro les compteurs de commandes, d’historique, de statistiques et de portefeuilles ? Les anciennes commandes et leurs écritures seront conservées dans les archives.")) return;
    setResetBusy(true);
    try {
      const result = await resetCounters({ data: { code } });
      setResetAt(result.resetAt);
      toast.success("Compteurs remis à zéro. L’historique précédent est conservé dans les archives.");
      void refreshAfterCounterReset().catch(() => toast.error("Compteurs remis à zéro, mais certaines données affichées n’ont pas pu être actualisées."));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Remise à zéro impossible");
    } finally {
      setResetBusy(false);
    }
  };
  return (
    <>
      <ManagementMenuGrid>
      {canManageShare && (
        <Card title="Partage des frais de livraison" managementTone="payments" leading={<Wallet aria-hidden="true" className="size-4" />}>
          <p className="text-sm">Choisissez la part des frais versée au livreur. Le reste revient à VIVIS.</p>
          <input aria-label="Part du livreur sur les frais de livraison" type="range" min={0} max={100} step={1} value={driverSharePercent}
            onChange={(e) => { setDriverSharePercent(Number(e.target.value)); setDirty(true); }}
            className="mt-3 w-full accent-[var(--primary)]" />
          <div className="flex justify-between text-sm font-semibold">
            <span>Livreur {driverSharePercent}%</span><span>VIVIS {100 - driverSharePercent}%</span>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Repas, colis et catalogue : sur 2 000 F, livreur {fcfa(normalExample.driver)} · VIVIS {fcfa(normalExample.vivis)}.
            Pour les bons, le distributeur conserve 10 % avant le partage du solde : livreur {fcfa(ex.driver)} · VIVIS {fcfa(ex.vivis)}.
          </p>
          {shareError && <p role="alert" className="mt-2 text-sm text-destructive">{shareError}</p>}
          {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
          <Button className="mt-3 w-full" disabled={saving || !dirty} onClick={() => void submit()}>
            {saving ? "Enregistrement…" : "Enregistrer la répartition"}
          </Button>
        </Card>
      )}
      {canManageShare && (
        <Card title="Paramètres avancés · Remise à zéro" managementTone="settings" leading={<Settings aria-hidden="true" className="size-4" />}>
          <p className="text-sm">Les compteurs repartent à zéro à partir de maintenant. Les commandes, paiements et écritures antérieurs restent conservés dans les archives.</p>
          <p className="mt-2 text-xs text-muted-foreground">{resetAt ? `Dernière remise à zéro : ${new Date(resetAt).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}` : "Aucune remise à zéro enregistrée."}</p>
          {resetSetupError && <p role="alert" className="mt-2 text-sm text-destructive">{resetSetupError}</p>}
          <Button className="mt-3 w-full" variant="outline" disabled={resetBusy || Boolean(resetSetupError)} onClick={() => void submitCounterReset()}>
            {resetBusy ? "Remise à zéro…" : "Remettre les compteurs à zéro"}
          </Button>
        </Card>
      )}
      <Card title="Paliers de frais de livraison" managementTone="payments" leading={<Receipt aria-hidden="true" className="size-4" />}>
        {store.tiers.map((t, i) => (
          <div key={i} className="flex items-center justify-between py-1.5 text-sm">
            <span>{t.max === Infinity ? `> ${fcfa(store.tiers[i - 1]?.max ?? 0)}` : `≤ ${fcfa(t.max)}`}</span>
            <input type="number" value={t.fee} onChange={(e) => store.setTiers((ts) => ts.map((x, j) => (j === i ? { ...x, fee: +e.target.value } : x)))}
              className="w-24 rounded-xl border bg-muted px-2 py-1 text-right" />
          </div>
        ))}
      </Card>
      </ManagementMenuGrid>
    </>
  );
}

type Session = { code: string; refresh: () => Promise<void> | void };

function Courses({ store, session, todayEarnings, todayDelivered, ratingSummary, onOpenItinerary }: {
  store: Store;
  session: Session;
  todayEarnings: number;
  todayDelivered: number | null;
  ratingSummary: Awaited<ReturnType<typeof getDriverRatingSummary>> | null;
  onOpenItinerary: () => void;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [expandedList, setExpandedList] = useState<"new" | "mine">("new");
  const [busy, setBusy] = useState<string | null>(null);
  const [pickupBusy, setPickupBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const accept = useServerFn(acceptOrder);
  const confirmPickupStep = useServerFn(confirmRestaurantDeliveryStep);
  const open = store.orders.find((o) => o.id === openId);
  if (open) return <Delivery key={open.id} order={open} store={store} session={session} back={() => setOpenId(null)} />;
  const fresh = store.orders.filter((o) => o.status === "en_attente");
  const mine = store.orders.filter((o) => o.driverCode === session.code && o.status !== "annulee");
  const activeCourse = mine
    .filter((order) => order.status === "en_livraison" && order.rawStatus !== "livree" && order.restaurantStatus !== "livree")
    .sort((left, right) => (left.acceptedAt ?? left.adminAssignedAt ?? "").localeCompare(right.acceptedAt ?? right.adminAssignedAt ?? ""))[0];
  const activeCourseGain = activeCourse
    ? activeCourse.driverEarning ?? splitOrderFee(amounts(activeCourse, store.tiers, store.products).fee, store.driverShare, activeCourse.kind).driver
    : 0;
  const take = async (o: Order) => {
    if (!o.dbId) return;
    setBusy(o.id); setMsg("");
    try { const r = await accept({ data: { code: session.code, id: o.dbId } }); setMsg(r.ok ? `Commande ${o.id} acceptée` : "Déjà prise par un autre livreur"); await session.refresh(); }
    catch { setMsg("Erreur, réessayez."); } finally { setBusy(null); }
  };
  const confirmPickup = async () => {
    if (!activeCourse?.dbId || pickupBusy) return;
    setPickupBusy(true);
    try {
      await confirmPickupStep({ data: { code: session.code, orderId: activeCourse.dbId, action: "retiree" } });
      await session.refresh();
      toast.success("Récupération confirmée");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Confirmation impossible");
    } finally { setPickupBusy(false); }
  };
  return (
    <div className="space-y-4">
      <section aria-label="Activité du jour" className="grid grid-cols-3 gap-2 sm:gap-3">
        <div className="min-w-0 rounded-2xl border bg-card px-2.5 py-3 shadow-sm sm:px-3">
          <Wallet className="mb-2 size-4 text-primary" aria-hidden="true" />
          <p className="text-[10px] font-medium leading-tight text-muted-foreground sm:text-xs">Gains du jour</p>
          <p className="mt-1 truncate text-sm font-extrabold tabular-nums sm:text-base">{fcfa(todayEarnings)}</p>
        </div>
        <div className="min-w-0 rounded-2xl border bg-card px-2.5 py-3 shadow-sm sm:px-3">
          <Truck className="mb-2 size-4 text-primary" aria-hidden="true" />
          <p className="text-[10px] font-medium leading-tight text-muted-foreground sm:text-xs">Courses livrées</p>
          <p className="mt-1 truncate text-sm font-extrabold tabular-nums sm:text-base">{todayDelivered ?? "…"}</p>
        </div>
        <div className="min-w-0 rounded-2xl border bg-card px-2.5 py-3 shadow-sm sm:px-3">
          <Star className="mb-2 size-4 text-primary" aria-hidden="true" />
          <p className="text-[10px] font-medium leading-tight text-muted-foreground sm:text-xs">Note livreur</p>
          <p className="mt-1 truncate text-sm font-extrabold tabular-nums sm:text-base">{ratingSummary === null ? "…" : ratingSummary.averageRating == null ? "Aucune note" : `★ ${ratingSummary.averageRating.toFixed(1)}`}</p>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-2.5" role="group" aria-label="Afficher les courses">
        <button
          type="button"
          aria-expanded={expandedList === "new"}
          aria-controls="driver-new-courses-panel"
          onClick={() => setExpandedList("new")}
          className={`flex min-h-14 min-w-0 items-center gap-2.5 rounded-full border px-3 py-2.5 text-left text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E05333] ${expandedList === "new" ? "border-[#E05333]/40 bg-[#E05333]/10 text-foreground" : "bg-card text-muted-foreground hover:bg-muted"}`}
        >
          <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-[#E05333] ring-[3px] ring-[#E05333]/20" />
          <span className="min-w-0 flex-1 leading-tight">Nouvelles commandes</span>
          <span className={`inline-flex min-w-6 shrink-0 items-center justify-center rounded-full px-1.5 py-0.5 text-xs font-extrabold ${fresh.length ? "bg-[#E05333] text-white motion-safe:animate-pulse" : "bg-muted text-muted-foreground"}`}>{fresh.length}</span>
        </button>
        <button
          type="button"
          aria-expanded={expandedList === "mine"}
          aria-controls="driver-my-courses-panel"
          onClick={() => setExpandedList("mine")}
          className={`flex min-h-14 min-w-0 items-center gap-2.5 rounded-full border px-3 py-2.5 text-left text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22A055] ${expandedList === "mine" ? "border-[#22A055]/40 bg-[#22A055]/10 text-foreground" : "bg-card text-muted-foreground hover:bg-muted"}`}
        >
          <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-[#22A055] ring-[3px] ring-[#22A055]/20" />
          <span className="min-w-0 flex-1 leading-tight">Mes courses</span>
          <span className={`inline-flex min-w-6 shrink-0 items-center justify-center rounded-full px-1.5 py-0.5 text-xs font-extrabold ${mine.length ? "bg-[#22A055] text-white" : "bg-muted text-muted-foreground"}`}>{mine.length}</span>
        </button>
      </div>

      {activeCourse && (
        <section aria-label="Course active" className="rounded-3xl border border-primary/25 bg-card p-4 shadow-soft">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-primary">Course en cours</p>
              <h2 className="mt-1 truncate text-base font-bold">{activeCourse.restaurantName || activeCourse.pickupAddress || "Point de retrait"}</h2>
            </div>
            <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">Gain · {fcfa(activeCourseGain)}</span>
          </div>
          <p className="mt-2 flex items-start gap-1.5 text-sm text-muted-foreground">
            <MapPin className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            <span className="min-w-0">Livraison : {[activeCourse.deliveryAddressLabel, activeCourse.deliveryQuartier, activeCourse.deliveryLandmark].filter(Boolean).join(" · ") || activeCourse.address?.trim() || "Adresse enregistrée"}</span>
          </p>
          <p className="mt-1 text-xs text-muted-foreground">Commande {activeCourse.id}{activeCourse.client ? ` · ${activeCourse.client}` : ""}</p>
          <button type="button" onClick={onOpenItinerary} className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground shadow-sm transition hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:w-auto">
            <MapPin className="size-4" aria-hidden="true" />Voir l’itinéraire
          </button>
          {activeCourse.kind === "restaurant" && activeCourse.restaurantStatus === "chauffeur_assigne" && activeCourse.readyAt && <>
            <PickupWaitTimer readyAt={activeCourse.readyAt} pickedUpAt={activeCourse.pickedUpAt} orderId={activeCourse.dbId} reference={activeCourse.id} audience="driver" />
            {!activeCourse.pickedUpAt && <Button disabled={pickupBusy} onClick={() => void confirmPickup()} className="mt-2 min-h-12 w-full sm:w-auto">{pickupBusy ? "Confirmation…" : "Confirmer la récupération"}</Button>}
          </>}
          <OrderGpsMap order={activeCourse} forDriver />
        </section>
      )}

      <div id="driver-new-courses-panel" hidden={expandedList !== "new"}>
      <Card expanded title={`Nouvelles commandes (${fresh.length})`}>
        <p className="-mt-2 mb-3 text-xs text-muted-foreground">Repas, colis et provisions · gains affichés avant acceptation</p>
        {fresh.length === 0 && <p className="text-sm text-muted-foreground">Aucune commande en attente.</p>}
        {fresh.map((o) => { const a = amounts(o, store.tiers, store.products); const g = a.goods; const s = splitOrderFee(a.fee, store.driverShare, o.kind); return (
          <div key={o.id} className="mb-2 rounded-2xl bg-muted p-3">
            <div className="flex justify-between font-semibold"><span>{o.client}</span><span>{fcfa(g)}</span></div>
            <p className="mt-1 text-xs text-muted-foreground">{o.description ?? o.lines.map((l) => `${l.qty}× ${store.products.find((p) => p.id === l.productId)?.name}`).join(", ")}{o.description ? ` · Livraison ${fcfa(a.fee)}` : ""}</p>
            {o.sourceType === "external_api" && <p className="mt-1 inline-flex max-w-full truncate rounded-full bg-violet-500/10 px-2 py-1 text-[10px] font-semibold text-violet-700 dark:text-violet-300">API externe · {o.externalOrderRef}</p>}
            <Where o={o} />
            <div className="mt-2 flex items-center justify-between">
              <span className="text-sm">Gain : <b className="text-success">{fcfa(s.driver)}</b></span>
              <button disabled={busy === o.id} onClick={() => take(o)} className="rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground disabled:opacity-60">{busy === o.id ? "…" : "Accepter"}</button>
            </div>
          </div>); })}
        {msg && <p className="mt-2 text-sm font-semibold text-primary">{msg}</p>}
      </Card>
      </div>
      <div id="driver-my-courses-panel" hidden={expandedList !== "mine"}>
      <Card expanded title={`Mes courses (${mine.length})`}>
          {mine.length === 0 && <p className="text-sm text-muted-foreground">Acceptez une commande pour commencer.</p>}
          {mine.map((o) => (
            <button key={o.id} onClick={() => setOpenId(o.id)} className="mb-2 w-full rounded-2xl bg-muted p-3 text-left">
              <div className="flex justify-between font-semibold"><span>{o.client}</span><span>{fcfa(amounts(o, store.tiers, store.products).goods)}</span></div>
              {o.description && <p className="text-xs text-muted-foreground">{o.description}</p>}
              {o.sourceType === "external_api" && <p className="mt-1 inline-flex max-w-full truncate rounded-full bg-violet-500/10 px-2 py-1 text-[10px] font-semibold text-violet-700 dark:text-violet-300">API externe · {o.externalOrderRef}</p>}
              <div className="mt-1.5 flex items-center gap-2 text-xs"><Status s={o.status} />{o.mode === "bloquee" ? <Lock className="size-3.5" /> : <Pencil className="size-3.5" />}{o.mode === "bloquee" ? "Facture bloquée" : "Facture modifiable"}</div>
              {o.kind === "restaurant" && o.restaurantStatus === "chauffeur_assigne" && <PickupWaitTimer readyAt={o.readyAt} pickedUpAt={o.pickedUpAt} orderId={o.dbId} reference={o.id} audience="driver" />}
            </button>
          ))}
      </Card>
      </div>
    </div>
  );
}

function amounts(o: Order, tiers: Tier[], products: Product[]) {
  if (o.description) return { goods: o.goods ?? 0, fee: o.fee ?? 0 };
  const goods = o.goods ?? orderTotal(o.lines, products);
  return { goods, fee: deliveryFee(goods, tiers) };
}

function Where({ o }: { o: Order }) {
  if (!o.address && !o.pickupAddress && o.lat == null && !o.deliveryContact && !o.deliveryAddressLabel && !o.deliveryQuartier && !o.deliveryLandmark && !o.pickupScheduledAt && !o.parcelDirection) return null;
  return (
    <div className="mt-2 space-y-1.5 text-xs">
      {o.kind === "colis" && (o.parcelDirection || o.pickupScheduledAt) && <p className="flex items-start gap-1 font-medium text-primary"><Clock3 aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" /><span><b>{o.parcelDirection === "receive" ? "Me faire livrer" : "Envoi de colis"}</b>{o.pickupScheduledAt ? ` · Ramassage prévu le ${new Date(o.pickupScheduledAt).toLocaleString("fr-CI", { timeZone: "Africa/Abidjan", dateStyle: "medium", timeStyle: "short" })}` : " · Dès que possible"}</span></p>}
      {o.pickupAddress && <p className="flex items-start gap-1"><MapPin className="mt-0.5 size-3.5 shrink-0" /><span><b>Ramassage :</b> {o.pickupAddress}{o.pickupContact ? ` · ${o.pickupContact}` : ""}</span></p>}
      {o.address && <p className="flex items-start gap-1"><MapPin className="mt-0.5 size-3.5 shrink-0" /><span><b>Livraison :</b> {([o.deliveryAddressLabel, o.deliveryQuartier, o.deliveryLandmark].filter(Boolean).join(" · ") || o.address)}{o.deliveryContact && o.kind !== "repas" ? ` · ${o.deliveryContact}` : ""}</span></p>}
      {o.kind === "repas" && o.deliveryContact && <a href={`tel:${o.deliveryContact.replace(/\s/g, "")}`} className="flex items-center gap-1 font-semibold text-primary">📞 Client : {o.deliveryContact}</a>}
      {o.lat != null && o.lng != null && (
        <a href={`https://www.google.com/maps/search/?api=1&query=${o.lat},${o.lng}`} target="_blank" rel="noreferrer" className="flex items-center gap-1 font-semibold text-primary"><Navigation className="size-3.5" />Ouvrir la position de livraison</a>
      )}
    </div>
  );
}

function Delivery({ order, store, session, back }: { order: Order; store: Store; session: Session; back: () => void }) {
  const pay = useServerFn(markPaid);
  const confirmStep = useServerFn(confirmRestaurantDeliveryStep);
  const confirmParcelStep = useServerFn(confirmParcelDeliveryStep);
  const [lines, setLines] = useState(order.lines);
  const [paymentReference, setPaymentReference] = useState("");
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [paymentMethodChoice, setPaymentMethodChoice] = useState<PaymentMethod>(
    order.paymentMethod === "wave" || order.paymentMethod === "especes" ? order.paymentMethod : "especes",
  );
  const [stepBusy, setStepBusy] = useState(false);
  const goods = order.description ? order.goods ?? 0 : orderTotal(lines, store.products);
  const fee = order.description ? order.fee ?? 0 : deliveryFee(goods, store.tiers);
  const currentSplit = splitOrderFee(fee, store.driverShare, order.kind);
  const s = order.status === "payee" && order.driverEarning != null
    ? {
        driver: order.driverEarning,
        vivis: order.vivisDeliveryEarning ?? 0,
        distributor: order.distributorEarning ?? 0,
      }
    : currentSplit;
  const editable = order.mode === "modifiable" && order.status !== "payee";
  const restaurantOrder = order.kind === "restaurant";
  const parcelOrder = order.kind === "colis";
  const directPaymentAtRestaurant = restaurantOrder
    && order.paymentMode === "prepayes"
    && order.paymentMethod != null;
  const deliveryPaymentMethod = order.paymentMethod === "wave" || order.paymentMethod === "especes"
    ? order.paymentMethod
    : paymentMethodChoice;
  const runRestaurantStep = async (action: "retiree" | "livree") => {
    if (!order.dbId) return;
    setStepBusy(true);
    try {
      await confirmStep({ data: {
        code: session.code,
        orderId: order.dbId,
        action,
      } });
      await session.refresh();
      toast.success(action === "retiree" ? "Retrait confirmé" : "Livraison confirmée");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Confirmation impossible");
    } finally { setStepBusy(false); }
  };
  const runParcelStep = async (action: "retiree" | "livree") => {
    if (!order.dbId) return;
    setStepBusy(true);
    try {
      await confirmParcelStep({ data: { code: session.code, orderId: order.dbId, action } });
      await session.refresh();
      toast.success(action === "retiree" ? "Ramassage confirmé" : "Livraison du colis confirmée");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Confirmation impossible");
    } finally { setStepBusy(false); }
  };
  const deliveryStepCard = restaurantOrder && order.restaurantStatus === "chauffeur_assigne" ? (
    <Card expanded title="Retrait au restaurant">
      <PickupWaitTimer readyAt={order.readyAt} pickedUpAt={order.pickedUpAt} orderId={order.dbId} reference={order.id} audience="driver" />
      <p className="mb-3 text-sm">Confirmez le retrait de la commande avant de partir.</p>
      <Button disabled={stepBusy} onClick={() => runRestaurantStep("retiree")} className="w-full">
        {stepBusy ? "Confirmation…" : "Confirmer la récupération"}
      </Button>
    </Card>
  ) : restaurantOrder && order.restaurantStatus === "retiree" ? (
    <Card expanded title="Confirmer la livraison">
      <p className="mb-3 text-sm">Confirmez la remise de la commande au client.</p>
      <Button disabled={stepBusy} onClick={() => runRestaurantStep("livree")} className="w-full">
        {stepBusy ? "Confirmation…" : "Confirmer la livraison"}
      </Button>
    </Card>
  ) : parcelOrder && order.rawStatus === "acceptee" ? (
    <Card expanded title="Ramassage du colis">
      <p className="mb-3 text-sm">Confirmez la prise en charge du colis au point de ramassage.</p>
      <Button disabled={stepBusy} onClick={() => runParcelStep("retiree")} className="w-full">
        {stepBusy ? "Confirmation…" : "Confirmer le ramassage"}
      </Button>
    </Card>
  ) : parcelOrder && order.rawStatus === "retiree" ? (
    <Card expanded title="Remise au destinataire">
      <p className="mb-3 text-sm">Confirmez la remise du colis au destinataire avant d’enregistrer le paiement.</p>
      <Button disabled={stepBusy} onClick={() => runParcelStep("livree")} className="w-full">
        {stepBusy ? "Confirmation…" : "Confirmer la livraison"}
      </Button>
    </Card>
  ) : null;
  return (
    <>
      {deliveryStepCard && <div className="sticky top-[calc(env(safe-area-inset-top)+0.5rem)] z-30 -mx-1 rounded-3xl bg-background/90 p-1 backdrop-blur">
        {deliveryStepCard}
      </div>}
      <button onClick={back} className="text-sm font-semibold text-primary">← Retour</button>
      <Card title={`Facture ${order.id}`}>
        {order.description && <p className="font-semibold">{order.description}</p>}
        <Where o={order} />
        {lines.map((l, i) => { const p = store.products.find((x) => x.id === l.productId); if (!p) return null; return (
          <div key={l.productId} className="flex items-center justify-between py-1.5 text-sm">
            <span>{p.name}</span>
            <div className="flex items-center gap-2">
              {editable && <button onClick={() => setLines((ls) => ls.map((x, j) => (j === i ? { ...x, qty: Math.max(0, x.qty - 1) } : x)))} className="size-7 rounded-full bg-muted font-bold">−</button>}
              <span className="w-6 text-center font-bold">{l.qty}</span>
              {editable && <button onClick={() => setLines((ls) => ls.map((x, j) => (j === i ? { ...x, qty: x.qty + 1 } : x)))} className="size-7 rounded-full bg-primary font-bold text-primary-foreground">+</button>}
            </div>
          </div>); })}
        <div className="mt-3 space-y-1 border-t pt-3 text-sm">
          <div className="flex justify-between"><span>Marchandises</span><b>{fcfa(goods)}</b></div>
          <div className="flex justify-between"><span>Livraison</span><b>{fcfa(fee)}</b></div>
          <div className="flex justify-between text-lg"><span className="font-bold">Total</span><b>{fcfa(goods + fee)}</b></div>
          {restaurantOrder && paymentDescription(order.paymentMode, order.paymentMethod) && (
            <p className="text-xs font-semibold">Mode de paiement choisi : {paymentDescription(order.paymentMode, order.paymentMethod)}</p>
          )}
          <p className="text-xs text-muted-foreground">Votre gain : {fcfa(s.driver)} · VIVIS {fcfa(s.vivis)} · distributeur {fcfa(s.distributor)}</p>
        </div>
      </Card>
      <DriverGpsControl order={order} session={session} />
      {order.status === "payee" ? (
        <Card>
          <p className="flex items-center gap-2 font-bold text-success"><CheckCircle2 /> Paiement enregistré à {order.paidAt} · portefeuilles crédités</p>
          {restaurantOrder && <p className="mt-2 text-sm">Livreur : {fcfa(s.driver)} · Restaurant : {fcfa(order.restaurantNet ?? 0)} · VIVIS : {fcfa(s.vivis + (order.restaurantCommission ?? 0))}</p>}
        </Card>
      ) : restaurantOrder && order.restaurantStatus !== "livree" ? null
      : parcelOrder && order.rawStatus !== "livree" ? null : directPaymentAtRestaurant ? (
        <Card title="Paiement déjà effectué au restaurant">
          <p className="text-sm">Le restaurant a confirmé le paiement. Aucun paiement ne doit être encaissé à la livraison.</p>
        </Card>
      ) : (
        <Card>
          <p className="font-bold">Confirmer le paiement reçu</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {restaurantOrder ? "Choisissez le moyen utilisé par le client et confirmez après réception." : parcelOrder ? "Le destinataire paie à la livraison. Choisissez le moyen reçu et confirmez l’encaissement." : "Vérifiez le transfert Wave ou l'encaissement en espèces avant de confirmer."}
          </p>
          {(restaurantOrder || parcelOrder) && (
            <>
              {!order.paymentMethod && (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {(["especes", "wave"] as const).map((method) => (
                    <button key={method} type="button" aria-pressed={paymentMethodChoice === method}
                      onClick={() => setPaymentMethodChoice(method)}
                      className={`rounded-xl border px-3 py-2.5 text-sm font-semibold ${paymentMethodChoice === method ? "border-primary bg-primary/10 text-primary" : "bg-muted"}`}>
                      {PAYMENT_METHOD_LABELS[method]}
                    </button>
                  ))}
                </div>
              )}
              {deliveryPaymentMethod === "wave" ? (
                <>
                  <p className="mt-3 text-sm">{parcelOrder ? "Le destinataire remet" : "Le client règle"} le total exact de <b>{fcfa(goods + fee)}</b> par Wave.</p>
                  {restaurantOrder && <img src="/wave-qr.png" alt="QR code Wave VIVIS pour régler la commande" width={280} height={280} className="mx-auto my-3 aspect-square w-56 rounded-xl border bg-white object-contain p-2" />}
                  <label htmlFor="delivery-wave-reference" className="mt-2 block text-xs font-semibold">Référence Wave (facultative)</label>
                  <input id="delivery-wave-reference" value={paymentReference} onChange={(e) => setPaymentReference(e.target.value)} maxLength={100}
                    placeholder="Ajouter une référence si disponible" className="mt-1 w-full rounded-xl border bg-muted px-3 py-2.5" />
                </>
              ) : (
                <p className="mt-3 rounded-xl bg-muted p-3 text-sm">Confirmez après avoir reçu <b>{fcfa(goods + fee)}</b> en espèces.</p>
              )}
            </>
          )}
          <Button disabled={paymentBusy}
            onClick={async () => {
              if (!order.dbId) return;
              setPaymentBusy(true);
              try {
                const payment = await pay({ data: {
                  code: session.code,
                  id: order.dbId,
                  ...((restaurantOrder || parcelOrder) ? { paymentMethod: deliveryPaymentMethod as "especes" | "wave" } : {}),
                  ...((restaurantOrder || parcelOrder) && deliveryPaymentMethod === "wave" && paymentReference.trim()
                    ? { paymentReference: paymentReference.trim() }
                    : {}),
                } });
                if (!payment.ok) throw new Error("La commande a changé. Actualisez-la avant de confirmer le paiement.");
                store.confirmWave({
                  ...order,
                  lines,
                  ...(payment.paidAt ? { paidAt: payment.paidAt } : {}),
                  ...(payment.driverEarning !== undefined ? { driverEarning: payment.driverEarning } : {}),
                  ...(payment.vivisDeliveryEarning !== undefined ? { vivisDeliveryEarning: payment.vivisDeliveryEarning } : {}),
                  ...(payment.distributorEarning !== undefined ? { distributorEarning: payment.distributorEarning } : {}),
                  ...(payment.driverSharePercent !== undefined ? { driverSharePercent: payment.driverSharePercent } : {}),
                  ...((restaurantOrder || parcelOrder)
                    ? {
                        ...(restaurantOrder ? {
                          restaurantCommission: payment.restaurantCommission ?? order.restaurantCommission,
                          restaurantNet: payment.restaurantNet ?? order.restaurantNet,
                        } : {}),
                        paymentMethod: deliveryPaymentMethod,
                        paymentReference: deliveryPaymentMethod === "wave" && paymentReference.trim() ? paymentReference.trim() : null,
                        paymentStatus: "payes",
                      }
                    : {}),
                });
                await session.refresh();
              } catch (error) {
                toast.error(error instanceof Error ? error.message : "Paiement non enregistré");
              } finally {
                setPaymentBusy(false);
              }
            }} className="mt-3 w-full bg-success text-success-foreground">
            {paymentBusy ? "Enregistrement…" : "Confirmer le paiement reçu"}
          </Button>
        </Card>
      )}
    </>
  );
}

function RateOrder({ o, session }: { o: Order; session: Session }) {
  const rate = useServerFn(rateOrder);
  const [stars, setStars] = useState(0); const [text, setText] = useState(""); const [busy, setBusy] = useState(false);
  const deliveredRestaurant = o.kind === "restaurant" && o.restaurantStatus === "livree";
  if ((!deliveredRestaurant && (o.kind === "restaurant" || o.status !== "payee")) || !o.dbId) return null;
  if (o.rating) return <p className="mt-1 text-xs">Votre avis : <span className="text-primary">{"★".repeat(o.rating)}</span><span className="text-muted-foreground">{"★".repeat(5 - o.rating)}</span>{o.review ? ` · « ${o.review} »` : ""}</p>;
  const send = async () => {
    setBusy(true);
    try { await rate({ data: { code: session.code, id: o.dbId!, rating: stars, review: text.trim() } }); toast.success("Merci pour votre avis !"); await session.refresh(); }
    catch { toast.error("Erreur, réessayez."); } finally { setBusy(false); }
  };
  return (
    <div className="mt-2 rounded-xl bg-muted p-2.5">
      <p className="text-xs font-semibold">{o.driver ? `Notez le livreur ${o.driver}` : "Notez la livraison"}</p>
        <div className="flex gap-1">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" aria-label={`${n} étoile${n > 1 ? "s" : ""}`} aria-pressed={stars === n} onClick={() => setStars(n)} className={`text-2xl ${n <= stars ? "text-primary" : "text-muted-foreground/40"}`}>★</button>)}</div>
      {stars > 0 && <>
        <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={500} rows={2} placeholder="Votre commentaire (facultatif)" className="mt-1 w-full rounded-lg border bg-card px-2 py-1.5 text-xs" />
        <button disabled={busy} onClick={send} className="mt-1 w-full rounded-lg bg-primary py-2 text-xs font-bold text-primary-foreground disabled:opacity-60">{busy ? "…" : "Envoyer mon avis"}</button>
      </>}
    </div>
  );
}

function RateRestaurantOrder({ o, session }: { o: Order; session: Session }) {
  const rate = useServerFn(rateRestaurantOrder);
  const savedReviews = o.restaurantReviews ?? [];
  const savedRestaurant = savedReviews.find((item) => item.dishId === null);
  const dishes = [...(o.restaurantItems ?? []).reduce((byId, item) => {
    const existing = byId.get(item.dishId);
    byId.set(item.dishId, existing
      ? { ...existing, quantity: existing.quantity + item.quantity }
      : { ...item });
    return byId;
  }, new Map<string, { dishId: string; name: string; quantity: number }>()).values()];
  const initialDishRatings = new Map(savedReviews.filter((item) => item.dishId !== null).map((item) => [item.dishId!, item]));
  const initiallyComplete = Boolean(savedRestaurant) && dishes.every((dish) => initialDishRatings.has(dish.dishId));
  const [restaurantStars, setRestaurantStars] = useState(0);
  const [restaurantComment, setRestaurantComment] = useState("");
  const [dishStars, setDishStars] = useState<Record<string, number>>({});
  const [dishComments, setDishComments] = useState<Record<string, string>>({});
  const [dishTags, setDishTags] = useState<Record<string, string[]>>({});
  const [restaurantSaved, setRestaurantSaved] = useState(!!savedRestaurant);
  const [restaurantReview, setRestaurantReview] = useState(savedRestaurant);
  const [savedDishRatings, setSavedDishRatings] = useState(initialDishRatings);
  const [savedDishIds, setSavedDishIds] = useState(() => new Set(initialDishRatings.keys()));
  const [detailsOpen, setDetailsOpen] = useState(!initiallyComplete);
  const [busy, setBusy] = useState(false);
  const lastServerReviewSignature = useRef(JSON.stringify({ reviews: savedReviews, dishes: dishes.map((dish) => dish.dishId) }));
  useEffect(() => {
    const signature = JSON.stringify({ reviews: savedReviews, dishes: dishes.map((dish) => dish.dishId) });
    if (signature === lastServerReviewSignature.current) return;
    lastServerReviewSignature.current = signature;
    const latestRestaurant = savedReviews.find((item) => item.dishId === null);
    const latestDishRatings = new Map(savedReviews.filter((item) => item.dishId !== null).map((item) => [item.dishId!, item]));
    const latestComplete = Boolean(latestRestaurant) && dishes.every((dish) => latestDishRatings.has(dish.dishId));
    setRestaurantSaved(Boolean(latestRestaurant));
    setRestaurantReview(latestRestaurant);
    setSavedDishRatings(latestDishRatings);
    setSavedDishIds(new Set(latestDishRatings.keys()));
    setDetailsOpen(!latestComplete);
  }, [dishes, savedReviews]);
  if (o.restaurantStatus !== "livree" || o.kind !== "restaurant" || !o.dbId || !o.restaurantId || dishes.length === 0) return null;
  const reviewForDish = (dishId: string) => [
    ...(dishTags[dishId] ?? []),
    (dishComments[dishId] ?? "").trim(),
  ].filter(Boolean).join(" · ").slice(0, 500);
  const send = async () => {
    const selectedDishes = dishes.filter((dish) => !savedDishIds.has(dish.dishId) && (dishStars[dish.dishId] ?? 0) > 0);
    const selectedRestaurantRating = !restaurantSaved ? restaurantStars : 0;
    if (!selectedRestaurantRating && selectedDishes.length === 0) return;
    setBusy(true);
    try {
      const result = await rate({ data: {
        code: session.code,
        orderId: o.dbId,
        ...(!selectedRestaurantRating ? {} : { restaurantRating: selectedRestaurantRating, restaurantReview: restaurantComment.trim() }),
        dishes: selectedDishes.map((dish) => ({
          dishId: dish.dishId,
          rating: dishStars[dish.dishId],
          review: reviewForDish(dish.dishId),
        })),
      } });
      if (result.restaurantSaved) {
        setRestaurantSaved(true);
        setRestaurantReview({ dishId: null, rating: selectedRestaurantRating, review: restaurantComment.trim() || null });
      }
      if (result.dishesSaved.length) {
        setSavedDishIds((current) => new Set([...current, ...result.dishesSaved]));
        setSavedDishRatings((current) => {
          const next = new Map(current);
          for (const dish of selectedDishes) next.set(dish.dishId, {
            dishId: dish.dishId,
            rating: dishStars[dish.dishId] ?? 0,
            review: reviewForDish(dish.dishId) || null,
          });
          return next;
        });
      }
      const nextSavedDishIds = new Set([...savedDishIds, ...result.dishesSaved]);
      setDetailsOpen(!(restaurantSaved || result.restaurantSaved) || !dishes.every((dish) => nextSavedDishIds.has(dish.dishId)));
      toast.success("Merci, vos notes ont été enregistrées !");
      window.dispatchEvent(new CustomEvent("vivis:restaurant-dish-stats-updated", { detail: { restaurantId: o.restaurantId } }));
      await session.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Impossible d’enregistrer vos notes");
    } finally {
      setBusy(false);
    }
  };
  const stars = (value: number, onChange: (rating: number) => void, label: string) => (
    <div className="flex gap-1" role="group" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" aria-label={`${n} étoile${n > 1 ? "s" : ""}`} aria-pressed={n === value}
        onClick={() => onChange(n)} className={`text-xl ${n <= value ? "text-primary" : "text-muted-foreground/40"}`}>★</button>)}
    </div>
  );
  const input = "mt-1 w-full rounded-lg border bg-card px-2 py-1.5 text-xs";
  const allRatingsSaved = restaurantSaved && dishes.every((dish) => savedDishIds.has(dish.dishId));
  const savedRatingValues = [restaurantReview?.rating, ...dishes.map((dish) => savedDishRatings.get(dish.dishId)?.rating)]
    .filter((rating): rating is number => typeof rating === "number");
  const averageRating = savedRatingValues.length
    ? Math.round(savedRatingValues.reduce((total, rating) => total + rating, 0) / savedRatingValues.length)
    : 0;
  return (
    <section className="mt-2 space-y-2 rounded-xl bg-muted p-2.5" aria-label="Noter le restaurant et les plats">
      <button
        type="button"
        aria-expanded={detailsOpen}
        onClick={() => setDetailsOpen((open) => !open)}
        className="flex min-h-10 w-full items-center justify-between gap-3 rounded-lg px-2 py-1 text-left text-xs font-semibold text-foreground transition-colors hover:bg-card/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
          {allRatingsSaved ? <>
            <span>Votre avis :</span>
            <span className="text-primary" aria-label={`Note moyenne ${averageRating} sur 5`}>{"★".repeat(averageRating)}{"☆".repeat(5 - averageRating)}</span>
            <span className="text-muted-foreground">· {detailsOpen ? "Masquer le détail" : "Voir le détail"}</span>
          </> : <>
            <span>Évaluer ce repas</span>
            <span className="text-muted-foreground">· {detailsOpen ? "Masquer les notations" : "Continuer la notation"}</span>
          </>}
        </span>
        <ChevronDown aria-hidden="true" className={`size-4 shrink-0 text-muted-foreground transition-transform ${detailsOpen ? "rotate-180" : ""}`} />
      </button>
      {detailsOpen && <div className="space-y-2">
      <div className="rounded-lg bg-card/70 p-2">
        <p className="text-xs font-semibold">Notez le restaurant</p>
        {restaurantReview
          ? <p className="text-xs text-muted-foreground">Votre note : <span className="text-primary">{"★".repeat(restaurantReview.rating)}{"☆".repeat(5 - restaurantReview.rating)}</span>{restaurantReview.review ? ` · « ${restaurantReview.review} »` : ""}</p>
          : restaurantSaved
            ? <p className="text-xs text-muted-foreground">Votre note a été enregistrée.</p>
            : <>{stars(restaurantStars, setRestaurantStars, "Note du restaurant")}{restaurantStars > 0 && <textarea value={restaurantComment} onChange={(event) => setRestaurantComment(event.target.value)} maxLength={500} rows={2} placeholder="Votre commentaire (facultatif)" className={input} />}</>}
      </div>
      {dishes.map((dish) => {
        const saved = savedDishRatings.get(dish.dishId);
        const isSaved = savedDishIds.has(dish.dishId);
        const selectedTags = dishTags[dish.dishId] ?? [];
        return <div key={dish.dishId} className="rounded-lg bg-card/70 p-2">
          <p className="text-xs font-semibold">{dish.name}{dish.quantity > 1 ? ` × ${dish.quantity}` : ""}</p>
          {saved
            ? <p className="text-xs text-muted-foreground">Votre note : <span className="text-primary">{"★".repeat(saved.rating)}{"☆".repeat(5 - saved.rating)}</span>{saved.review ? ` · « ${saved.review} »` : ""}</p>
            : isSaved
              ? <p className="text-xs text-muted-foreground">Votre note a été enregistrée.</p>
               : <>{stars(dishStars[dish.dishId] ?? 0, (value) => setDishStars((current) => ({ ...current, [dish.dishId]: value })), `Note de ${dish.name}`)}
                 {(dishStars[dish.dishId] ?? 0) > 0 && <>
                   <div className="mt-2 flex flex-wrap gap-1.5" aria-label={`Avis rapides pour ${dish.name}`}>
                     {["Bien chaud", "Portion généreuse", "Très savoureux", "Trop épicé"].map((tag) => {
                       const active = selectedTags.includes(tag);
                       return <button key={tag} type="button" aria-pressed={active} onClick={() => setDishTags((current) => {
                         const tags = current[dish.dishId] ?? [];
                         return { ...current, [dish.dishId]: active ? tags.filter((item) => item !== tag) : [...tags, tag] };
                       })} className={`rounded-full border px-2 py-1 text-[10px] font-semibold transition-colors ${active ? "border-primary bg-primary/10 text-primary" : "bg-card text-muted-foreground hover:text-foreground"}`}>
                         {tag}
                       </button>;
                     })}
                   </div>
                   <textarea value={dishComments[dish.dishId] ?? ""} onChange={(event) => setDishComments((current) => ({ ...current, [dish.dishId]: event.target.value }))} maxLength={500} rows={2} placeholder="Votre commentaire (facultatif)" className={input} />
                 </>}</>}
        </div>;
      })}
      {(!restaurantSaved || dishes.some((dish) => !savedDishIds.has(dish.dishId))) && <button disabled={busy || ((restaurantSaved || !restaurantStars) && !dishes.some((dish) => !savedDishIds.has(dish.dishId) && (dishStars[dish.dishId] ?? 0) > 0))}
        onClick={() => void send()} className="w-full rounded-lg bg-primary py-2 text-xs font-bold text-primary-foreground disabled:opacity-60">{busy ? "Enregistrement…" : "Envoyer mes notes sélectionnées"}</button>}
      </div>}
    </section>
  );
}

function RestaurantReviewReminder({ orders, session }: { orders: Order[]; session: Session }) {
  const storageKey = `vivis-restaurant-review-dismissed:${session.code}`;
  const [now, setNow] = useState(0);
  const [dismissedOrderIds, setDismissedOrderIds] = useState<string[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);

  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
      setDismissedOrderIds(Array.isArray(stored) ? stored.filter((value): value is string => typeof value === "string") : []);
    } catch {
      setDismissedOrderIds([]);
    }
  }, [storageKey]);

  const dismissed = new Set(dismissedOrderIds);
  const reminderOrder = [...orders]
    .filter((order) => {
      if (!order.dbId || order.kind !== "restaurant" || order.restaurantStatus !== "livree") return false;
      if (!order.restaurantDeliveredAt || dismissed.has(order.dbId)) return false;
      const deliveredAt = Date.parse(order.restaurantDeliveredAt);
      if (!Number.isFinite(deliveredAt) || now < deliveredAt + 15 * 60_000) return false;
      const ratedDishIds = new Set((order.restaurantReviews ?? []).filter((review) => review.dishId).map((review) => review.dishId));
      return (order.restaurantItems ?? []).some((item) => !ratedDishIds.has(item.dishId));
    })
    .sort((left, right) => Date.parse(left.restaurantDeliveredAt ?? "") - Date.parse(right.restaurantDeliveredAt ?? ""))[0];

  useEffect(() => {
    if (!reminderOrder) setDialogOpen(false);
  }, [reminderOrder?.dbId]);

  if (!reminderOrder?.dbId) return null;
  const ratedDishIds = new Set((reminderOrder.restaurantReviews ?? []).filter((review) => review.dishId).map((review) => review.dishId));
  const nextDish = (reminderOrder.restaurantItems ?? []).find((item) => !ratedDishIds.has(item.dishId));
  const dismissReminder = (orderId: string) => {
    setDismissedOrderIds((current) => {
      const next = [...new Set([...current, orderId])].slice(-200);
      try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* unavailable storage */ }
      return next;
    });
    setDialogOpen(false);
  };

  return (
    <>
      <section aria-label="Invitation à noter votre commande" className="mx-4 mt-4 flex items-center justify-between gap-3 rounded-2xl border border-primary/20 bg-card p-3 shadow-sm">
        <div className="min-w-0">
          <p className="truncate text-sm font-bold">Comment était {nextDish?.name ?? "votre repas"} ?</p>
          <p className="mt-0.5 text-xs text-muted-foreground">Votre avis aide les clients à choisir.</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button type="button" onClick={() => dismissReminder(reminderOrder.dbId!)} className="rounded-lg px-2 py-2 text-xs font-semibold text-muted-foreground hover:bg-muted">Plus tard</button>
          <Button size="sm" onClick={() => setDialogOpen(true)}>Noter</Button>
        </div>
      </section>
      <Dialog open={dialogOpen} onOpenChange={(open) => {
        if (!open) dismissReminder(reminderOrder.dbId!);
        else setDialogOpen(true);
      }}>
        <DialogContent className="max-h-[92dvh] max-w-xl overflow-y-auto">
          <DialogTitle>Comment était votre repas ?</DialogTitle>
          <DialogDescription>Seul le client de cette commande livrée peut laisser un avis.</DialogDescription>
          <RateRestaurantOrder o={reminderOrder} session={session} />
        </DialogContent>
      </Dialog>
    </>
  );
}

type AdminDashboardOrder = {
  id: string;
  ref: string;
  client_name: string;
  created_at: string;
  status: string;
  kind: string;
  driver_code: string | null;
  driver_name: string | null;
  address: string | null;
  delivery_address_label: string | null;
  delivery_quartier: string | null;
  delivery_landmark: string | null;
  goods: number;
  fee: number;
  restaurant_id: string | null;
  type_commande: string;
  statut_preparation: string | null;
  source_type: string;
  external_order_ref: string | null;
  restaurant_name: string | null;
  business_category: string | null;
  business_specialty: string | null;
  categorie_restaurant: string | null;
  motif_annulation?: string | null;
  completed_at?: string | null;
  paid_at?: string | null;
  restaurant_delivered_at?: string | null;
  lat: number | null;
  lng: number | null;
  restaurant_lat?: number | null;
  restaurant_lng?: number | null;
  gps_tracking_enabled: boolean;
  driver_lat: number | null;
  driver_lng: number | null;
  driver_location_updated_at: string | null;
  gps_track: { lat: number; lng: number; captured_at: string }[];
  invoices?: OrderInvoice[];
};

function AdminOrders({
  session,
  requestedAssignmentOrderId,
  onAssignmentRequestHandled,
}: {
  session: Session;
  requestedAssignmentOrderId: string | null;
  onAssignmentRequestHandled: () => void;
}) {
  const loadCodes = useServerFn(listCodes);
  const loadActiveOrders = useServerFn(listActiveOrders);
  const loadDashboard = useServerFn(getAdminCommandDashboard);
  const loadIndicatorDetails = useServerFn(getAdminIndicatorDetails);
  const assign = useServerFn(assignOrderToDriver);
  const setGpsTracking = useServerFn(setOrderGpsTracking);
  const [drivers, setDrivers] = useState<{ code: string; name: string }[]>([]);
  const [orders, setOrders] = useState<AdminDashboardOrder[]>([]);
  const [dashboard, setDashboard] = useState<{
    todayOrderCount: number;
    onlineDriverCount: number;
    todayRevenue: number;
    completedToday: AdminDashboardOrder[];
  } | null>(null);
  const [dashboardError, setDashboardError] = useState("");
  const [indicatorOpen, setIndicatorOpen] = useState<AdminIndicatorDetails["kind"] | null>(null);
  const [indicatorDetails, setIndicatorDetails] = useState<AdminIndicatorDetails | null>(null);
  const [indicatorLoading, setIndicatorLoading] = useState(false);
  const [indicatorError, setIndicatorError] = useState("");
  const [selectedTab, setSelectedTab] = useState<"assign" | "progress" | "completed">("assign");
  const [assignmentOrderId, setAssignmentOrderId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [assigning, setAssigning] = useState<string | null>(null);
  const [driverError, setDriverError] = useState("");
  const [ordersError, setOrdersError] = useState("");
  const [loading, setLoading] = useState(true);
  const [gpsBusy, setGpsBusy] = useState<string | null>(null);
  const [driversView, setDriversView] = useState<"list" | "map">("list");

  useEffect(() => {
    let active = true;
    const refreshDrivers = () =>
      loadCodes({ data: { admin: session.code } })
        .then((codes) => {
          if (active) {
            setDrivers(
              codes
                .filter((row: any) => row.role === "livreur" && row.active && row.available)
                .map(({ code, name }: any) => ({ code, name })),
            );
            setDriverError("");
          }
        })
        .catch(() => {
          if (active) setDriverError("Impossible de charger les livreurs disponibles.");
        });
    void refreshDrivers();
    const timer = setInterval(() => void refreshDrivers(), 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [loadCodes, session.code]);
  useEffect(() => {
    let active = true;
    let refreshing = false;
    const refreshDashboard = async () => {
      if (!active || refreshing) return;
      refreshing = true;
      try {
        const data = await loadDashboard({ data: { code: session.code } });
        if (active) {
          setDashboard({
            todayOrderCount: data.todayOrderCount,
            onlineDriverCount: data.onlineDriverCount,
            todayRevenue: data.todayRevenue,
            completedToday: data.completedToday.map((order) => ({
              ...order,
              lat: null,
              lng: null,
              gps_tracking_enabled: false,
              driver_lat: null,
              driver_lng: null,
              driver_location_updated_at: null,
              gps_track: [],
            })),
          });
          setDashboardError("");
        }
      } catch {
        if (active) setDashboardError("Impossible d’actualiser les indicateurs du jour.");
      } finally {
        refreshing = false;
      }
    };
    void refreshDashboard();
    const timer = setInterval(() => void refreshDashboard(), 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [loadDashboard, session.code]);
  useEffect(() => {
    let active = true;
    let refreshing = false;
    const refresh = () => {
      if (!active || refreshing) return;
      refreshing = true;
      return loadActiveOrders({ data: { code: session.code } })
        .then((rows) => {
          if (active) {
            setOrders(rows);
            setOrdersError("");
          }
        })
        .catch(() => {
          if (active) setOrdersError("Impossible de charger les commandes en cours.");
        })
        .finally(() => {
          refreshing = false;
          if (active) setLoading(false);
        });
    };
    void refresh();
    const timer = setInterval(() => void refresh(), 2000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [loadActiveOrders, session.code]);

  useEffect(() => {
    if (!requestedAssignmentOrderId || loading || ordersError) return;
    setSelectedTab("assign");
    const order = orders.find((item) => item.id === requestedAssignmentOrderId);
    if (!order || order.status !== "nouvelle" || order.driver_code) {
      toast.info("Cette commande n’est plus disponible pour attribution.");
      onAssignmentRequestHandled();
      return;
    }
    setAssignmentOrderId(order.id);
    onAssignmentRequestHandled();
  }, [requestedAssignmentOrderId, loading, ordersError, orders, onAssignmentRequestHandled]);

  const submit = async (order: (typeof orders)[number]) => {
    if (!selected[order.id]) return;
    setAssigning(order.id);
    setOrdersError("");
    try {
      const result = await assign({
        data: { code: session.code, orderId: order.id, driverCode: selected[order.id] },
      });
      if (!result.ok) throw new Error("La course n'a pas été attribuée.");
      toast.success(`${order.ref} confiée à ${result.driverName}`);
      setAssignmentOrderId(null);
      setSelected((current) => {
        const next = { ...current };
        delete next[order.id];
        return next;
      });
      try {
        const refreshed = await loadActiveOrders({ data: { code: session.code } });
        setOrders(refreshed);
      } catch {
        setOrdersError("Commande attribuée, mais la liste n’a pas pu être actualisée.");
      }
    } catch (e) {
      setOrdersError(e instanceof Error ? e.message : "Attribution impossible, réessayez.");
    } finally {
      setAssigning(null);
    }
  };

  const toggleGps = async (order: (typeof orders)[number]) => {
    setGpsBusy(order.id);
    try {
      const result = await setGpsTracking({ data: {
        code: session.code,
        orderId: order.id,
        enabled: !order.gps_tracking_enabled,
      } });
      setOrders((current) => current.map((item) => item.id === order.id
        ? {
            ...item,
            gps_tracking_enabled: result.enabled,
            ...(result.enabled ? {} : { driver_lat: null, driver_lng: null, driver_location_updated_at: null }),
          }
        : item));
      toast.success(result.enabled ? "Suivi GPS activé pour cette commande" : "Suivi GPS arrêté");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Impossible de configurer le suivi GPS");
    } finally {
      setGpsBusy(null);
    }
  };

  const openIndicator = async (kind: AdminIndicatorDetails["kind"]) => {
    setIndicatorOpen(kind);
    setIndicatorDetails(null);
    setIndicatorError("");
    setIndicatorLoading(true);
    try {
      setIndicatorDetails(await loadIndicatorDetails({ data: { code: session.code, kind } }));
    } catch (error) {
      setIndicatorError(error instanceof Error ? error.message : "Impossible de charger ces informations.");
    } finally {
      setIndicatorLoading(false);
    }
  };

  const unassignedOrders = orders.filter((order) => order.status === "nouvelle" && !order.driver_code);
  const inProgressOrders = orders.filter((order) => !unassignedOrders.some((unassigned) => unassigned.id === order.id));
  const completedOrders = dashboard?.completedToday ?? [];
  const visibleOrders = selectedTab === "assign" ? unassignedOrders : selectedTab === "progress" ? inProgressOrders : completedOrders;
  const selectedAssignmentOrder = assignmentOrderId ? orders.find((order) => order.id === assignmentOrderId) ?? null : null;
  const statusLabels: Record<string, string> = {
    bon: "Bon en attente de facture",
    restaurant_recue: "En attente du restaurant",
    nouvelle: "À attribuer",
    acceptee: "Acceptée",
    en_preparation: "En préparation",
    prete: "Prête",
    ready_for_pickup: "Prête à récupérer",
    chauffeur_assigne: "Livreur assigné",
    retiree: "Récupérée",
    en_livraison: "En livraison",
    livree: "Livrée",
    payee: "Livrée · payée",
    annulee: "Annulée",
  };
  const kindLabels: Record<string, string> = {
    bon: "Provisions",
    repas: "Repas",
    restaurant: "Restaurant",
    colis: "Colis",
    catalogue: "Catalogue",
    course: "Course",
  };
  const tabs = [
    { id: "assign" as const, label: "À attribuer", count: unassignedOrders.length },
    { id: "progress" as const, label: "En cours", count: inProgressOrders.length },
    { id: "completed" as const, label: "Terminées", count: completedOrders.length },
  ];
  const emptyTitle = selectedTab === "assign"
    ? "Aucune commande à attribuer"
    : selectedTab === "progress"
      ? "Aucune commande en cours"
      : "Aucune commande terminée aujourd’hui";
  const currentOrdersLoading = selectedTab === "completed" ? dashboard === null : loading;
  const money = (amount: number) => `${new Intl.NumberFormat("fr-FR").format(amount)} FCFA`;

  return (
    <div className="space-y-4 sm:space-y-5">
      <PickupSupervisionPanel code={session.code} />
      <section aria-label="Indicateurs du jour" className="grid grid-cols-3 gap-2 sm:gap-3">
        <button type="button" aria-haspopup="dialog" aria-label="Afficher les commandes du jour" onClick={() => void openIndicator("orders")} className="min-w-0 cursor-pointer rounded-2xl border border-border bg-card p-3 text-left shadow-soft transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:rounded-3xl sm:p-4">
          <div className="flex min-w-0 items-center gap-2">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary sm:size-10"><ShoppingBag aria-hidden="true" className="size-5" /></span>
            <p className="min-w-0 text-[11px] font-semibold leading-tight text-muted-foreground sm:text-sm">Commandes du jour</p>
          </div>
          <p className="mt-3 truncate text-xl font-extrabold sm:text-2xl">{dashboard ? dashboard.todayOrderCount : "—"}</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground sm:text-xs">Aujourd’hui</p>
        </button>
        <button type="button" aria-haspopup="dialog" aria-label="Afficher les livreurs actifs" onClick={() => void openIndicator("drivers")} className="min-w-0 cursor-pointer rounded-2xl border border-border bg-card p-3 text-left shadow-soft transition hover:-translate-y-0.5 hover:border-success/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-success sm:rounded-3xl sm:p-4">
          <div className="flex min-w-0 items-center gap-2">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-success/10 text-success sm:size-10"><Bike aria-hidden="true" className="size-5" /></span>
            <p className="min-w-0 text-[11px] font-semibold leading-tight text-muted-foreground sm:text-sm">Livreurs actifs</p>
          </div>
          <p className="mt-3 truncate text-xl font-extrabold sm:text-2xl">{dashboard ? dashboard.onlineDriverCount : "—"}</p>
          <p className="mt-0.5 truncate text-[11px] font-semibold text-success sm:text-xs">{dashboard ? `${dashboard.onlineDriverCount} en ligne` : "En direct"}</p>
        </button>
        <button type="button" aria-haspopup="dialog" aria-label="Afficher le chiffre d’affaires du jour" onClick={() => void openIndicator("revenue")} className="min-w-0 cursor-pointer rounded-2xl border border-border bg-card p-3 text-left shadow-soft transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:rounded-3xl sm:p-4">
          <div className="flex min-w-0 items-center gap-2">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary sm:size-10"><Wallet aria-hidden="true" className="size-5" /></span>
            <p className="min-w-0 text-[11px] font-semibold leading-tight text-muted-foreground sm:text-sm">Chiffre d’affaires</p>
          </div>
          <p className="mt-3 break-words text-[12px] font-extrabold leading-tight sm:text-xl">{dashboard ? money(dashboard.todayRevenue) : "—"}</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground sm:text-xs">Ventes du jour</p>
        </button>
      </section>

      <Dialog open={indicatorOpen !== null} onOpenChange={(open) => { if (!open) setIndicatorOpen(null); }}>
        <DialogContent className="max-h-[90dvh] w-[calc(100vw-1rem)] max-w-2xl overflow-y-auto rounded-3xl p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle>
              {indicatorOpen === "orders" ? `Commandes du jour (${dashboard?.todayOrderCount ?? 0})`
                : indicatorOpen === "drivers" ? `Livreurs actifs (${dashboard?.onlineDriverCount ?? 0})`
                  : indicatorOpen === "revenue" ? "Chiffre d’affaires du jour"
                    : "Détail"}
            </DialogTitle>
            <DialogDescription>
              {indicatorOpen === "orders" ? "Toutes les commandes créées aujourd’hui."
                : indicatorOpen === "drivers" ? "Livreurs actifs et disponibles actuellement."
                  : "Commandes payées aujourd’hui, avec leur montant."}
            </DialogDescription>
          </DialogHeader>
          {indicatorLoading && <p role="status" className="py-8 text-center text-sm text-muted-foreground">Chargement des informations…</p>}
          {!indicatorLoading && indicatorError && <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{indicatorError}</p>}
          {!indicatorLoading && !indicatorError && indicatorDetails?.kind === "orders" && (
            <div className="space-y-2">
              {indicatorDetails.rows.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">Aucune commande aujourd’hui.</p>}
              {indicatorDetails.rows.map((order) => (
                <article key={order.id} className="rounded-2xl border bg-card p-3 sm:p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold">{order.ref} · {order.client_name}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{kindLabels[order.kind] ?? order.kind} · {statusLabels[order.status] ?? order.status.replaceAll("_", " ")}</p>
                      {order.driver_name && <p className="mt-1 text-xs text-muted-foreground">Livreur : {order.driver_name}</p>}
                    </div>
                    <span className="shrink-0 text-sm font-bold">{money(order.goods + order.fee)}</span>
                  </div>
                  <p className="mt-2 text-[11px] text-muted-foreground">{new Intl.DateTimeFormat("fr-FR", { timeZone: "Africa/Abidjan", hour: "2-digit", minute: "2-digit" }).format(new Date(order.created_at))}</p>
                </article>
              ))}
            </div>
          )}
          {!indicatorLoading && !indicatorError && indicatorDetails?.kind === "drivers" && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2 rounded-2xl bg-muted p-1" role="group" aria-label="Affichage des livreurs">
                <button type="button" aria-pressed={driversView === "list"} onClick={() => setDriversView("list")} className={`min-h-10 rounded-xl px-3 text-sm font-semibold ${driversView === "list" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"}`}>Liste</button>
                <button type="button" aria-pressed={driversView === "map"} onClick={() => setDriversView("map")} className={`min-h-10 rounded-xl px-3 text-sm font-semibold ${driversView === "map" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"}`}>Carte Korhogo</button>
              </div>
              {driversView === "map" ? (
                <>
                  <KorhogoMap
                    height="min(58vh, 28rem)"
                    markers={[
                      ...new Map(orders
                        .filter((order) => order.driver_code && order.gps_tracking_enabled && order.driver_lat !== null && order.driver_lng !== null)
                        .map((order) => [order.driver_code!, {
                          id: `driver-${order.driver_code}`,
                          position: { lat: order.driver_lat!, lng: order.driver_lng! },
                          label: `${order.driver_name || "Livreur"} · ${order.ref}`,
                          kind: "driver" as const,
                        }])).values(),
                      ...unassignedOrders
                        .filter((order) => order.lat !== null && order.lng !== null)
                        .map((order) => ({ id: `order-${order.id}`, position: { lat: order.lat!, lng: order.lng! }, label: `À attribuer · ${order.ref}`, kind: "order" as const })),
                    ]}
                  />
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span><i className="mr-1.5 inline-block size-2 rounded-full bg-[#203c30]" />Livreur suivi en GPS</span>
                    <span><i className="mr-1.5 inline-block size-2 rounded-full bg-[#a5442d]" />Commande à attribuer</span>
                  </div>
                  <p className="text-xs text-muted-foreground">La carte place les livreurs qui partagent le GPS d’une course et les livraisons à attribuer dont les coordonnées sont enregistrées.</p>
                </>
              ) : (
                <div className="space-y-2">
                  {indicatorDetails.rows.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">Aucun livreur disponible actuellement.</p>}
                  {indicatorDetails.rows.map((driver) => (
                    <article key={driver.code} className="flex items-center justify-between gap-3 rounded-2xl border bg-card p-3 sm:p-4">
                      <span className="min-w-0 truncate font-semibold">{driver.name}</span>
                      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-success/10 px-2.5 py-1 text-xs font-semibold text-success"><span className="size-2 rounded-full bg-success" aria-hidden="true" />Disponible</span>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}
          {!indicatorLoading && !indicatorError && indicatorDetails?.kind === "revenue" && (
            <div className="space-y-3">
              <p className="rounded-2xl bg-primary/10 p-4 text-center text-2xl font-extrabold text-primary">{money(indicatorDetails.rows.reduce((total, order) => total + order.goods + order.fee, 0))}</p>
              {indicatorDetails.rows.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">Aucune vente payée aujourd’hui.</p>}
              {indicatorDetails.rows.map((order) => (
                <article key={order.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border bg-card p-3 sm:p-4">
                  <div className="min-w-0">
                    <p className="font-bold">{order.ref} · {order.client_name}</p>
                    {order.paid_at && <p className="mt-1 text-xs text-muted-foreground">Payée à {new Intl.DateTimeFormat("fr-FR", { timeZone: "Africa/Abidjan", hour: "2-digit", minute: "2-digit" }).format(new Date(order.paid_at))}</p>}
                  </div>
                  <span className="shrink-0 text-sm font-bold">{money(order.goods + order.fee)}</span>
                </article>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {(dashboardError || driverError || ordersError) && (
        <div role="alert" className="rounded-2xl border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {ordersError || dashboardError || driverError}
        </div>
      )}

      <section aria-label="Commandes" className="rounded-3xl border border-border bg-card p-4 shadow-soft sm:p-6">
        <div role="tablist" aria-label="Filtrer les commandes" className="grid grid-cols-3 gap-2 rounded-2xl bg-secondary/70 p-1.5">
          {tabs.map((tab) => {
            const active = selectedTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedTab(tab.id)}
                className={`flex min-h-11 min-w-0 items-center justify-center gap-1 rounded-full px-1 py-2 text-[10px] font-bold transition-colors sm:min-h-12 sm:gap-2 sm:px-4 sm:text-sm ${active ? "bg-primary text-primary-foreground shadow-sm" : "bg-transparent text-foreground hover:bg-card"}`}
              >
                <span className="truncate">{tab.label}</span>
                <span className={`shrink-0 rounded-full px-1 py-0.5 text-[10px] sm:px-2 sm:text-xs ${active ? "bg-white/20 text-white" : "bg-card text-muted-foreground"}`}>{tab.count}</span>
              </button>
            );
          })}
        </div>

        <div role="tabpanel" className="mt-4 space-y-3">
          {currentOrdersLoading && (
            <div aria-live="polite" className="py-12 text-center text-sm text-muted-foreground">Chargement des commandes…</div>
          )}
          {!currentOrdersLoading && visibleOrders.length === 0 && (
            <div className="flex min-h-60 flex-col items-center justify-center px-4 py-10 text-center">
              <span className="grid size-16 place-items-center rounded-full bg-primary/10 text-primary"><Bike aria-hidden="true" className="size-8" /></span>
              <h2 className="mt-4 text-base font-bold sm:text-lg">{emptyTitle}</h2>
              <p className="mt-1 max-w-md text-sm leading-relaxed text-muted-foreground">Tout est calme pour le moment. Les nouvelles commandes apparaîtront ici en temps réel.</p>
            </div>
          )}
          {visibleOrders.map((order) => {
            const canAssign = selectedTab === "assign" && order.status === "nouvelle" && !order.driver_code;
            const status = statusLabels[order.status] ?? order.status.replaceAll("_", " ");
            const merchantName = order.restaurant_name || kindLabels[order.kind] || order.kind;
            const merchantCategory = businessSpecialtyLabel(order.business_specialty)
              ?? businessCategoryLabel(order.business_category)
              ?? restaurantCategoryLabel(order.categorie_restaurant);
            const statusStyle = order.status === "annulee"
              ? "bg-destructive/10 text-destructive"
              : order.status === "payee" || order.status === "livree"
                ? "bg-success/10 text-success"
                : "bg-primary/10 text-primary";
            return (
              <article key={order.id} className="rounded-2xl border border-border bg-background/80 p-3 sm:p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="break-all text-sm font-extrabold sm:text-base">{order.ref}</p>
                    {order.source_type === "external_api" && <p className="mt-1 inline-flex max-w-full truncate rounded-full bg-violet-500/10 px-2.5 py-1 text-[11px] font-semibold text-violet-700 dark:text-violet-300">API externe · {order.external_order_ref}</p>}
                    <p className="mt-0.5 truncate text-sm font-semibold">{merchantName}{merchantCategory ? <span className="font-normal text-muted-foreground"> · {merchantCategory}</span> : null}</p>
                    <p className="mt-1 text-xs text-muted-foreground">Client : {order.client_name}</p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold sm:text-xs ${statusStyle}`}>{status}{order.status === "annulee" && order.motif_annulation ? ` · ${order.motif_annulation}` : ""}</span>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-border/70 pt-3 text-xs sm:text-sm">
                  <span className="inline-flex min-w-0 items-center gap-1.5 text-muted-foreground"><MapPin aria-hidden="true" className="size-4 shrink-0 text-primary" /><span className="min-w-0 truncate">{[order.delivery_address_label, order.delivery_quartier, order.delivery_landmark].filter(Boolean).join(" · ") || order.address || "Quartier à confirmer"}</span></span>
                  <span className="font-extrabold">{money(order.goods + order.fee)}</span>
                </div>
                <OrderInvoiceActions invoices={order.invoices} audience="admin" />
                {order.driver_name && <p className="mt-2 text-xs text-muted-foreground">Livreur : <span className="font-semibold text-foreground">{order.driver_name}</span></p>}
                {canAssign && (
                  <Button className="mt-3 min-h-11 w-full sm:w-auto" disabled={drivers.length === 0 || assigning !== null} onClick={() => setAssignmentOrderId(order.id)}>
                    <Bike aria-hidden="true" className="size-4" />Attribuer un livreur
                  </Button>
                )}
                {canAssign && drivers.length === 0 && !driverError && <p className="mt-2 text-xs text-muted-foreground">Aucun livreur en ligne pour le moment.</p>}
                {order.driver_code && selectedTab !== "completed" && (
                  <details className="mt-3 rounded-xl border border-border bg-card p-3">
                    <summary className="cursor-pointer text-xs font-semibold">Suivi GPS · {order.gps_tracking_enabled ? "activé" : "désactivé"}</summary>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-muted-foreground">Position du livreur et itinéraire de livraison</p>
                      <Button size="sm" variant="outline" disabled={gpsBusy === order.id} onClick={() => void toggleGps(order)}>
                        {gpsBusy === order.id ? "Mise à jour…" : order.gps_tracking_enabled ? "Arrêter le GPS" : "Activer le GPS"}
                      </Button>
                    </div>
                    <OrderGpsMap order={{
                      address: order.address,
                      lat: order.lat,
                      lng: order.lng,
                      restaurantName: order.restaurant_name,
                      restaurantLat: order.restaurant_lat ?? null,
                      restaurantLng: order.restaurant_lng ?? null,
                      gpsTrackingEnabled: order.gps_tracking_enabled,
                      driverLat: order.driver_lat,
                      driverLng: order.driver_lng,
                      driverLocationUpdatedAt: order.driver_location_updated_at,
                      gpsTrack: order.gps_track.map((point) => ({ lat: point.lat, lng: point.lng, capturedAt: point.captured_at })),
                    }} />
                  </details>
                )}
              </article>
            );
          })}
        </div>
      </section>

      <Dialog open={!!selectedAssignmentOrder} onOpenChange={(open) => {
        if (!open) {
          setAssignmentOrderId(null);
          if (assignmentOrderId) setSelected((current) => {
            const next = { ...current };
            delete next[assignmentOrderId];
            return next;
          });
        }
      }}>
        <DialogContent className="max-h-[90dvh] max-w-md overflow-y-auto">
          <DialogTitle>Attribuer un livreur</DialogTitle>
          <DialogDescription>
            {selectedAssignmentOrder ? `Choisissez un livreur actuellement en ligne pour ${selectedAssignmentOrder.ref}.` : "Sélectionnez une commande à attribuer."}
          </DialogDescription>
          {selectedAssignmentOrder && (
            <div className="space-y-4 pt-2">
              <div className="rounded-2xl bg-secondary/70 p-3 text-sm">
                <p className="font-bold">{selectedAssignmentOrder.restaurant_name || kindLabels[selectedAssignmentOrder.kind] || selectedAssignmentOrder.kind}</p>
                <p className="mt-1 text-muted-foreground">{[selectedAssignmentOrder.delivery_address_label, selectedAssignmentOrder.delivery_quartier, selectedAssignmentOrder.delivery_landmark].filter(Boolean).join(" · ") || selectedAssignmentOrder.address || "Quartier à confirmer"}</p>
              </div>
              {drivers.length > 0 ? (
                <label className="block space-y-1.5 text-sm font-semibold">
                  Livreur en ligne
                  <select
                    aria-label={`Livreur pour ${selectedAssignmentOrder.ref}`}
                    value={selected[selectedAssignmentOrder.id] ?? ""}
                    onChange={(event) => setSelected((current) => ({ ...current, [selectedAssignmentOrder.id]: event.target.value }))}
                    className="min-h-12 w-full rounded-2xl border border-border bg-background px-3 text-sm font-normal"
                  >
                    <option value="">Choisir un livreur</option>
                    {drivers.map((driver) => <option key={driver.code} value={driver.code}>{driver.name}</option>)}
                  </select>
                </label>
              ) : <p className="rounded-xl bg-muted p-3 text-sm text-muted-foreground">Aucun livreur actif n’est disponible. Réessayez dès qu’un livreur se met en ligne.</p>}
              {driverError && <p role="alert" className="text-sm text-destructive">{driverError}</p>}
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" className="min-h-11" disabled={assigning !== null} onClick={() => setAssignmentOrderId(null)}>Annuler</Button>
                <Button className="min-h-11" disabled={!selected[selectedAssignmentOrder.id] || assigning !== null} onClick={() => void submit(selectedAssignmentOrder)}>
                  {assigning === selectedAssignmentOrder.id ? "Attribution…" : "Confirmer l’attribution"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function OrderHistory({ store, user, session, onReorder, onWalletsChanged }: { store: Store; user: { role: Role; code: string }; session: Session; onReorder?: (order: Order) => void; onWalletsChanged?: () => Promise<void> }) {
  const loadHistoryActions = useServerFn(listHistoryActions);
  const saveHistoryAction = useServerFn(setHistoryAction);
  const loadHistoryOrders = useServerFn(listOrders);
  const loadCodes = useServerFn(listCodes);
  const confirmPaid = useServerFn(markPaid);
  const [actor, setActor] = useState("");
  const [only, setOnly] = useState("");
  const [historyFilter, setHistoryFilter] = useState<"active" | "archived" | "deleted">("active");
  const [driverHistoryPeriod, setDriverHistoryPeriod] = useState<"today" | "yesterday" | "week" | "all">("today");
  const [historyTarget, setHistoryTarget] = useState("__ALL__");
  const [historyActions, setHistoryActions] = useState<Record<string, string>>({});
  const [adminOrders, setAdminOrders] = useState<Order[]>([]);
  const [ownHistoryOrders, setOwnHistoryOrders] = useState<Order[]>([]);
  const [historyDrivers, setHistoryDrivers] = useState<{ code: string; name: string }[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [paymentOrder, setPaymentOrder] = useState<Order | null>(null);
  const [paymentMethodChoice, setPaymentMethodChoice] = useState<PaymentMethod>("especes");
  const [paymentReference, setPaymentReference] = useState("");
  const [paymentBusy, setPaymentBusy] = useState(false);
  const admin = user.role === "admin";
  const customer = ["client", "restaurant", "particulier"].includes(user.role);
  useEffect(() => {
    if (!admin) return;
    let active = true;
    loadCodes({ data: { admin: session.code } })
      .then((codes) => {
        if (active) setHistoryDrivers((current) => {
          const byCode = new Map(current.map((driver) => [driver.code, driver.name]));
          for (const row of codes) if (row.role === "livreur") byCode.set(row.code, row.name);
          return [...byCode].map(([code, name]) => ({ code, name }));
        });
      })
      .catch(() => { if (active) setHistoryError("Impossible de charger la liste des livreurs."); });
    return () => { active = false; };
  }, [admin, loadCodes, session.code]);
  useEffect(() => {
    if (admin) return;
    let active = true;
    let fetching = false;
    const refreshActions = async () => {
      if (!active || fetching) return;
      fetching = true;
      try {
        const actions = await loadHistoryActions({ data: { code: session.code } });
        if (active) setHistoryActions(Object.fromEntries(actions.map((item) => [item.order_id, item.action])));
      } catch {
        if (active) setHistoryError("Impossible de charger les préférences de votre historique.");
      } finally { fetching = false; }
    };
    void refreshActions();
    const timer = window.setInterval(() => void refreshActions(), 15000);
    return () => { active = false; window.clearInterval(timer); };
  }, [admin, loadHistoryActions, session.code]);
  useEffect(() => {
    if (admin) return;
    let active = true;
    let fetching = false;
    let loaded = false;
    const refreshOrders = async () => {
      if (!active || fetching) return;
      fetching = true;
      if (!loaded) setHistoryLoading(true);
      try {
        const rows = await loadHistoryOrders({ data: {
          code: session.code,
          includeArchived: true,
          ...(user.role === "livreur" ? { historyPeriod: driverHistoryPeriod } : {}),
        } });
        if (!active) return;
        setOwnHistoryOrders(rows.map(mapListedOrder));
        setHistoryError("");
        loaded = true;
      } catch (reason) {
        if (active) setHistoryError(reason instanceof Error ? reason.message : "Impossible de charger les archives.");
      } finally {
        fetching = false;
        if (active) setHistoryLoading(false);
      }
    };
    void refreshOrders();
    const timer = window.setInterval(() => void refreshOrders(), 15000);
    return () => { active = false; window.clearInterval(timer); };
  }, [admin, driverHistoryPeriod, loadHistoryOrders, session.code, user.role]);
  useEffect(() => {
    if (!admin) return;
    let active = true;
    let fetching = false;
    let loaded = false;
    setAdminOrders([]);
    setHistoryActions({});
    const targetCode = historyTarget === "__ALL__" ? "__ADMIN__" : historyTarget;
    const refreshHistory = async () => {
      if (!active || fetching) return;
      fetching = true;
      if (!loaded) setHistoryLoading(true);
      try {
        const [orders, actions] = await Promise.all([
          loadHistoryOrders({ data: { code: session.code, driverCode: historyTarget === "__ALL__" || historyTarget === "__ADMIN__" ? "__ALL__" : historyTarget, includeArchived: true } }),
          loadHistoryActions({ data: { code: session.code, targetCode } }),
        ]);
        if (!active) return;
        if (historyTarget === "__ALL__") setHistoryDrivers((current) => {
          const byCode = new Map(current.map((driver) => [driver.code, driver.name]));
          for (const row of orders) if (row.driver_code && row.driver_name && !byCode.has(row.driver_code))
            byCode.set(row.driver_code, row.driver_name);
          return [...byCode].map(([code, name]) => ({ code, name }));
        });
        setAdminOrders(orders.map(mapListedOrder));
        setHistoryActions(Object.fromEntries(actions.map((item) => [item.order_id, item.action])));
        setHistoryError("");
        loaded = true;
      } catch {
        if (active) setHistoryError("Impossible de charger l’historique demandé.");
      } finally {
        fetching = false;
        if (active) setHistoryLoading(false);
      }
    };
    void refreshHistory();
    const timer = window.setInterval(() => void refreshHistory(), 15000);
    return () => { active = false; window.clearInterval(timer); };
  }, [admin, historyTarget, loadHistoryActions, loadHistoryOrders, session.code]);
  const changeHistoryAction = async (order: Order, action: "active" | "archived" | "deleted") => {
    if (!order.dbId) return;
    const deletingGlobally = admin && action === "deleted";
    const restoringGlobally = admin && action === "active" && historyActions[order.dbId] === "deleted";
    const actionTarget = deletingGlobally || restoringGlobally || (admin && historyTarget === "__ALL__") ? "__ADMIN__" : historyTarget;
    try {
      await saveHistoryAction({
        data: {
          code: session.code,
          orderId: order.dbId,
          action,
          ...(admin ? { targetCode: actionTarget } : {}),
        },
      });
      setHistoryActions((current) => ({ ...current, [order.dbId!]: action }));
      if (action === "archived") toast.success("Commande archivée dans cet historique");
      else if (action === "deleted" && admin) {
        toast.success("Commande supprimée des historiques; ses gains ont été réinitialisés");
        await onWalletsChanged?.();
      }
      else if (action === "deleted") toast.success("Commande retirée de cet historique; la trace admin est conservée");
      else if (restoringGlobally) {
        toast.success("Commande restaurée; ses gains ont été recalculés");
        await onWalletsChanged?.();
      }
      else toast.success("Commande restaurée dans cet historique");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Modification de l'historique impossible");
    }
  };
  const base = admin
    ? historyTarget === "__ADMIN__"
      ? adminOrders.filter((order) => order.dbId != null && historyActions[order.dbId] != null)
      : adminOrders
    : ownHistoryOrders.filter((o) => user.role !== "livreur" || o.driverCode === user.code);
  const actors = [...new Set(base.flatMap((o) => [o.client, o.driver ?? "", ...(o.refusals ?? []).map((r) => r.driver)]).filter(Boolean))].sort();
  const visibleHistory = base.filter((o) => {
    if (user.role === "livreur") {
      if (o.rawStatus !== "livree" && o.rawStatus !== "payee") return false;
      const completedAt = o.kind === "restaurant"
        ? o.restaurantDeliveredAt ?? o.deliveredAt ?? o.paidAt ?? o.closedAt
        : o.deliveredAt ?? o.paidAt ?? o.closedAt;
      const completedDay = completedAt ? abidjanDateKey(completedAt) : "";
      const today = abidjanDateKey(new Date());
      const previousDayDate = new Date(`${today}T00:00:00.000Z`);
      previousDayDate.setUTCDate(previousDayDate.getUTCDate() - 1);
      const yesterday = abidjanDateKey(previousDayDate);
      const monday = new Date(`${today}T00:00:00.000Z`);
      monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
      const weekStart = abidjanDateKey(monday);
      if (driverHistoryPeriod === "today") return completedDay === today;
      if (driverHistoryPeriod === "yesterday") return completedDay === yesterday;
      if (driverHistoryPeriod === "week") return completedDay >= weekStart && completedDay <= today;
      return Boolean(completedDay);
    }
    const savedAction = o.dbId ? historyActions[o.dbId] : undefined;
    if (historyFilter === "deleted") return savedAction === "deleted";
    const action = savedAction;
    const today = abidjanDateKey(new Date());
    const orderDay = o.createdAt ? abidjanDateKey(o.createdAt) : "";
    const isOldOrder = !orderDay || orderDay < today;
    const restored = action === "active";
    if (historyFilter === "archived") return action === "archived" || (!restored && (isOldOrder || !!o.archivedAt));
    return restored || (!isOldOrder && !o.archivedAt && action !== "deleted" && action !== "archived");
  });
  const matchesStatusFilter = (order: Order) => {
    if (!only) return true;
    if (only === "refus") return (order.refusals ?? []).length > 0;
    if (only === "avis") return !!order.rating;
    if (only === "livree") return order.rawStatus === "livree";
    if (only === "payee") return order.rawStatus ? order.rawStatus === "payee" : order.status === "payee";
    if (only === "en_attente") return order.rawStatus ? ["nouvelle", "restaurant_recue"].includes(order.rawStatus) : order.status === "en_attente";
    if (only === "en_livraison") return order.rawStatus
      ? ["acceptee", "ready_for_pickup", "chauffeur_assigne", "retiree", "en_livraison"].includes(order.rawStatus)
      : order.status === "en_livraison";
    return false;
  };
  const rows = visibleHistory.filter((o) => (!actor || o.client === actor || o.driver === actor || (o.refusals ?? []).some((r) => r.driver === actor))
    && matchesStatusFilter(o));
  const canConfirmHistoryPayment = (order: Order) =>
    (user.role === "livreur" || admin)
    && order.rawStatus === "livree"
    && (order.kind === "restaurant" || order.kind === "colis")
    && order.paymentStatus !== "payes"
    && !(order.kind === "restaurant" && order.paymentMode === "prepayes" && order.paymentMethod != null)
    && !(admin && order.dbId && historyActions[order.dbId] === "deleted");
  const submitHistoryPayment = async () => {
    const order = paymentOrder;
    if (!order?.dbId) return;
    setPaymentBusy(true);
    try {
      const payment = await confirmPaid({ data: {
        code: session.code,
        id: order.dbId,
        paymentMethod: paymentMethodChoice,
        ...(paymentMethodChoice === "wave" && paymentReference.trim() ? { paymentReference: paymentReference.trim() } : {}),
      } });
      if (!payment.ok) throw new Error("La commande a changé. Actualisez l’historique et réessayez.");
      setOwnHistoryOrders((current) => current.map((item) => {
        if (item.dbId !== order.dbId) return item;
        const paidAt = payment.paidAt ?? item.paidAt;
        const driverEarning = payment.driverEarning ?? item.driverEarning;
        const vivisDeliveryEarning = payment.vivisDeliveryEarning ?? item.vivisDeliveryEarning;
        const distributorEarning = payment.distributorEarning ?? item.distributorEarning;
        const restaurantCommission = payment.restaurantCommission ?? item.restaurantCommission;
        const restaurantNet = payment.restaurantNet ?? item.restaurantNet;
        return {
          ...item,
          status: "payee",
          rawStatus: "payee",
          paymentStatus: "payes",
          paymentMethod: paymentMethodChoice,
          paymentReference: paymentMethodChoice === "wave" && paymentReference.trim() ? paymentReference.trim() : null,
          ...(paidAt ? { paidAt } : {}),
          ...(driverEarning !== undefined ? { driverEarning } : {}),
          ...(vivisDeliveryEarning !== undefined ? { vivisDeliveryEarning } : {}),
          ...(distributorEarning !== undefined ? { distributorEarning } : {}),
          ...(order.kind === "restaurant" ? {
            ...(restaurantCommission !== undefined ? { restaurantCommission } : {}),
            ...(restaurantNet !== undefined ? { restaurantNet } : {}),
          } : {}),
        };
      }));
      setPaymentOrder(null);
      toast.success("Encaissement confirmé; les gains du livreur et de l’administration sont crédités");
      try {
        await session.refresh();
      } catch {
        toast.error("Paiement enregistré, mais l’actualisation des portefeuilles a échoué");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Impossible de confirmer l’encaissement");
    } finally {
      setPaymentBusy(false);
    }
  };
  const fmt = (value?: string | null) => {
    if (!value) return "";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("fr-FR", {
      timeZone: "Africa/Abidjan",
      dateStyle: "short",
      timeStyle: "short",
    }).format(date);
  };
  const kinds: Record<string, string> = { bon: "Provisions", repas: "Repas", restaurant: "Restaurant", colis: "Colis", catalogue: "Catalogue", course: "Course" };
  if (user.role === "restaurateur") {
    return <RestaurantHistory orders={ownHistoryOrders} loading={historyLoading} error={historyError} code={user.code} />;
  }
  const driverPeriodEarnings = user.role === "livreur"
    ? rows.reduce((total, order) => total + (order.driverEarning ?? 0), 0)
    : 0;
  return (
    <>

      <Card title={user.role === "livreur" ? `Archives des courses (${rows.length})` : `Historique (${rows.length})`} managementTone="orders" leading={<History aria-hidden="true" className="size-4" />}>
        <div className={user.role === "client" ? "pb-[calc(5.625rem+env(safe-area-inset-bottom))]" : ""}>
        {
          user.role === "livreur" ? (
            <div className="mb-3 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Période des courses terminées">
              {([
                ["today", "Aujourd’hui"],
                ["yesterday", "Hier"],
                ["week", "Cette semaine"],
                ["all", "Toutes les archives"],
              ] as const).map(([period, label]) => (
                <Button key={period} size="sm" className="shrink-0" variant={driverHistoryPeriod === period ? "default" : "secondary"} aria-pressed={driverHistoryPeriod === period} onClick={() => setDriverHistoryPeriod(period)}>{label}</Button>
              ))}
            </div>
          ) : (
            <div className="mb-3 flex gap-2">
              <Button size="sm" variant={historyFilter === "active" ? "default" : "secondary"} aria-pressed={historyFilter === "active"} onClick={() => setHistoryFilter("active")}>Aujourd’hui</Button>
              <Button size="sm" variant={historyFilter === "archived" ? "default" : "secondary"} aria-pressed={historyFilter === "archived"} onClick={() => setHistoryFilter("archived")}>Archives</Button>
              {admin && <Button size="sm" variant={historyFilter === "deleted" ? "default" : "secondary"} aria-pressed={historyFilter === "deleted"} onClick={() => setHistoryFilter("deleted")}>Supprimées</Button>}
            </div>
          )
        }
        {user.role === "livreur" && <div className="mb-4 grid grid-cols-2 gap-2 rounded-2xl border bg-secondary/40 p-3 text-sm"><div><p className="text-xs text-muted-foreground">Courses terminées</p><b className="text-lg tabular-nums">{rows.length}</b></div><div className="text-right"><p className="text-xs text-muted-foreground">Gains nets sur la période</p><b className="text-lg tabular-nums">{fcfa(driverPeriodEarnings)}</b></div></div>}
        {historyError && <p role="alert" className="mb-2 text-sm text-destructive">{historyError}</p>}
        {admin && (
          <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
            <select aria-label="Historique administrateur ou livreur" value={historyTarget} onChange={(e) => { setHistoryTarget(e.target.value); setHistoryFilter("active"); }}
              className="rounded-xl border bg-muted px-2 py-2 text-sm">
              <option value="__ALL__">Toutes les commandes — vue admin</option>
              <option value="__ADMIN__">Mon historique administrateur</option>
              {historyDrivers.map((driver) => <option key={driver.code} value={driver.code}>{driver.name} — {driver.code}</option>)}
            </select>
            <select aria-label="Acteur" value={actor} onChange={(e) => setActor(e.target.value)} className="rounded-xl border bg-muted px-2 py-2 text-sm">
              <option value="">Tous les acteurs</option>{actors.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
            <select aria-label="Filtre" value={only} onChange={(e) => setOnly(e.target.value)} className="rounded-xl border bg-muted px-2 py-2 text-sm">
              <option value="">Tout</option><option value="en_attente">En attente</option><option value="en_livraison">Acceptées</option>
              <option value="livree">Livrées · à encaisser</option><option value="payee">Payées</option><option value="refus">Avec refus</option><option value="avis">Avec avis</option>
            </select>
          </div>
        )}
        {historyLoading && <p className="mb-2 text-sm text-muted-foreground">Chargement de l’historique complet…</p>}
        {rows.length === 0 && !historyLoading && !historyError && <p className="text-sm text-muted-foreground">Aucune commande pour l'instant.</p>}
        {rows.map((o) => (
        <div key={o.dbId ?? o.id} className="border-b py-3 text-sm last:border-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <b className="min-w-0 break-all">{o.id}</b>
            <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
              {user.role === "client" && o.status === "payee" && <span className="text-xs font-bold text-foreground">Total payé {fcfa((o.goods ?? 0) + (o.fee ?? 0))}</span>}
              <HistoryStatus order={o} />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            {fmt(user.role === "livreur" ? (o.kind === "restaurant" ? o.restaurantDeliveredAt ?? o.deliveredAt ?? o.paidAt : o.deliveredAt ?? o.paidAt) : o.createdAt)} · {kinds[o.kind ?? "course"] ?? o.kind}
            {o.restaurantName ? ` · ${o.restaurantName}` : ""}
            {user.role !== "client" && user.role !== "restaurant" && user.role !== "particulier" ? ` · ${o.client}` : ""}
            {o.driver ? ` · Livreur : ${o.driver}` : ""}
          </p>
          {o.description && <p className="text-xs">{o.description}</p>}
          {user.role !== "restaurateur_equipe" && <p className="text-xs">Marchandise {fcfa(o.goods ?? 0)} · Livraison {fcfa(o.fee ?? 0)}</p>}
          {admin && (
            <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
              <li>🧾 Lancée par {o.client} · {fmt(o.createdAt)}</li>
              {(o.refusals ?? []).map((r, i) => <li key={i} className="text-destructive">✕ Refusée par {r.driver} · {r.reason} · {fmt(r.at)}</li>)}
              {o.driver && <li className="text-primary">✓ Acceptée par {o.driver}{o.acceptedAt ? ` · ${fmt(o.acceptedAt)}` : ""}</li>}
              {o.adminAssignedAt && <li>↗ Attribuée manuellement par l'administration · {fmt(o.adminAssignedAt)}</li>}
              {o.rawStatus === "payee" && <li>💰 Paiement confirmé · {fmt(o.paidAt)}</li>}
              {o.rating ? <li>⭐ Avis client : {"★".repeat(o.rating)}{"☆".repeat(5 - o.rating)}{o.review ? ` · « ${o.review} »` : ""}</li> : null}
            </ul>
          )}
          {customer && <OrderInvoiceActions invoices={o.invoices} audience="client" />}
          {admin && <OrderInvoiceActions invoices={o.invoices} audience="admin" />}
          {customer && <RateOrder o={o} session={session} />}
          {customer && <RateRestaurantOrder o={o} session={session} />}
          {user.role === "livreur" && o.rating ? <p className="text-xs">Avis client : {"★".repeat(o.rating)}{"☆".repeat(5 - o.rating)}{o.review ? ` · « ${o.review} »` : ""}</p> : null}
          {canConfirmHistoryPayment(o) && (
            <Button type="button" size="sm" className="mt-2 min-h-10" onClick={() => {
              setPaymentMethodChoice(o.paymentMethod === "wave" || o.paymentMethod === "especes" ? o.paymentMethod : "especes");
              setPaymentReference(o.paymentReference ?? "");
              setPaymentOrder(o);
            }}>
              <Wallet aria-hidden="true" className="size-4" />Confirmer l’encaissement
            </Button>
          )}
          {user.role === "client" && (
            <div className="mt-2 flex items-center justify-between gap-2">
              {o.status === "payee" && o.kind === "restaurant" && o.restaurantId && (o.restaurantItems?.length ?? 0) > 0 && (
                <Button size="sm" onClick={() => onReorder?.(o)} className="min-h-10 rounded-full px-4">
                  <ShoppingBag aria-hidden="true" className="size-4" />Commander à nouveau
                </Button>
              )}
              {o.dbId && <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" size="icon" variant="ghost" aria-label={`Actions pour la commande ${o.id}`} className="size-10 shrink-0 rounded-full">
                    <MoreHorizontal aria-hidden="true" className="size-5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuItem onSelect={() => void changeHistoryAction(o, historyActions[o.dbId!] === "archived" || historyActions[o.dbId!] === "deleted" ? "active" : "archived")}>
                    <Archive aria-hidden="true" className="mr-2 size-4" />
                    {historyActions[o.dbId] === "archived" || historyActions[o.dbId] === "deleted" ? "Restaurer dans mon historique" : "Archiver la commande"}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => {
                    if (window.confirm("Masquer cette commande de votre historique ? Elle restera enregistrée dans VIVIS."))
                      void changeHistoryAction(o, "deleted");
                  }}>
                    <EyeOff aria-hidden="true" className="mr-2 size-4" />Masquer de mon historique
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>}
            </div>
          )}
          {user.role !== "client" && user.role !== "livreur" && o.dbId && (
            <div className="mt-2 flex gap-2">
              {historyActions[o.dbId] === "archived"
                || historyActions[o.dbId] === "deleted"
                ? <Button size="sm" variant="outline" onClick={() => void changeHistoryAction(o, "active")}>Restaurer</Button>
                : <Button size="sm" variant="outline" onClick={() => void changeHistoryAction(o, "archived")}>Archiver</Button>}
              <Button size="sm" variant="ghost" className="text-destructive"
                onClick={() => {
                  const targetName = admin
                    ? "votre historique administrateur"
                    : "votre historique";
                  const confirmation = admin
                    ? "Supprimer cette commande des historiques et réinitialiser tous les gains qu’elle a générés ? Elle sera masquée pour le livreur et le client, mais les données resteront conservées dans la trace administrative."
                    : `Retirer cette commande de ${targetName} ? La commande et sa trace administrative resteront conservées.`;
                  if (window.confirm(confirmation))
                    void changeHistoryAction(o, "deleted");
                }}>
                {admin ? <><Trash2 aria-hidden="true" className="size-4" />Supprimer et réinitialiser les gains</> : <><EyeOff aria-hidden="true" className="size-4" />Masquer de mon historique</>}
              </Button>
            </div>
          )}
        </div>
        ))}
        </div>
      </Card>
      <Dialog open={paymentOrder !== null} onOpenChange={(open) => { if (!open && !paymentBusy) setPaymentOrder(null); }}>
        <DialogContent className="max-h-[90dvh] w-[calc(100vw-1rem)] max-w-md overflow-y-auto rounded-3xl p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle>Confirmer l’encaissement</DialogTitle>
            <DialogDescription>
              Confirmez seulement si le paiement du client a bien été reçu. Cette confirmation crédite le portefeuille du livreur et met à jour les gains de l’administration.
            </DialogDescription>
          </DialogHeader>
          {paymentOrder && <div className="space-y-3">
            <div className="rounded-2xl bg-secondary/50 p-3 text-sm">
              <p className="font-bold">{paymentOrder.id}</p>
              <p className="mt-1">Total encaissé : {fcfa((paymentOrder.goods ?? 0) + (paymentOrder.fee ?? 0))}</p>
              <p className="mt-1 text-xs text-muted-foreground">Gain livreur estimé : {fcfa(paymentOrder.driverEarning ?? splitOrderFee(paymentOrder.fee ?? 0, store.driverShare, paymentOrder.kind).driver)}</p>
            </div>
            {!paymentOrder.paymentMethod && <div className="grid grid-cols-2 gap-2">
              {(["especes", "wave"] as const).map((method) => (
                <button key={method} type="button" aria-pressed={paymentMethodChoice === method}
                  onClick={() => setPaymentMethodChoice(method)}
                  className={`min-h-11 rounded-xl border px-3 py-2 text-sm font-semibold ${paymentMethodChoice === method ? "border-primary bg-primary/10 text-primary" : "bg-muted"}`}>
                  {PAYMENT_METHOD_LABELS[method]}
                </button>
              ))}
            </div>}
            {paymentMethodChoice === "wave" && <label className="block text-sm font-semibold">
              Référence Wave (facultative)
              <input value={paymentReference} onChange={(event) => setPaymentReference(event.target.value)} maxLength={100}
                placeholder="Référence du transfert" className="mt-1 min-h-11 w-full rounded-xl border bg-muted px-3 py-2.5 font-normal" />
            </label>}
          </div>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={paymentBusy} onClick={() => setPaymentOrder(null)}>Annuler</Button>
            <Button type="button" className="bg-success text-success-foreground" disabled={paymentBusy || !paymentOrder} onClick={() => void submitHistoryPayment()}>
              {paymentBusy ? "Enregistrement…" : "Confirmer le paiement reçu"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function ClientOrder({ store, session, done }: { store: Store; session: Session; done: () => void }) {
  const create = useServerFn(createOrder);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [cart, setCart] = useState<Record<string, number>>({});
  const lines = Object.entries(cart).filter(([, q]) => q > 0).map(([productId, qty]) => ({ productId, qty }));
  const goods = orderTotal(lines, store.products);
  const fee = goods ? deliveryFee(goods, store.tiers) : 0;
  return (
    <>
      <Card title="Catalogue">
        {store.products.map((p) => (
          <div key={p.id} className="flex items-center justify-between border-b py-2.5 last:border-0">
            <div><p className="text-sm font-semibold">{p.name}</p><p className="text-xs text-muted-foreground">{fcfa(p.price)} / {p.unit}</p></div>
            <div className="flex items-center gap-2">
              <button onClick={() => setCart((c) => ({ ...c, [p.id]: Math.max(0, (c[p.id] ?? 0) - 1) }))} className="size-7 rounded-full bg-muted font-bold">−</button>
              <span className="w-5 text-center font-bold">{cart[p.id] ?? 0}</span>
              <button onClick={() => setCart((c) => ({ ...c, [p.id]: (c[p.id] ?? 0) + 1 }))} className="size-7 rounded-full bg-primary font-bold text-primary-foreground">+</button>
            </div>
          </div>
        ))}
      </Card>
      {goods > 0 && (
        <Card>
          <div className="flex justify-between text-sm"><span>Marchandises</span><b>{fcfa(goods)}</b></div>
          <div className="flex justify-between text-sm"><span>Livraison</span><b>{fcfa(fee)}</b></div>
          {err && <p className="mt-2 text-sm text-destructive">{err}</p>}
          <button disabled={busy} onClick={async () => {
            setBusy(true);
            setErr("");
            try {
              await create({ data: { code: session.code, lines, goods, fee } });
              setCart({});
              await session.refresh();
              done();
            } catch (e) {
              setErr((e as Error).message || "Impossible d'envoyer la commande.");
            } finally {
              setBusy(false);
            }
          }}
            className="disabled:opacity-60 mt-3 w-full rounded-2xl bg-primary py-3.5 font-bold text-primary-foreground">Commander · {fcfa(goods + fee)}</button>
        </Card>
      )}
    </>
  );
}

function RestaurantMealOrder({
  code,
  session,
  done,
}: {
  code: string;
  session: Session;
  done: () => void;
}) {
  const [mode, setMode] = useState<"dishes" | "request">("dishes");

  return (
    <>
      <div className="mb-3 grid grid-cols-2 gap-2 rounded-2xl bg-muted p-1.5" role="group" aria-label="Type de commande">
        <button
          type="button"
          aria-pressed={mode === "dishes"}
          onClick={() => setMode("dishes")}
          className={`rounded-xl px-2 py-2 text-sm font-bold transition-colors ${mode === "dishes" ? "bg-card text-primary shadow-sm" : "text-muted-foreground"}`}
        >
          Choisir des plats
        </button>
        <button
          type="button"
          aria-pressed={mode === "request"}
          onClick={() => setMode("request")}
          className={`rounded-xl px-2 py-2 text-sm font-bold transition-colors ${mode === "request" ? "bg-card text-primary shadow-sm" : "text-muted-foreground"}`}
        >
          Demande libre
        </button>
      </div>
      {mode === "dishes" ? (
        <RestaurantBrowse code={code} done={done} />
      ) : (
        <LaunchCourse session={session} done={done} />
      )}
    </>
  );
}

function LaunchCourse({ session, done }: { session: Session; done: () => void }) {
  const create = useServerFn(createCourse);
  const [desc, setDesc] = useState(""); const [goods, setGoods] = useState("");
  const [fee, setFee] = useState(1000); const [custom, setCustom] = useState("");
  const [address, setAddress] = useState(""); const [phone, setPhone] = useState(""); const [pos, setPos] = useState<{ lat: number; lng: number } | null>(null);
  const [geo, setGeo] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const finalFee = custom ? Math.max(0, parseInt(custom, 10) || 0) : fee;
  const g = Math.max(0, parseInt(goods, 10) || 0);
  const locate = () => {
    if (!navigator.geolocation) { setGeo("Position non disponible sur ce téléphone"); return; }
    setGeo("Recherche de la position…");
    navigator.geolocation.getCurrentPosition(
      (p) => { setPos({ lat: p.coords.latitude, lng: p.coords.longitude }); setGeo("Position partagée ✓"); },
      () => setGeo("Position refusée — indiquez le lieu à la main"), { enableHighAccuracy: true, timeout: 15000 });
  };
  const submit = async () => {
    setErr("");
    if (!desc.trim()) return setErr("Indiquez ce qu'il faut livrer.");
    if (!address.trim() && !pos) return setErr("Indiquez le lieu ou partagez la position.");
    setBusy(true);
    try {
      await create({ data: { code: session.code, description: desc.trim(), goods: g, fee: finalFee, clientPhone: phone.trim(), address: address.trim(), lat: pos?.lat ?? null, lng: pos?.lng ?? null } });
      setDesc(""); setGoods(""); setAddress(""); setPhone(""); setPos(null); setGeo(""); setCustom("");
      await session.refresh(); done();
    } catch (e) { setErr((e as Error).message || "Erreur, réessayez."); } finally { setBusy(false); }
  };
  const input = "w-full rounded-xl border bg-muted px-3 py-2.5";
  return (
    <Card title="Livrer des repas">
      <p className="-mt-2 mb-3 text-xs text-muted-foreground">Envoyez les repas de votre restaurant chez vos clients.</p>
      <label className="text-xs font-semibold text-muted-foreground">Repas à livrer</label>
      <input value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={200} placeholder="ex. 2 tacos et 1 attiéké" className={input} />
      <label className="mt-3 block text-xs font-semibold text-muted-foreground">Montant de la commande (F)</label>
      <input value={goods} onChange={(e) => setGoods(e.target.value.replace(/\D/g, ""))} inputMode="numeric" placeholder="4000" className={input} />
      <label className="mt-3 block text-xs font-semibold text-muted-foreground">Frais de livraison</label>
      <div className="mt-1 grid grid-cols-3 gap-2">
        {[500, 1000].map((v) => (
          <button key={v} onClick={() => { setFee(v); setCustom(""); }} className={`rounded-xl py-2 text-sm font-semibold ${!custom && fee === v ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground"}`}>{fcfa(v)}</button>
        ))}
        <input value={custom} onChange={(e) => setCustom(e.target.value.replace(/\D/g, ""))} inputMode="numeric" placeholder="Autre" className="rounded-xl border bg-muted px-2 text-sm" />
      </div>
      <label className="mt-3 block text-xs font-semibold text-muted-foreground">Lieu de livraison</label>
      <input value={address} onChange={(e) => setAddress(e.target.value)} maxLength={200} placeholder="ex. Koko, face pharmacie" className={input} />
      <label className="mt-3 block text-xs font-semibold text-muted-foreground">Numéro du client</label>
      <input value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^\d+ ]/g, ""))} type="tel" inputMode="tel" maxLength={30} placeholder="ex. 07 07 07 07 07" className={input} />
      <button onClick={locate} className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-secondary py-2.5 text-sm font-semibold text-secondary-foreground"><Navigation className="size-4" />Partager ma position</button>
      {geo && <p className="mt-1 text-xs text-muted-foreground">{geo}</p>}
      <div className="mt-4 space-y-1 border-t pt-3 text-sm">
        <div className="flex justify-between"><span>Commande</span><b>{fcfa(g)}</b></div>
        <div className="flex justify-between"><span>Livraison</span><b>{fcfa(finalFee)}</b></div>
        <div className="flex justify-between text-lg"><span className="font-bold">Total client</span><b>{fcfa(g + finalFee)}</b></div>
      </div>
      {err && <p className="mt-2 text-sm text-destructive">{err}</p>}
      <button disabled={busy} onClick={submit} className="mt-3 w-full rounded-2xl bg-primary py-3.5 font-bold text-primary-foreground disabled:opacity-60">{busy ? "Envoi…" : "Envoyer aux livreurs"}</button>
    </Card>
  );
}

function ParcelForm({ session, done }: { session: Session; done: () => void }) {
  const create = useServerFn(createParcel);
  const requestKey = useRef<{ signature: string; key: string } | null>(null);
  const [parcelDirection, setParcelDirection] = useState<"send" | "receive">("send");
  const [pickupTiming, setPickupTiming] = useState<"now" | "later">("now");
  const [pickupScheduledLocal, setPickupScheduledLocal] = useState("");
  const [minPickupDateTime, setMinPickupDateTime] = useState("");
  const [description, setDescription] = useState("");
  const [pickupAddress, setPickupAddress] = useState(""); const [pickupContact, setPickupContact] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState(""); const [deliveryContact, setDeliveryContact] = useState("");
  const [fee, setFee] = useState(1000); const [custom, setCustom] = useState("");
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(null);
  const [geo, setGeo] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const [validationAttempted, setValidationAttempted] = useState(false);
  const [touchedFields, setTouchedFields] = useState<Record<string, boolean>>({});
  const formatLocalDateTime = (date: Date) => {
    const pad = (value: number) => String(value).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  };
  const scheduledPickupTimestamp = pickupScheduledLocal ? new Date(pickupScheduledLocal).getTime() : Number.NaN;
  const scheduledPickupInvalid = pickupTiming === "later" && (!pickupScheduledLocal || !Number.isFinite(scheduledPickupTimestamp) || scheduledPickupTimestamp < Date.now() + 15 * 60_000);
  const validationIssues: FormValidationIssue[] = [
    ...(!description.trim() ? [{ id: "parcel-description", label: "Contenu", message: "Décrivez le colis ou la marchandise." }] : []),
    ...(!pickupAddress.trim() ? [{ id: "parcel-pickup-address", label: "Lieu de ramassage", message: "Indiquez le lieu de ramassage." }] : []),
    ...(!pickupContact.trim() ? [{ id: "parcel-pickup-contact", label: "Contact expéditeur", message: "Indiquez le contact expéditeur." }] : []),
    ...(!deliveryAddress.trim() ? [{ id: "parcel-delivery-address", label: "Lieu de livraison", message: "Indiquez le lieu de livraison." }] : []),
    ...(!deliveryContact.trim() ? [{ id: "parcel-delivery-contact", label: "Contact destinataire", message: "Indiquez le contact destinataire." }] : []),
    ...(scheduledPickupInvalid ? [{ id: "parcel-scheduled-pickup", label: "Heure de ramassage", message: "Choisissez une date et une heure au moins 15 minutes à l’avance." }] : []),
  ];
  const parcelIssueFor = (id: string) => validationIssues.find((issue) => issue.id === id);
  const showParcelIssue = (id: string) => validationAttempted || Boolean(touchedFields[id]);
  const touchParcelField = (id: string) => setTouchedFields((current) => ({ ...current, [id]: true }));
  const finalFee = custom ? Math.max(0, parseInt(custom, 10) || 0) : fee;
  const input = "w-full rounded-xl border bg-muted px-3 py-2.5";
  const locate = () => {
    if (!navigator.geolocation) { setGeo("Position non disponible sur ce téléphone"); return; }
    setGeo("Recherche de la position…");
    navigator.geolocation.getCurrentPosition(
      (p) => { setPos({ lat: p.coords.latitude, lng: p.coords.longitude }); setGeo("Position de livraison partagée ✓"); },
      () => setGeo("Position refusée — l’adresse de livraison reste obligatoire"), { enableHighAccuracy: true, timeout: 15000 });
  };
  const submit = async () => {
    setErr("");
    setValidationAttempted(true);
    if (validationIssues.length > 0) {
      focusFirstInvalidField(validationIssues);
      return;
    }
    const requestData = {
      code: session.code,
      description: description.trim(),
      fee: finalFee,
      pickupAddress: pickupAddress.trim(),
      pickupContact: pickupContact.trim(),
      deliveryAddress: deliveryAddress.trim(),
      deliveryContact: deliveryContact.trim(),
      parcelDirection,
      pickupScheduledAt: pickupTiming === "later" ? new Date(pickupScheduledLocal).toISOString() : null,
      lat: pos?.lat ?? null,
      lng: pos?.lng ?? null,
    };
    const signature = JSON.stringify(requestData);
    const idempotencyKey = requestKey.current?.signature === signature
      ? requestKey.current.key
      : createClientRequestKey();
    requestKey.current = { signature, key: idempotencyKey };
    setBusy(true);
    try {
      await create({ data: { ...requestData, requestKey: idempotencyKey } });
      setDescription(""); setPickupAddress(""); setPickupContact(""); setDeliveryAddress(""); setDeliveryContact(""); setPos(null); setGeo(""); setCustom("");
      setParcelDirection("send"); setPickupTiming("now"); setPickupScheduledLocal(""); setMinPickupDateTime(""); setTouchedFields({}); setValidationAttempted(false);
      requestKey.current = null;
      await session.refresh(); done();
    } catch (e) { setErr((e as Error).message || "Erreur, réessayez."); } finally { setBusy(false); }
  };
  return (
    <>
      <Card title="Organiser une livraison">
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-muted p-1.5" role="group" aria-label="Type de livraison">
          <button type="button" aria-pressed={parcelDirection === "send"} onClick={() => setParcelDirection("send")} className={`flex min-h-14 items-center justify-center gap-2 rounded-xl px-2 py-3 text-center text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${parcelDirection === "send" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:bg-card/70 hover:text-foreground"}`}>
            <Package aria-hidden="true" className="size-5 shrink-0" />J’envoie un colis
          </button>
          <button type="button" aria-pressed={parcelDirection === "receive"} onClick={() => setParcelDirection("receive")} className={`flex min-h-14 items-center justify-center gap-2 rounded-xl px-2 py-3 text-center text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${parcelDirection === "receive" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:bg-card/70 hover:text-foreground"}`}>
            <ShoppingCart aria-hidden="true" className="size-5 shrink-0" />Me faire livrer
          </button>
        </div>

        <section className="mt-5" aria-labelledby="parcel-pickup-timing-title">
          <h3 id="parcel-pickup-timing-title" className="mb-2 text-base font-bold">Quand récupérer vos colis ?</h3>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" aria-pressed={pickupTiming === "now"} onClick={() => setPickupTiming("now")} className={`flex min-h-12 items-center justify-center gap-2 rounded-2xl border px-3 py-2.5 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${pickupTiming === "now" ? "border-primary/40 bg-primary/10 text-primary" : "border-border bg-card text-muted-foreground hover:bg-muted"}`}>
              <Clock3 aria-hidden="true" className="size-5 shrink-0" />Maintenant
            </button>
            <button type="button" aria-pressed={pickupTiming === "later"} onClick={() => {
              setPickupTiming("later");
              // Leave a one-minute margin because datetime-local values are precise to the minute.
              setMinPickupDateTime(formatLocalDateTime(new Date(Date.now() + 16 * 60_000)));
            }} className={`flex min-h-12 items-center justify-center gap-2 rounded-2xl border px-3 py-2.5 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${pickupTiming === "later" ? "border-primary/40 bg-primary/10 text-primary" : "border-border bg-card text-muted-foreground hover:bg-muted"}`}>
              <CalendarDays aria-hidden="true" className="size-5 shrink-0" />Plus tard
            </button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">{pickupTiming === "now" ? "La demande est transmise aux livreurs dès l’envoi." : "Choisissez l’heure souhaitée ; elle sera communiquée au livreur."}</p>
          {pickupTiming === "later" && <div className="mt-3">
            <FormFieldFeedback id="parcel-scheduled-pickup" label="Date et heure de ramassage" required value={pickupScheduledLocal} error={showParcelIssue("parcel-scheduled-pickup") && scheduledPickupInvalid ? parcelIssueFor("parcel-scheduled-pickup")?.message : undefined} valid={!scheduledPickupInvalid}>
              <input type="datetime-local" required min={minPickupDateTime} value={pickupScheduledLocal} onBlur={() => touchParcelField("parcel-scheduled-pickup")} onChange={(event) => setPickupScheduledLocal(event.target.value)} className={input} />
            </FormFieldFeedback>
          </div>}
        </section>

        <div className="mt-4">
        <FormFieldFeedback id="parcel-description" label={parcelDirection === "send" ? "Contenu à transporter" : "Colis ou article à recevoir"} required value={description} error={showParcelIssue("parcel-description") ? parcelIssueFor("parcel-description")?.message : undefined} valid={Boolean(description.trim())}><input required value={description} onBlur={() => touchParcelField("parcel-description")} onChange={(e) => setDescription(e.target.value)} maxLength={200} placeholder={parcelDirection === "send" ? "ex. Un carton de vêtements" : "ex. Une commande récupérée au marché"} className={input} /></FormFieldFeedback>
        </div>
        <div className="mt-4 rounded-2xl bg-secondary p-3">
          <p className="mb-2 text-sm font-bold text-secondary-foreground">1. {parcelDirection === "send" ? "Ramassage du colis" : "Point de retrait du colis"}</p>
          <FormFieldFeedback id="parcel-pickup-address" label={parcelDirection === "send" ? "Lieu de départ" : "Lieu où se trouve le colis"} required value={pickupAddress} error={showParcelIssue("parcel-pickup-address") ? parcelIssueFor("parcel-pickup-address")?.message : undefined} valid={Boolean(pickupAddress.trim())}><input required value={pickupAddress} onBlur={() => touchParcelField("parcel-pickup-address")} onChange={(e) => setPickupAddress(e.target.value)} maxLength={200} placeholder="ex. Soba, près du marché" className={input} /></FormFieldFeedback>
          <div className="mt-2"><FormFieldFeedback id="parcel-pickup-contact" label={parcelDirection === "send" ? "Contact expéditeur" : "Contact au point de retrait"} required value={pickupContact} error={showParcelIssue("parcel-pickup-contact") ? parcelIssueFor("parcel-pickup-contact")?.message : undefined} valid={Boolean(pickupContact.trim())}><input required value={pickupContact} onBlur={() => touchParcelField("parcel-pickup-contact")} onChange={(e) => setPickupContact(e.target.value)} maxLength={80} placeholder="Nom et téléphone" className={input} /></FormFieldFeedback></div>
        </div>
        <div className="mt-3 rounded-2xl bg-secondary p-3">
          <p className="mb-2 text-sm font-bold text-secondary-foreground">2. {parcelDirection === "send" ? "Livraison au destinataire" : "Votre adresse de livraison"}</p>
          <FormFieldFeedback id="parcel-delivery-address" label={parcelDirection === "send" ? "Lieu d’arrivée" : "Où souhaitez-vous recevoir le colis ?"} required value={deliveryAddress} error={showParcelIssue("parcel-delivery-address") ? parcelIssueFor("parcel-delivery-address")?.message : undefined} valid={Boolean(deliveryAddress.trim())}><input required value={deliveryAddress} onBlur={() => touchParcelField("parcel-delivery-address")} onChange={(e) => setDeliveryAddress(e.target.value)} maxLength={200} placeholder="ex. Koko, face pharmacie" className={input} /></FormFieldFeedback>
          <div className="mt-2"><FormFieldFeedback id="parcel-delivery-contact" label={parcelDirection === "send" ? "Contact destinataire" : "Votre nom et votre téléphone"} required value={deliveryContact} error={showParcelIssue("parcel-delivery-contact") ? parcelIssueFor("parcel-delivery-contact")?.message : undefined} valid={Boolean(deliveryContact.trim())}><input required value={deliveryContact} onBlur={() => touchParcelField("parcel-delivery-contact")} onChange={(e) => setDeliveryContact(e.target.value)} maxLength={80} placeholder="Nom et téléphone" className={input} /></FormFieldFeedback></div>
          <button onClick={locate} className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-card py-2.5 text-sm font-semibold"><Navigation className="size-4" />Partager la position de livraison</button>
          {geo && <p className="mt-1 text-xs text-muted-foreground">{geo}</p>}
        </div>
        <label className="mt-4 block text-xs font-semibold text-muted-foreground">Frais de livraison</label>
        <div className="mt-1 grid grid-cols-3 gap-2">
          {[500, 1000].map((v) => (
            <button key={v} onClick={() => { setFee(v); setCustom(""); }} className={`rounded-xl py-2 text-sm font-semibold ${!custom && fee === v ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground"}`}>{fcfa(v)}</button>
          ))}
          <input aria-label="Autres frais" value={custom} onChange={(e) => setCustom(e.target.value.replace(/\D/g, ""))} inputMode="numeric" placeholder="Autre" className="rounded-xl border bg-muted px-2 text-sm" />
        </div>
        <div className="mt-4 flex justify-between border-t pt-3 text-lg"><span className="font-bold">Total à payer</span><b>{fcfa(finalFee)}</b></div>
        {err && <p className="mt-2 text-sm text-destructive">{err}</p>}
        {validationAttempted && <FormValidationSummary issues={validationIssues} />}
        <button disabled={busy} onClick={submit} className="mt-3 w-full rounded-2xl bg-primary py-3.5 font-bold text-primary-foreground disabled:opacity-60">{busy ? "Envoi…" : "Rechercher un livreur"}</button>
      </Card>
    </>
  );
}

function CustomerDeliveryLocationSettings({
  location,
  loading,
  error,
  onSave,
  compact = false,
}: {
  location: CustomerDeliveryLocation | null;
  loading: boolean;
  error: string;
  onSave: (location: CustomerDeliveryLocation) => Promise<CustomerDeliveryLocation>;
  compact?: boolean;
}) {
  const initialAddress = splitDeliveryAddress(location?.address ?? "");
  const [address, setAddress] = useState(initialAddress.details);
  const [neighborhood, setNeighborhood] = useState(initialAddress.neighborhood);
  const [position, setPosition] = useState<{ lat: number; lng: number } | null>(
    location?.lat != null && location.lng != null ? { lat: location.lat, lng: location.lng } : null,
  );
  const [geoMessage, setGeoMessage] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const parts = splitDeliveryAddress(location?.address ?? "");
    setAddress(parts.details);
    setNeighborhood(parts.neighborhood);
    setPosition(location?.lat != null && location.lng != null ? { lat: location.lat, lng: location.lng } : null);
  }, [location]);

  const locate = () => {
    if (!navigator.geolocation) {
      setGeoMessage("Le GPS n'est pas disponible sur ce téléphone.");
      return;
    }
    setGeoMessage("Recherche de votre position…");
    navigator.geolocation.getCurrentPosition(
      (result) => {
        setPosition({ lat: result.coords.latitude, lng: result.coords.longitude });
        setNeighborhood("");
        setGeoMessage("Position GPS récupérée. Saisissez le nom du quartier pour l’ajouter à l’adresse.");
      },
      () => setGeoMessage("Position refusée. Autorisez le GPS ou indiquez votre adresse manuellement."),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 },
    );
  };

  const submit = async () => {
    setSaveError("");
    const deliveryAddress = composeDeliveryAddress(neighborhood, address);
    if (!deliveryAddress && !position) {
      setSaveError("Indiquez votre adresse ou partagez votre position GPS.");
      return;
    }
    if (!neighborhood.trim()) {
      setSaveError("Ajoutez le nom du quartier pour qu’il apparaisse sur l’adresse de livraison.");
      return;
    }
    setSaving(true);
    try {
      await onSave({ address: deliveryAddress, lat: position?.lat ?? null, lng: position?.lng ?? null });
      toast.success("Adresse de livraison enregistrée");
      setGeoMessage("Cette adresse et son quartier seront proposés lors de vos prochaines commandes.");
    } catch (reason) {
      setSaveError(reason instanceof Error ? reason.message : "Impossible d'enregistrer votre adresse.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card title={location ? "Mon adresse de livraison" : compact ? "Configurez votre adresse GPS" : "Enregistrer mon adresse GPS"}>
      <p className="mb-3 text-sm text-muted-foreground">
        {location
          ? "Vous pouvez la modifier à tout moment. Elle sera préremplie pour vos commandes restaurant."
          : "Enregistrez votre adresse dès maintenant ou faites-le plus tard depuis l’onglet Mes adresses."}
      </p>
      {loading && <p className="mb-2 text-xs text-muted-foreground">Chargement de votre adresse…</p>}
      <label className="mb-1 block text-xs font-semibold text-muted-foreground" htmlFor="customer-default-neighborhood">Nom du quartier</label>
      <input
        id="customer-default-neighborhood"
        value={neighborhood}
        onChange={(event) => setNeighborhood(event.target.value)}
        disabled={loading}
        maxLength={80}
        placeholder="ex. Soba, Koko"
        className="w-full rounded-xl border bg-muted px-3 py-2.5 text-sm"
      />
      <label className="mb-1 mt-3 block text-xs font-semibold text-muted-foreground" htmlFor="customer-default-address">Rue ou repère proche</label>
      <input
        id="customer-default-address"
        value={address}
        onChange={(event) => setAddress(event.target.value)}
        disabled={loading}
        maxLength={180}
        placeholder="ex. près de la pharmacie"
        className="w-full rounded-xl border bg-muted px-3 py-2.5 text-sm"
      />
      <button type="button" onClick={locate} disabled={loading} className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-secondary py-2.5 text-sm font-semibold text-secondary-foreground disabled:opacity-50">
        <Navigation className="size-4" />{position ? "Actualiser ma position GPS" : "Utiliser ma position GPS"}
      </button>
      {position && (
        <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-muted p-2.5 text-xs">
          <span>GPS : {position.lat.toFixed(5)}, {position.lng.toFixed(5)}</span>
          <button type="button" onClick={() => setPosition(null)} className="font-semibold text-primary">Retirer</button>
        </div>
      )}
      {(geoMessage || error) && <p className={`mt-2 text-xs ${error ? "text-destructive" : "text-muted-foreground"}`}>{error || geoMessage}</p>}
      {saveError && <p role="alert" className="mt-2 text-xs text-destructive">{saveError}</p>}
      <Button className="mt-3 w-full" disabled={saving || loading} onClick={() => void submit()}>
        {saving ? "Enregistrement…" : location ? "Mettre à jour mon adresse" : "Enregistrer mon adresse"}
      </Button>
    </Card>
  );
}

type CustomerDeliveryDriver = {
  name: string;
  phone: string | null;
  profilePhotoUrl: string | null;
  vehicleType: string | null;
  vehicleModel: string | null;
  vehicleRegistration: string | null;
  averageRating: number | null;
  ratingCount: number;
  deliveredCount: number;
};

function useCustomerDeliveryDriver(order: Order, session: Session) {
  const load = useServerFn(getCustomerDeliveryDriver);
  const [driver, setDriver] = useState<CustomerDeliveryDriver | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setDriver(null);
    if (!order.dbId) {
      setLoading(false);
      return () => { active = false; };
    }
    void load({ data: { code: session.code, orderId: order.dbId } })
      .then((result) => { if (active) setDriver(result); })
      .catch(() => { if (active) setDriver(null); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [load, order.dbId, order.rating, session.code]);
  return { driver, loading };
}

function formatIvorianPhone(phone: string | null) {
  if (!phone) return "Numéro non renseigné";
  const digits = phone.replace(/\D/g, "");
  const local = digits.startsWith("225") ? digits.slice(3) : digits;
  if (local.length === 10) return `+225 ${local.match(/.{1,2}/g)?.join(" ") ?? local}`;
  return phone;
}

function telephoneLink(phone: string | null) {
  return phone?.replace(/[^\d+]/g, "") ?? "";
}

function DriverAvatar({ driver, size = "size-14" }: { driver: CustomerDeliveryDriver; size?: string }) {
  return (
    <span className={`${size} shrink-0 overflow-hidden rounded-full border-2 border-success/30 bg-success/10`}>
      {driver.profilePhotoUrl
        ? <img src={driver.profilePhotoUrl} alt="" className="size-full object-cover" />
        : <span className="grid size-full place-items-center text-sm font-bold text-success">{driver.name.split(/\s+/).map((name) => name[0]).slice(0, 2).join("").toUpperCase()}</span>}
    </span>
  );
}

function CustomerDriverCard({ order, session }: { order: Order; session: Session }) {
  const { driver, loading } = useCustomerDeliveryDriver(order, session);
  const [open, setOpen] = useState(false);
  if (!order.driverCode) return null;
  const phoneHref = telephoneLink(driver?.phone ?? null);
  const vehicle = driver?.vehicleModel || (driver?.vehicleType === "moto" ? "Moto" : driver?.vehicleType);
  return (
    <section className="mt-3 rounded-2xl border border-success/20 bg-card p-3 shadow-sm sm:p-4" aria-label="Informations du livreur">
      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={() => setOpen(true)} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {driver ? <DriverAvatar driver={driver} /> : <span className="grid size-14 shrink-0 place-items-center rounded-full bg-success/10 text-success"><UserRound aria-hidden="true" className="size-6" /></span>}
          <span className="min-w-0">
            <span className="block truncate font-bold">{loading ? "Chargement du livreur…" : driver?.name ?? order.driver ?? "Votre livreur"}</span>
            <span className="block truncate text-xs text-muted-foreground">{vehicle ?? "Véhicule non renseigné"}</span>
            <span className="mt-0.5 block text-xs font-semibold text-success">{driver?.averageRating == null ? "Pas encore évalué" : `★ ${driver.averageRating.toFixed(1)} · ${driver.ratingCount} avis`}</span>
          </span>
        </button>
        {phoneHref
          ? <a href={`tel:${phoneHref}`} aria-label={`Appeler ${driver?.name ?? "le livreur"}`} className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-success px-4 text-sm font-bold text-success-foreground shadow-sm transition-colors hover:bg-success/90"><Phone aria-hidden="true" className="size-4" /><span className="hidden sm:inline">Appeler</span></a>
          : <button type="button" disabled className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-muted px-4 text-sm font-bold text-muted-foreground"><Phone aria-hidden="true" className="size-4" /><span className="hidden sm:inline">Appeler</span></button>}
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="h-[100dvh] max-h-[100dvh] max-w-none overflow-y-auto rounded-none p-5 sm:h-auto sm:max-h-[90dvh] sm:max-w-lg sm:rounded-3xl sm:p-6">
          <DialogTitle>Informations du livreur</DialogTitle>
          <DialogDescription>Les informations du livreur affecté à votre commande.</DialogDescription>
          {driver ? <>
            <div className="flex flex-col items-center gap-3 py-3 text-center">
              <DriverAvatar driver={driver} size="size-24" />
              <div><p className="text-lg font-bold">{driver.name}</p><p className="mt-1 text-sm text-muted-foreground">{vehicle ?? "Véhicule non renseigné"}</p></div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-2xl bg-success/10 p-3 text-center"><p className="text-lg font-extrabold text-success">{driver.averageRating == null ? "—" : `★ ${driver.averageRating.toFixed(1)}`}</p><p className="text-xs text-muted-foreground">Évaluations ({driver.ratingCount})</p></div>
              <div className="rounded-2xl bg-success/10 p-3 text-center"><p className="text-lg font-extrabold text-success">{driver.deliveredCount.toLocaleString("fr-FR")}</p><p className="text-xs text-muted-foreground">Courses livrées</p></div>
            </div>
            <div className="space-y-2 rounded-2xl border p-3 text-sm">
              <p><span className="font-semibold">Téléphone :</span> {formatIvorianPhone(driver.phone)}</p>
              <p><span className="font-semibold">Modèle :</span> {driver.vehicleModel || (driver.vehicleType === "moto" ? "Moto" : driver.vehicleType) || "Non renseigné"}</p>
              <p><span className="font-semibold">Immatriculation :</span> {driver.vehicleRegistration || "Non renseignée"}</p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={!driver.phone} onClick={() => {
                if (!driver.phone) return;
                void navigator.clipboard.writeText(driver.phone).then(() => toast.success("Numéro copié")).catch(() => toast.error("Copie impossible sur cet appareil"));
              }} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border px-3 text-sm font-semibold disabled:opacity-50"><Copy aria-hidden="true" className="size-4" />Copier le numéro</button>
              {phoneHref ? <a href={`tel:${phoneHref}`} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-success px-3 text-sm font-bold text-success-foreground"><Phone aria-hidden="true" className="size-4" />Appeler</a> : <span className="inline-flex min-h-11 items-center justify-center rounded-xl bg-muted px-3 text-sm text-muted-foreground">Téléphone absent</span>}
            </div>
          </> : <p className="py-8 text-center text-sm text-muted-foreground">{loading ? "Chargement…" : "La fiche du livreur est momentanément indisponible."}</p>}
        </DialogContent>
      </Dialog>
    </section>
  );
}

type ClosureStep = "arrival" | "meal" | "driver" | "thanks";

function DeliveryClosureDialog({ order, session, onDismiss }: { order: Order; session: Session; onDismiss: () => void }) {
  const saveMealReview = useServerFn(rateRestaurantOrder);
  const saveDriverReview = useServerFn(rateOrder);
  const { driver } = useCustomerDeliveryDriver(order, session);
  const mealAlreadyReviewed = (order.restaurantReviews ?? []).some((review) => review.dishId === null);
  const [step, setStep] = useState<ClosureStep>("arrival");
  const [emotion, setEmotion] = useState(0);
  const [stars, setStars] = useState(0);
  const [busy, setBusy] = useState(false);
  const [mealReviewError, setMealReviewError] = useState("");
  const emotions = [
    { rating: 1, face: "😞", label: "Pas satisfait" },
    { rating: 2, face: "😕", label: "Peut mieux faire" },
    { rating: 3, face: "😐", label: "Correct" },
    { rating: 4, face: "😋", label: "Très bon" },
    { rating: 5, face: "🤩", label: "Excellent" },
  ];
  const phoneHref = telephoneLink(driver?.phone ?? null);
  const submitMealReview = async () => {
    if (!order.dbId || !emotion) return;
    setMealReviewError("");
    setBusy(true);
    try {
      await saveMealReview({ data: {
        code: session.code,
        orderId: order.dbId,
        restaurantRating: emotion,
        restaurantReview: emotions.find((item) => item.rating === emotion)?.label ?? "",
        dishes: [],
      } });
      toast.success("Votre avis sur le repas a été enregistré");
      setStep("driver");
      void session.refresh();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Impossible d’enregistrer votre avis";
      setMealReviewError(message);
      toast.error(message);
    } finally { setBusy(false); }
  };
  const submitDriverReview = async () => {
    if (!order.dbId || !stars) return;
    setBusy(true);
    try {
      await saveDriverReview({ data: { code: session.code, id: order.dbId, rating: stars, review: "" } });
      setStep("thanks");
      void session.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Impossible d’enregistrer la note du livreur");
    } finally { setBusy(false); }
  };
  const continueFromArrival = () => setStep(order.kind === "restaurant" && !mealAlreadyReviewed ? "meal" : "driver");

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onDismiss(); }}>
      <DialogContent className="h-[100dvh] max-h-[100dvh] max-w-none overflow-y-auto rounded-none p-5 sm:h-auto sm:max-h-[90dvh] sm:max-w-lg sm:rounded-3xl sm:p-6">
        {step === "arrival" && <div className="space-y-5 text-center">
          <DialogTitle className="text-2xl">Votre livreur est arrivé !</DialogTitle>
          <DialogDescription className="text-base">Bon appétit ! À très bientôt sur VIVIS.</DialogDescription>
          <div className="mx-auto grid size-20 place-items-center rounded-full bg-success/10 text-success"><CheckCircle2 aria-hidden="true" className="size-10" /></div>
          <Button className="min-h-12 w-full" onClick={continueFromArrival}>OK</Button>
        </div>}
        {step === "meal" && <div className="space-y-5">
          <div><DialogTitle className="text-xl">Quel est votre avis sur ce repas ?</DialogTitle><DialogDescription className="mt-1">Choisissez l’émotion qui correspond le mieux à votre expérience.</DialogDescription></div>
          <div className="grid grid-cols-5 gap-2" role="group" aria-label="Émotion sur le repas">
            {emotions.map((item) => <button key={item.rating} type="button" aria-label={item.label} aria-pressed={emotion === item.rating} onClick={() => { setEmotion(item.rating); setMealReviewError(""); }} className={`flex min-h-[72px] flex-col items-center justify-center gap-1 rounded-2xl border text-3xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${emotion === item.rating ? "border-success bg-success/10" : "bg-card hover:bg-muted"}`}><span aria-hidden="true">{item.face}</span><span className="text-[10px] font-semibold text-foreground">{item.label}</span></button>)}
          </div>
          {mealReviewError && <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">{mealReviewError}</p>}
          <div className="grid grid-cols-2 gap-2"><Button variant="outline" className="min-h-11" disabled={busy} onClick={onDismiss}>Annuler</Button><Button className="min-h-11" disabled={busy || !emotion} onClick={() => void submitMealReview()}>{busy ? "Enregistrement…" : "Valider"}</Button></div>
        </div>}
        {step === "driver" && <div className="space-y-5">
          <div><DialogTitle className="text-xl">Notez la livraison de votre livreur</DialogTitle><DialogDescription className="mt-1">Votre note reste associée à cette commande.</DialogDescription></div>
          {driver && <div className="flex items-center gap-3 rounded-2xl bg-muted p-3"><DriverAvatar driver={driver} /><div><p className="font-bold">{driver.name}</p><p className="text-xs text-muted-foreground">{driver.vehicleModel || "Votre livreur VIVIS"}</p></div></div>}
          <div className="flex justify-center gap-1" role="group" aria-label="Note de la livraison">
            {[1, 2, 3, 4, 5].map((value) => <button key={value} type="button" aria-label={`${value} étoile${value > 1 ? "s" : ""}`} aria-pressed={stars === value} onClick={() => setStars(value)} className={`grid min-h-12 min-w-12 place-items-center rounded-xl text-3xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${value <= stars ? "text-amber-500" : "text-muted-foreground/35"}`}>★</button>)}
          </div>
          {phoneHref ? <a href={`tel:${phoneHref}`} className="block text-center text-sm font-semibold text-primary underline underline-offset-4">Vous n’avez pas reçu votre commande ? Appeler votre livreur</a> : <p className="text-center text-sm text-muted-foreground">Contact téléphonique indisponible.</p>}
          <div className="grid grid-cols-2 gap-2"><Button variant="outline" className="min-h-11" disabled={busy} onClick={onDismiss}>Annuler</Button><Button className="min-h-11" disabled={busy || !stars} onClick={() => void submitDriverReview()}>{busy ? "Enregistrement…" : "Valider"}</Button></div>
        </div>}
        {step === "thanks" && <div className="space-y-4 py-5 text-center"><div className="mx-auto grid size-16 place-items-center rounded-full bg-success/10 text-success"><CheckCircle2 aria-hidden="true" className="size-9" /></div><DialogTitle>Merci pour votre avis !</DialogTitle><DialogDescription>Vos retours aident la communauté VIVIS à Korhogo.</DialogDescription><Button className="min-h-11 w-full" onClick={onDismiss}>Terminer</Button></div>}
      </DialogContent>
    </Dialog>
  );
}

function ClientDeliveryClosureFlow({ orders, session }: { orders: Order[]; session: Session }) {
  const storageKey = `vivis-delivery-closure-dismissed:${session.code}`;
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
      setDismissed(Array.isArray(saved) ? saved.filter((value): value is string => typeof value === "string") : []);
    } catch { setDismissed([]); }
    setReady(true);
  }, [storageKey]);
  const pendingOrder = ready ? [...orders]
    .filter((order) => {
      if (!order.dbId || !order.driverCode || order.status === "annulee" || dismissed.includes(order.dbId)) return false;
      const delivered = order.status === "payee" || (order.kind === "restaurant" && order.restaurantStatus === "livree");
      if (!delivered) return false;
      const needsDriverReview = !order.rating;
      const needsMealReview = order.kind === "restaurant" && !(order.restaurantReviews ?? []).some((review) => review.dishId === null);
      return needsDriverReview || needsMealReview;
    })
    .sort((left, right) => Date.parse(right.deliveredAt ?? right.restaurantDeliveredAt ?? "") - Date.parse(left.deliveredAt ?? left.restaurantDeliveredAt ?? ""))[0] : null;
  const dismiss = (orderId: string) => {
    setDismissed((current) => {
      const next = [...new Set([...current, orderId])].slice(-200);
      try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* storage may be unavailable */ }
      return next;
    });
  };
  if (!pendingOrder?.dbId) return null;
  return <DeliveryClosureDialog key={pendingOrder.dbId} order={pendingOrder} session={session} onDismiss={() => dismiss(pendingOrder.dbId!)} />;
}

const VIVIS_SUPPORT_PHONE = "+2250103349989";
const VIVIS_SUPPORT_WA_NUMBER = "2250103349989";
const CLIENT_SUPPORT_SUBJECTS = ["Retard", "Article manquant", "Paiement", "Compte", "Autre"] as const;
const CLIENT_SUPPORT_FAQ = [
  { question: "Où est mon livreur ?", answer: "Ouvrez l’onglet Suivi pour voir l’état de votre commande et, lorsque le GPS est partagé, la position du livreur." },
  { question: "Comment modifier mon quartier ?", answer: "Pour une prochaine commande, choisissez le quartier dans le panier. Vous pouvez aussi modifier vos adresses enregistrées depuis Profil → Mes adresses." },
  { question: "Problème de paiement Wave / Espèces", answer: "Vérifiez le mode de paiement affiché sur la commande. Pour Wave, gardez votre référence de transfert; pour les espèces, réglez le montant indiqué à la livraison." },
  { question: "Retrouver mon Code VIVIS", answer: "Votre Code VIVIS est disponible dans Profil → Compte. Ajoutez-le à votre message pour que l’équipe retrouve rapidement votre dossier." },
] as const;

function ClientSupportContent({
  code,
  customerName,
  orders,
  initialOrderId,
}: {
  code: string;
  customerName: string;
  orders: Order[];
  initialOrderId: string | null;
}) {
  const [subject, setSubject] = useState<(typeof CLIENT_SUPPORT_SUBJECTS)[number]>("Retard");
  const [selectedOrderId, setSelectedOrderId] = useState("");
  const [description, setDescription] = useState("");
  const [formError, setFormError] = useState("");
  const [sendMessage, setSendMessage] = useState("");
  const [validationAttempted, setValidationAttempted] = useState(false);
  const [descriptionTouched, setDescriptionTouched] = useState(false);
  const recentOrders = [...orders].sort((left, right) => Date.parse(right.receivedAt ?? "") - Date.parse(left.receivedAt ?? "")).slice(0, 12);
  const selectedOrder = orders.find((order) => order.id === selectedOrderId);
  const supportOrders = selectedOrder && !recentOrders.some((order) => order.id === selectedOrder.id)
    ? [selectedOrder, ...recentOrders]
    : recentOrders;

  useEffect(() => {
    setSelectedOrderId(initialOrderId ?? "");
    setDescription("");
    setFormError("");
    setSendMessage("");
  }, [initialOrderId]);

  const orderLabel = selectedOrderId ? `Commande ${selectedOrderId}` : "Aucune commande sélectionnée";
  const contactText = `Bonjour l’équipe VIVIS, je suis ${customerName} (Code VIVIS : ${code}).${selectedOrderId ? ` J’ai besoin d’aide pour la commande ${selectedOrderId}.` : " J’ai besoin d’aide."}`;
  const contactUrl = `https://wa.me/${VIVIS_SUPPORT_WA_NUMBER}?text=${encodeURIComponent(contactText)}`;
  const submitTicket = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setValidationAttempted(true);
    const text = description.trim();
    if (text.length < 5) {
      setFormError("Décrivez le problème en quelques mots (5 caractères minimum).");
      setSendMessage("");
      focusFirstInvalidField([{ id: "client-support-description", label: "Description du problème", message: "Décrivez le problème en quelques mots (5 caractères minimum)." }]);
      return;
    }
    const ticketText = [
      "Bonjour l’équipe VIVIS, je souhaite signaler un problème.",
      `Client : ${customerName} · Code VIVIS : ${code}`,
      `Sujet : ${subject}`,
      `Commande : ${selectedOrderId || "Non concernée"}`,
      `Détail : ${text}`,
    ].join("\n");
    window.open(`https://wa.me/${VIVIS_SUPPORT_WA_NUMBER}?text=${encodeURIComponent(ticketText)}`, "_blank", "noopener,noreferrer");
    setFormError("");
    setSendMessage("WhatsApp s’ouvre avec votre signalement. Vérifiez le message puis appuyez sur Envoyer.");
  };

  return (
    <div className="client-support-panel">
      <header className="client-support-header">
        <DialogTitle className="client-support-title">Support &amp; Assistance</DialogTitle>
        <DialogDescription className="client-support-description">Une question sur une commande, un paiement ou votre compte ? Notre équipe vous accompagne.</DialogDescription>
        <div className="client-support-trust-row">
          <span className="client-support-availability"><span aria-hidden="true" />Équipe disponible à Korhogo</span>
          <span className="client-support-response">Réponse rapide</span>
        </div>
      </header>

      <section className="client-support-section" aria-labelledby="client-support-contact-title">
        <h3 id="client-support-contact-title" className="client-support-heading">Contact direct</h3>
        <div className="client-support-contact-grid">
          <a href={contactUrl} target="_blank" rel="noreferrer" className="client-support-whatsapp">
            <MessageCircle aria-hidden="true" className="size-5" />WhatsApp
          </a>
          <a href={`tel:${VIVIS_SUPPORT_PHONE}`} className="client-support-call">
            <Phone aria-hidden="true" className="size-5" />Appeler
          </a>
        </div>
        <p className="client-support-hint">Le message WhatsApp inclut votre nom et votre Code VIVIS{selectedOrderId ? ` · ${orderLabel}` : ""}.</p>
      </section>

      <section className="client-support-section" aria-labelledby="client-support-faq-title">
        <h3 id="client-support-faq-title" className="client-support-heading">Réponses rapides</h3>
        <div className="client-support-faq-list">
          {CLIENT_SUPPORT_FAQ.map((item) => (
            <details key={item.question} className="client-support-faq-item">
              <summary>{item.question}<ChevronDown aria-hidden="true" className="size-4 shrink-0" /></summary>
              <p>{item.answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="client-support-section" aria-labelledby="client-support-ticket-title">
        <h3 id="client-support-ticket-title" className="client-support-heading">Signaler un problème</h3>
        <form noValidate className="client-support-form" onSubmit={submitTicket}>
          <FormFieldFeedback id="client-support-subject" label="Sujet du problème" required value={subject} valid={Boolean(subject)}>
            <select required value={subject} onChange={(event) => setSubject(event.target.value as (typeof CLIENT_SUPPORT_SUBJECTS)[number])}>
              {CLIENT_SUPPORT_SUBJECTS.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </FormFieldFeedback>
          <FormFieldFeedback id="client-support-order" label={<>Commande concernée <span>(facultatif)</span></>} value={selectedOrderId}>
            <select value={selectedOrderId} onChange={(event) => { setSelectedOrderId(event.target.value); setSendMessage(""); }}>
              <option value="">Aucune commande</option>
              {supportOrders.map((order) => (
                <option key={order.id} value={order.id}>
                  {order.id} · {ORDER_STATUS_LABELS[order.rawStatus ?? order.status] ?? order.status}
                </option>
              ))}
            </select>
          </FormFieldFeedback>
          <FormFieldFeedback id="client-support-description" label="Expliquez brièvement votre problème" required value={description} error={(validationAttempted || descriptionTouched) && description.trim().length < 5 ? "Décrivez le problème en quelques mots (5 caractères minimum)." : undefined} valid={description.trim().length >= 5}>
            <textarea value={description} onBlur={() => setDescriptionTouched(true)} onChange={(event) => { setDescription(event.target.value); setFormError(""); setSendMessage(""); }} maxLength={500} rows={3} required placeholder="Ex. Mon livreur est en retard depuis…" />
          </FormFieldFeedback>
          <span className="client-support-counter">{description.length}/500</span>
          {formError && <p role="alert" className="client-support-error">{formError}</p>}
          {sendMessage && <p role="status" className="client-support-success">{sendMessage}</p>}
          {validationAttempted && <FormValidationSummary issues={description.trim().length < 5 ? [{ id: "client-support-description", label: "Description du problème", message: "Décrivez le problème en quelques mots (5 caractères minimum)." }] : []} />}
          <button type="submit" className="client-support-submit"><MessageCircle aria-hidden="true" className="size-4" />Envoyer le signalement</button>
          <p className="client-support-hint">Le signalement est préparé dans WhatsApp; l’envoi final se confirme dans l’application.</p>
        </form>
      </section>
    </div>
  );
}

function ClientTrack({ store, session, onSupport }: { store: Store; session: Session; onSupport: ((orderId: string) => void) | undefined }) {
  const labels = { bon: "Provisions", repas: "Repas", restaurant: "Restaurant", colis: "Colis", catalogue: "Catalogue", course: "Course" };
  const retry = () => { void session.refresh(); };
  return (
    <Card title="Mes commandes et livraisons" defaultOpen>
      {store.orderSyncError && <div role="alert" className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
        <span>{store.orderSyncError}</span>
        <button onClick={retry} className="rounded-full border border-current px-3 py-1.5 font-semibold">Réessayer</button>
      </div>}
      {!store.ordersLoaded && store.orders.length === 0 && <p role="status" className="text-sm text-muted-foreground">Chargement de vos commandes…</p>}
      {store.ordersLoaded && !store.orderSyncError && store.orders.length === 0 && <p className="text-sm text-muted-foreground">Aucune commande pour le moment.</p>}
      {store.orders.some((order) => ["bon", "en_attente", "en_livraison"].includes(order.status)) && (
        <p className="mb-3 rounded-xl bg-muted p-3 text-xs text-muted-foreground">Pour demander l’annulation d’une commande en cours, appelez l’administrateur. La masquer de l’historique ne l’annule pas.</p>
      )}
      {store.orders.map((o) => (
        <div key={o.id} className="border-b py-3 last:border-0 text-sm">
          <div className="flex items-start justify-between gap-2">
            <div><p className="text-xs font-semibold uppercase text-primary">{labels[o.kind ?? "course"]}</p><p className="font-semibold">{o.description || o.id}</p></div><Status s={o.status} />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{o.kind === "colis" ? `Livraison ${fcfa(o.fee ?? 0)}` : `${fcfa(amounts(o, store.tiers, store.products).goods)}${o.description ? ` + livraison ${fcfa(o.fee ?? 0)}` : ""}`}{o.driver ? ` · Livreur : ${o.driver}` : ""}</p>
          {o.kind === "restaurant" && <OrderInvoiceActions invoices={o.invoices} audience="client" />}
          {o.kind === "restaurant" && paymentDescription(o.paymentMode, o.paymentMethod) && (
            <p className="mt-1 text-xs font-semibold">Mode de paiement : {paymentDescription(o.paymentMode, o.paymentMethod)}</p>
          )}
          {o.kind === "colis" && o.paymentMethod && (
            <p className="mt-1 text-xs font-semibold">Paiement à la livraison : {PAYMENT_METHOD_LABELS[o.paymentMethod]}</p>
          )}
          {(o.kind === "restaurant" || o.kind === "colis") && o.paymentReference && (
            <p className="mt-1 text-xs text-muted-foreground">Référence du paiement : <span className="font-mono">{o.paymentReference}</span></p>
          )}
          {o.kind === "colis" && o.rawStatus && (
            <p aria-live="polite" className="mt-2 rounded-xl bg-muted px-3 py-2 text-xs font-medium">
              {o.rawStatus === "planifiee" ? "Votre ramassage est programmé. Le livreur sera prévenu à l’heure prévue."
                : o.rawStatus === "nouvelle" ? "Votre demande attend un livreur."
                : o.rawStatus === "acceptee" ? "Le livreur se dirige vers le point de ramassage."
                : o.rawStatus === "retiree" ? "Le colis a été ramassé et est en route vers le destinataire."
                : o.rawStatus === "livree" ? "Colis remis au destinataire. Paiement à confirmer."
                : o.rawStatus === "payee" ? "Livraison et paiement terminés."
                : o.rawStatus === "annulee" ? `Commande annulée${o.cancelReason ? ` : ${o.cancelReason}` : "."}`
                : "Mise à jour de votre livraison."}
            </p>
          )}
          {o.status === "en_livraison" && o.restaurantStatus !== "livree" && <>
            {o.kind !== "colis" && <p aria-live="polite" className="mt-3 flex items-center gap-2 rounded-xl bg-success/10 px-3 py-2 text-xs font-semibold text-success">
                <Navigation aria-hidden="true" className="size-4 shrink-0" />
                {o.kind === "restaurant" && o.restaurantStatus === "chauffeur_assigne" ? "Le livreur se dirige vers le restaurant…" : "Le livreur est en route vers votre adresse…"}
            </p>}
            <OrderGpsMap order={o} collapsible />
          </>}
          {o.kind === "restaurant" && o.deliveryConfirmationCode && o.status !== "payee" && (
            <p className="mt-2 rounded-xl bg-accent/30 px-3 py-2 text-sm font-semibold">Code à donner au livreur : {o.deliveryConfirmationCode}</p>
          )}
          <Where o={o} />
          {onSupport && (["bon", "en_attente", "en_livraison", "annulee"].includes(o.status) || o.rawStatus === "annulee") && (
            <div className="mt-2 flex justify-end">
              <button type="button" onClick={() => onSupport(o.id)} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border px-3 text-xs font-semibold text-secondary-foreground transition-colors hover:border-primary/40 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                <LifeBuoy aria-hidden="true" className="size-3.5" />Aide
              </button>
            </div>
          )}
          {o.status === "en_livraison" && o.restaurantStatus !== "livree" && o.driverCode && <CustomerDriverCard order={o} session={session} />}
          <RateOrder o={o} session={session} />
        </div>
      ))}
    </Card>
  );
}

function PurchaseOrderForm({ session, done }: { session: Session; done: () => void }) {
  const send = useServerFn(createPurchaseOrder);
  const [items, setItems] = useState([{ name: "", qty: "" }]);
  const [address, setAddress] = useState(""); const [pos, setPos] = useState<{ lat: number; lng: number } | null>(null);
  const [geo, setGeo] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const [validationAttempted, setValidationAttempted] = useState(false);
  const list = items.map((item) => ({ name: item.name.trim(), qty: item.qty.trim() || "1" })).filter((item) => item.name);
  const validationIssues: FormValidationIssue[] = [
    ...(list.length === 0 ? [{ id: "purchase-item-0", label: "Article à commander", message: "Ajoutez au moins un article." }] : []),
    ...(!address.trim() && !pos ? [{ id: "purchase-address", label: "Lieu de livraison", message: "Indiquez le lieu ou partagez la position." }] : []),
  ];
  const set = (i: number, k: "name" | "qty", v: string) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const locate = () => {
    if (!navigator.geolocation) { setGeo("Position non disponible sur ce téléphone"); return; }
    setGeo("Recherche de la position…");
    navigator.geolocation.getCurrentPosition(
      (p) => { setPos({ lat: p.coords.latitude, lng: p.coords.longitude }); setGeo("Position partagée ✓"); },
      () => setGeo("Position refusée — indiquez le lieu à la main"), { enableHighAccuracy: true, timeout: 15000 });
  };
  const submit = async () => {
    setErr("");
    setValidationAttempted(true);
    if (validationIssues.length > 0) {
      focusFirstInvalidField(validationIssues);
      return;
    }
    setBusy(true);
    try {
      await send({ data: { code: session.code, items: list, address: address.trim(), lat: pos?.lat ?? null, lng: pos?.lng ?? null } });
      setItems([{ name: "", qty: "" }]); setAddress(""); setPos(null); setGeo("");
      await session.refresh(); done();
    } catch (e) { setErr((e as Error).message || "Erreur, réessayez."); } finally { setBusy(false); }
  };
  const input = "rounded-xl border bg-muted px-3 py-2.5 text-sm";
  return (
    <Card title="Émettre un bon de commande">
      <p className="-mt-2 mb-3 text-xs text-muted-foreground">Listez ce dont votre restaurant a besoin. Le distributeur prépare la facture puis un livreur vous livre.</p>
      <div className="space-y-2">
        {items.map((x, i) => (
          <div key={i} className="grid grid-cols-[5rem_minmax(0,1fr)_auto] items-end gap-2">
            <input value={x.qty} onChange={(e) => set(i, "qty", e.target.value)} maxLength={20} placeholder="Qté" className={`${input} w-20`} />
            <FormFieldFeedback id={`purchase-item-${i}`} label={`Article ${i + 1}`} required={i === 0} value={x.name} error={validationAttempted && i === 0 && !x.name.trim() ? "Ajoutez au moins un article." : undefined} valid={Boolean(x.name.trim())}><input value={x.name} onChange={(e) => set(i, "name", e.target.value)} maxLength={60} placeholder="ex. Casier Flag" className={`${input} flex-1`} /></FormFieldFeedback>
            {items.length > 1 && <button onClick={() => setItems((xs) => xs.filter((_, j) => j !== i))} aria-label="Retirer" className="px-1 text-muted-foreground"><Trash2 className="size-4" /></button>}
          </div>
        ))}
      </div>
      <button onClick={() => setItems((xs) => [...xs, { name: "", qty: "" }])} className="mt-2 flex items-center gap-1 text-sm font-semibold text-primary"><Plus className="size-4" />Ajouter un article</button>
      <FormFieldFeedback id="purchase-address" label="Lieu de livraison" required={!pos} value={address} error={validationAttempted && !address.trim() && !pos ? "Indiquez le lieu ou partagez la position." : undefined} valid={Boolean(address.trim() || pos)}><input value={address} onChange={(e) => setAddress(e.target.value)} maxLength={200} placeholder="ex. Maquis Le Poro, Soba" className={`${input} w-full`} /></FormFieldFeedback>
      <button onClick={locate} className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-secondary py-2.5 text-sm font-semibold text-secondary-foreground"><Navigation className="size-4" />Partager ma position</button>
      {geo && <p className="mt-1 text-xs text-muted-foreground">{geo}</p>}
      {err && <p className="mt-2 text-sm text-destructive">{err}</p>}
      {validationAttempted && <FormValidationSummary issues={validationIssues} />}
      <button disabled={busy} onClick={submit} className="mt-4 w-full rounded-2xl bg-primary py-3.5 font-bold text-primary-foreground disabled:opacity-60">{busy ? "Envoi…" : "Envoyer au distributeur"}</button>
    </Card>
  );
}

function PurchaseOrders({ store, session }: { store: Store; session: Session }) {
  const issue = useServerFn(issueInvoice);
  const bons = store.orders.filter((o) => o.status === "bon");
  const [vals, setVals] = useState<Record<string, { goods: string; fee: string }>>({});
  const [busy, setBusy] = useState<string | null>(null); const [msg, setMsg] = useState("");
  const submit = async (o: Order) => {
    const v = vals[o.id]; const goods = parseInt(v?.goods ?? "", 10) || 0;
    if (!o.dbId || goods <= 0) { setMsg("Indiquez le montant de la facture."); return; }
    const fee = v?.fee ? parseInt(v.fee, 10) || 0 : deliveryFee(goods, store.tiers);
    setBusy(o.id); setMsg("");
    try { const r = await issue({ data: { code: session.code, id: o.dbId, goods, fee } }); setMsg(r.ok ? `Facture émise et transmise aux livreurs (${o.client})` : "Bon déjà traité"); await session.refresh(); }
    catch { setMsg("Erreur, réessayez."); } finally { setBusy(null); }
  };
  const input = "w-full rounded-xl border bg-card px-3 py-2 text-sm";
  return (
    <Card title={`Bons de commande reçus (${bons.length})`}>
      {bons.length === 0 && <p className="text-sm text-muted-foreground">Aucun bon en attente.</p>}
      {bons.map((o) => {
        const v = vals[o.id] ?? { goods: "", fee: "" }; const g = parseInt(v.goods, 10) || 0;
        const upd = (k: "goods" | "fee", x: string) => setVals((s) => ({ ...s, [o.id]: { ...v, [k]: x.replace(/\D/g, "") } }));
        return (
          <div key={o.id} className="mb-3 rounded-2xl bg-muted p-3">
            <div className="flex justify-between font-semibold"><span>{o.client}</span><span className="text-xs text-muted-foreground">{o.id}</span></div>
            <ul className="mt-2 space-y-0.5 text-sm">{(o.description ?? "").split(" · ").map((l, i) => <li key={i}>• {l}</li>)}</ul>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <div><label className="text-xs font-semibold text-muted-foreground">Montant facture (F)</label><input value={v.goods} onChange={(e) => upd("goods", e.target.value)} inputMode="numeric" className={input} /></div>
              <div><label className="text-xs font-semibold text-muted-foreground">Livraison (F)</label><input value={v.fee} onChange={(e) => upd("fee", e.target.value)} inputMode="numeric" placeholder={g ? String(deliveryFee(g, store.tiers)) : "auto"} className={input} /></div>
            </div>
            <button disabled={busy === o.id} onClick={() => submit(o)} className="mt-3 w-full rounded-xl bg-primary py-2.5 text-sm font-bold text-primary-foreground disabled:opacity-60">{busy === o.id ? "…" : "Émettre la facture et envoyer au livreur"}</button>
          </div>
        );
      })}
      {msg && <p className="mt-2 text-sm font-semibold text-primary">{msg}</p>}
    </Card>
  );
}
