import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  ArrowRight,
  Bike,
  CheckCircle2,
  Copy,
  LocateFixed,
  MapPin,
  ShoppingBag,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { composeDeliveryAddress } from "@/lib/delivery-address";
import { ensureCustomerAccount } from "@/lib/access.functions";
import { saveCustomerDeliveryLocation } from "@/lib/location.functions";
import { supabase } from "@/integrations/supabase/client";
import { LegalConsentFields } from "@/components/legal-account-controls";
import { focusFirstInvalidField, FormFieldFeedback, FormValidationSummary, type FormValidationIssue } from "@/components/form-feedback";
import { LEGAL_PRIVACY_VERSION, LEGAL_TERMS_VERSION } from "@/lib/legal-documents";
import { APP_URL } from "@/lib/app-url";
import { SecretVisibilityButton } from "@/components/secret-visibility-button";

const signupPendingKey = "vivis_signup_pending";
const signupLegalPendingKey = "vivis_signup_legal_pending";

function readSignupLegalPending() {
  if (typeof window === "undefined") return { accepted: false, marketingOptIn: false };
  try {
    const value = JSON.parse(localStorage.getItem(signupLegalPendingKey) ?? "null") as { accepted?: boolean; marketingOptIn?: boolean } | null;
    return { accepted: value?.accepted === true, marketingOptIn: value?.marketingOptIn === true };
  } catch {
    return { accepted: false, marketingOptIn: false };
  }
}

type SignupStep = "intro" | "form" | "address" | "code";
type SignupTouchedFields = {
  familyName?: boolean;
  givenName?: boolean;
  phone?: boolean;
  email?: boolean;
  password?: boolean;
  neighborhood?: boolean;
  landmark?: boolean;
};
type SignupFieldErrors = {
  familyName: string;
  givenName: string;
  phone: string;
  email: string;
  password: string;
  legalConsent: string;
};
type SignupUser = {
  role: "client";
  name: string;
  code: string;
  accountAuthenticated: true;
  loginType: "client_email" | "client_phone";
  loginIdentifier: string;
  authProvider?: "google";
};

const welcomeSlides: { title: string; text: string; icon: LucideIcon }[] = [
  {
    title: "Bienvenue sur VIVIS !",
    text: "Vos envies, vos courses et vos livraisons réunies dans une seule application à Korhogo.",
    icon: CheckCircle2,
  },
  {
    title: "Commandez vos repas",
    text: "Découvrez les restaurants, choisissez vos plats et faites-vous livrer simplement.",
    icon: ShoppingBag,
  },
  {
    title: "Paiement simple et rapide",
    text: "Réglez par Mobile Money ou en espèces, selon ce qui vous convient.",
    icon: Wallet,
  },
  {
    title: "Livraison express",
    text: "Suivez vos commandes et retrouvez vos services VIVIS dans votre quartier.",
    icon: Bike,
  },
];

function normalizeIvoryCoastPhone(value: string) {
  const digits = value.replace(/\D/g, "");
  return `+225${digits.startsWith("225") ? digits.slice(3) : digits}`;
}

function metadataValue(metadata: Record<string, unknown>, key: string) {
  const value = metadata[key];
  return typeof value === "string" ? value.trim() : "";
}

export function CustomerSignupWizard({
  open,
  resume,
  onOpenChange,
  onSwitchToLogin,
  onAuthenticated,
}: {
  open: boolean;
  resume: boolean;
  onOpenChange: (open: boolean) => void;
  onSwitchToLogin: () => void;
  onAuthenticated: (user: SignupUser) => void;
}) {
  const resolveAccount = useServerFn(ensureCustomerAccount);
  const saveLocation = useServerFn(saveCustomerDeliveryLocation);
  const [step, setStep] = useState<SignupStep>(resume ? "form" : "intro");
  const [slideIndex, setSlideIndex] = useState(0);
  const [familyName, setFamilyName] = useState("");
  const [givenName, setGivenName] = useState("");
  const [phone, setPhone] = useState("+225 ");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [emailLocked, setEmailLocked] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [emailConfirmationPending, setEmailConfirmationPending] = useState(false);
  const [neighborhood, setNeighborhood] = useState("");
  const [landmark, setLandmark] = useState("");
  const [postalAddress, setPostalAddress] = useState("");
  const [legalConsent, setLegalConsent] = useState(() => readSignupLegalPending().accepted);
  const [marketingOptIn, setMarketingOptIn] = useState(() => readSignupLegalPending().marketingOptIn);
  const [position, setPosition] = useState<{ lat: number; lng: number } | null>(null);
  const [positionMessage, setPositionMessage] = useState("");
  const [positionBusy, setPositionBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [profileValidationAttempted, setProfileValidationAttempted] = useState(false);
  const [addressValidationAttempted, setAddressValidationAttempted] = useState(false);
  const [touchedFields, setTouchedFields] = useState<SignupTouchedFields>({});
  const [message, setMessage] = useState("");
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);
  const markTouched = (field: keyof SignupTouchedFields) => setTouchedFields((current) => ({ ...current, [field]: true }));
  const profileFieldErrors: SignupFieldErrors = {
    familyName: familyName.trim().length < 2 ? "Saisissez au moins 2 caractères pour le nom." : "",
    givenName: givenName.trim().length < 2 ? "Saisissez au moins 2 caractères pour le prénom." : "",
    phone: !/^\+225\d{10}$/.test(normalizeIvoryCoastPhone(phone)) ? "Numéro invalide : 10 chiffres requis après +225." : "",
    email: !authReady && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? "Saisissez une adresse e-mail valide." : "",
    password: !authReady && password.length < 6 ? "Le mot de passe doit contenir au moins 6 caractères." : "",
    legalConsent: !legalConsent ? "Acceptez les informations juridiques pour créer votre compte." : "",
  };
  const profileIssues: FormValidationIssue[] = [
    { id: "signup-wizard-family-name", label: "Nom", message: profileFieldErrors.familyName },
    { id: "signup-wizard-given-name", label: "Prénom", message: profileFieldErrors.givenName },
    { id: "signup-wizard-phone", label: "Téléphone", message: profileFieldErrors.phone },
    ...(!authReady ? [
      { id: "signup-wizard-email", label: "Adresse e-mail", message: profileFieldErrors.email },
      { id: "signup-wizard-password", label: "Mot de passe", message: profileFieldErrors.password },
    ] : []),
    { id: "signup-wizard-legal-consent", label: "Consentement juridique", message: profileFieldErrors.legalConsent },
  ].filter((issue) => Boolean(issue.message));
  const addressFieldErrors: { neighborhood: string; landmark: string } = {
    neighborhood: !neighborhood.trim() ? "Veuillez préciser votre quartier à Korhogo." : "",
    landmark: !landmark.trim() ? "Ajoutez un point de repère pour faciliter la livraison." : "",
  };
  const addressIssues: FormValidationIssue[] = [
    { id: "signup-wizard-neighborhood", label: "Quartier", message: addressFieldErrors.neighborhood },
    { id: "signup-wizard-landmark", label: "Point de repère", message: addressFieldErrors.landmark },
  ].filter((issue) => Boolean(issue.message));

  useEffect(() => {
    if (!open) return;
    let active = true;
    void supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (sessionError) throw sessionError;
      const session = data.session;
      if (!session || !active) return;
      const metadata = session.user.user_metadata ?? {};
      const displayName = metadataValue(metadata, "full_name") || metadataValue(metadata, "name");
      const nameParts = displayName.split(/\s+/).filter(Boolean);
      const nextFamilyName = metadataValue(metadata, "family_name") || metadataValue(metadata, "last_name") || nameParts.slice(1).join(" ");
      const nextGivenName = metadataValue(metadata, "given_name") || metadataValue(metadata, "first_name") || nameParts[0] || "";
      const nextPhone = metadataValue(metadata, "phone");
      setPostalAddress(metadataValue(metadata, "postal_address"));
      setFamilyName(nextFamilyName);
      setGivenName(nextGivenName);
      setPhone(nextPhone || "+225 ");
      setEmail(session.user.email ?? "");
      setEmailLocked(Boolean(session.user.email));
      setAuthReady(true);
      if (resume) setStep(nextFamilyName && nextGivenName && nextPhone ? "address" : "form");
    }).catch((reason) => {
      if (active) setError(reason instanceof Error ? reason.message : "Impossible de vérifier la session.");
    });
    return () => { active = false; };
  }, [open, resume]);

  const closeSignup = async () => {
    if (!emailConfirmationPending) {
      localStorage.removeItem(signupPendingKey);
      localStorage.removeItem(signupLegalPendingKey);
    }
    if (authReady) await supabase.auth.signOut().catch(() => undefined);
    onOpenChange(false);
  };

  const switchToLogin = async () => {
    localStorage.removeItem(signupPendingKey);
    localStorage.removeItem(signupLegalPendingKey);
    if (authReady) await supabase.auth.signOut().catch(() => undefined);
    onOpenChange(false);
    onSwitchToLogin();
  };

  const continueWithGoogle = async () => {
    if (busy) return;
    if (!legalConsent) {
      setProfileValidationAttempted(true);
      focusFirstInvalidField([{ id: "signup-wizard-legal-consent", label: "Consentement juridique", message: profileFieldErrors.legalConsent }]);
      return;
    }
    setError("");
    setBusy(true);
    localStorage.setItem(signupPendingKey, "true");
    localStorage.setItem(signupLegalPendingKey, JSON.stringify({ accepted: true, marketingOptIn }));
    try {
      const { error: authError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: APP_URL },
      });
      if (authError) throw authError;
    } catch (reason) {
      localStorage.removeItem(signupPendingKey);
      setError(reason instanceof Error ? reason.message : "Connexion Google impossible.");
      setBusy(false);
    }
  };

  const submitProfile = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setError("");
    setMessage("");
    setProfileValidationAttempted(true);
    if (profileIssues.length > 0) {
      focusFirstInvalidField(profileIssues);
      return;
    }
    const normalizedPhone = normalizeIvoryCoastPhone(phone);

    const profile = {
      family_name: familyName.trim(),
      given_name: givenName.trim(),
      full_name: `${familyName.trim()} ${givenName.trim()}`,
      phone: normalizedPhone,
      legal_consent_accepted: true,
      legal_terms_version: LEGAL_TERMS_VERSION,
      legal_privacy_version: LEGAL_PRIVACY_VERSION,
      marketing_opt_in: marketingOptIn,
    };
    setBusy(true);
    try {
      if (authReady) {
        const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;
        if (!sessionData.session) throw new Error("Votre session a expiré. Reconnectez-vous pour continuer.");
        const { error: updateError } = await supabase.auth.updateUser({ data: profile });
        if (updateError) throw updateError;
        localStorage.setItem(signupPendingKey, "true");
        setPhone(normalizedPhone);
        setStep("address");
        return;
      }

      localStorage.setItem(signupPendingKey, "true");
      const { data, error: authError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: APP_URL,
          data: { ...profile, legal_consent_accepted: true, legal_terms_version: LEGAL_TERMS_VERSION, legal_privacy_version: LEGAL_PRIVACY_VERSION, marketing_opt_in: marketingOptIn },
        },
      });
      if (authError) throw authError;
      setPhone(normalizedPhone);
      if (data.session) {
        setAuthReady(true);
        setEmailLocked(true);
        setStep("address");
      } else {
        setEmailConfirmationPending(true);
        setMessage("Un e-mail de confirmation vient de vous être envoyé. Confirmez votre adresse, puis revenez ici pour terminer votre inscription.");
      }
    } catch (reason) {
      localStorage.removeItem(signupPendingKey);
      setError(reason instanceof Error ? reason.message : "Création du compte impossible. Réessayez.");
    } finally {
      setBusy(false);
    }
  };

  const checkConfirmedSession = async () => {
    setError("");
    setBusy(true);
    try {
      const { data, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!data.session) throw new Error("La session n’est pas encore disponible. Ouvrez le lien de confirmation reçu par e-mail.");
      const metadata = data.session.user.user_metadata ?? {};
      const displayName = metadataValue(metadata, "full_name") || metadataValue(metadata, "name");
      const nameParts = displayName.split(/\s+/).filter(Boolean);
      setFamilyName(metadataValue(metadata, "family_name") || metadataValue(metadata, "last_name") || nameParts.slice(1).join(" "));
      setGivenName(metadataValue(metadata, "given_name") || metadataValue(metadata, "first_name") || nameParts[0] || "");
      setPhone(metadataValue(metadata, "phone"));
      setPostalAddress(metadataValue(metadata, "postal_address"));
      setEmail(data.session.user.email ?? email);
      setEmailLocked(true);
      setAuthReady(true);
      setEmailConfirmationPending(false);
      setStep(metadataValue(metadata, "phone") ? "address" : "form");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Vérification de l’e-mail impossible.");
    } finally {
      setBusy(false);
    }
  };

  const useCurrentPosition = () => {
    setPositionMessage("");
    if (!navigator.geolocation) {
      setPositionMessage("La géolocalisation n’est pas disponible sur cet appareil.");
      return;
    }
    setPositionBusy(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setPosition({ lat: coords.latitude, lng: coords.longitude });
        setPositionMessage("Votre position a été ajoutée à votre adresse de livraison.");
        setPositionBusy(false);
      },
      (reason) => {
        setPositionMessage(reason.code === reason.PERMISSION_DENIED
          ? "Autorisez la position dans les réglages de votre appareil, ou continuez en saisissant votre quartier."
          : "Position indisponible pour le moment. Vous pouvez continuer sans GPS.");
        setPositionBusy(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 },
    );
  };

  const submitAddress = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setError("");
    setAddressValidationAttempted(true);
    if (addressIssues.length > 0) {
      focusFirstInvalidField(addressIssues);
      return;
    }
    setBusy(true);
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!sessionData.session) throw new Error("Votre session a expiré. Reconnectez-vous pour continuer.");
      const normalizedPhone = normalizeIvoryCoastPhone(phone);
      const address = composeDeliveryAddress(neighborhood, landmark);
      const { error: updateError } = await supabase.auth.updateUser({
        data: {
          family_name: familyName.trim(),
          given_name: givenName.trim(),
          full_name: `${familyName.trim()} ${givenName.trim()}`,
          phone: normalizedPhone,
          postal_address: postalAddress.trim(),
          legal_consent_accepted: true,
          legal_terms_version: LEGAL_TERMS_VERSION,
          legal_privacy_version: LEGAL_PRIVACY_VERSION,
          marketing_opt_in: marketingOptIn,
          delivery_neighborhood: neighborhood.trim(),
          delivery_landmark: landmark.trim(),
        },
      });
      if (updateError) throw updateError;
      const account = await resolveAccount({
        data: {
          accessToken: sessionData.session.access_token,
          profile: { familyName: familyName.trim(), givenName: givenName.trim(), phone: normalizedPhone, postalAddress: postalAddress.trim(), legalConsentAccepted: true, marketingOptIn },
        },
      });
      await saveLocation({ data: {
        code: account.code,
        address,
        lat: position?.lat ?? null,
        lng: position?.lng ?? null,
      } });
      setCode(account.code);
      setStep("code");
      toast.success("Votre compte VIVIS est prêt");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Impossible de terminer l’inscription. Réessayez.");
    } finally {
      setBusy(false);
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
      setCopied(true);
      toast.success("Code VIVIS copié");
    } catch {
      setError("Copie impossible. Sélectionnez le code pour le copier.");
    }
  };

  const finishSignup = async () => {
    let loginType: SignupUser["loginType"] = email.trim() ? "client_email" : "client_phone";
    let loginIdentifier = email.trim() || phone.trim();
    let authProvider: SignupUser["authProvider"];
    try {
      const { data } = await supabase.auth.getSession();
      const authUser = data.session?.user;
      if (authUser) {
        const provider = typeof authUser.app_metadata?.provider === "string" ? authUser.app_metadata.provider : "";
        const isPhone = provider === "phone" || (!provider && Boolean(authUser.phone) && !authUser.email);
        loginType = isPhone ? "client_phone" : "client_email";
        loginIdentifier = isPhone ? authUser.phone ?? phone.trim() : authUser.email ?? email.trim();
        if (provider === "google") authProvider = "google";
      }
    } catch { /* The account details already entered remain a usable fallback. */ }
    localStorage.removeItem(signupPendingKey);
    localStorage.removeItem(signupLegalPendingKey);
    onAuthenticated({
      role: "client",
      name: `${familyName.trim()} ${givenName.trim()}`,
      code,
      accountAuthenticated: true,
      loginType,
      loginIdentifier,
      ...(authProvider ? { authProvider } : {}),
    });
  };

  const currentSlide = welcomeSlides[slideIndex]!;
  const SlideIcon = currentSlide.icon;
  const progressNumber = step === "intro" ? slideIndex + 1 : step === "form" ? 5 : step === "address" ? 6 : 7;
  const dialogTitle = step === "intro" ? currentSlide.title : step === "form" ? "Créer mon compte" : step === "address" ? "Votre adresse de livraison" : "Votre Code VIVIS";

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => {
      if (!nextOpen) {
        if (step === "code") finishSignup();
        else if (authReady) {
          const nextError = "Terminez l’adresse de livraison pour finaliser l’inscription.";
          setError(nextError);
          toast.info(nextError);
        }
        else void closeSignup();
      }
    }}>
      <DialogContent className="signup-wizard-dialog flex max-h-[92dvh] w-[min(calc(100vw-2rem),42rem)] max-w-[42rem] flex-col overflow-y-auto rounded-3xl border p-0">
        <DialogTitle className="sr-only">{dialogTitle}</DialogTitle>
        <DialogDescription className="sr-only">
          Inscription VIVIS en sept écrans : découverte, compte, adresse, puis code client.
        </DialogDescription>
        <div className="flex min-h-full flex-col px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(1.25rem,env(safe-area-inset-top))] sm:min-h-0 sm:px-8 sm:py-7">
          {step !== "code" && (
            <div className="mb-6 flex min-h-8 items-center gap-3 pr-12">
              <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${(progressNumber / 7) * 100}%` }} />
              </div>
              <span className="shrink-0 text-xs font-semibold text-muted-foreground">{progressNumber} / 7</span>
              {step === "intro" && (
                <button type="button" onClick={() => setStep("form")} className="shrink-0 whitespace-nowrap rounded-lg px-2 py-1 text-sm font-semibold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                  Passer
                </button>
              )}
            </div>
          )}

          {step === "intro" && (
            <div className="flex flex-1 flex-col">
              <div className="flex flex-1 flex-col items-center justify-center py-6 text-center">
                <span className="mb-6 grid size-20 place-items-center rounded-full bg-primary/10 text-primary sm:size-24">
                  <SlideIcon aria-hidden="true" className="size-10 sm:size-12" />
                </span>
                <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-primary">VIVIS · Korhogo</p>
                <h2 className="max-w-md text-2xl font-extrabold text-foreground sm:text-3xl">{currentSlide.title}</h2>
                <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground sm:text-base">{currentSlide.text}</p>
                <div className="mt-7 flex items-center gap-2" aria-label={`Écran ${slideIndex + 1} sur 4`}>
                  {welcomeSlides.map((slide, index) => (
                    <span key={slide.title} className={`size-2.5 rounded-full transition-colors ${index === slideIndex ? "bg-primary" : "bg-primary/20"}`} />
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between gap-3">
                <Button type="button" variant="outline" disabled={slideIndex === 0} onClick={() => setSlideIndex((index) => Math.max(0, index - 1))}>
                  <ArrowLeft className="size-4" /> Retour
                </Button>
                <Button type="button" onClick={() => {
                  if (slideIndex === welcomeSlides.length - 1) setStep("form");
                  else setSlideIndex((index) => Math.min(welcomeSlides.length - 1, index + 1));
                }}>
                  {slideIndex === welcomeSlides.length - 1 ? "Créer mon compte" : "Suivant"}
                  <ArrowRight className="size-4" />
                </Button>
              </div>
            </div>
          )}

          {step === "form" && (
            <div className="flex flex-1 flex-col">
              <div className="mb-5 pr-8">
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Étape 5 · Votre compte</p>
                <h2 className="mt-1 text-2xl font-extrabold text-foreground">Créer mon compte</h2>
                <p className="mt-1 text-sm text-muted-foreground">Vos informations servent à sécuriser vos commandes et vos livraisons.</p>
              </div>
              <form noValidate className="flex flex-1 flex-col gap-3" onSubmit={(event) => void submitProfile(event)}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormFieldFeedback id="signup-wizard-family-name" label="Nom" required value={familyName} error={profileValidationAttempted || touchedFields.familyName ? profileFieldErrors.familyName : undefined} valid={familyName.trim().length >= 2}>
                    <input autoComplete="family-name" required maxLength={40} value={familyName} onBlur={() => markTouched("familyName")} onChange={(event) => setFamilyName(event.target.value)} className="min-h-11 w-full rounded-xl border bg-background px-3 font-normal" />
                  </FormFieldFeedback>
                  <FormFieldFeedback id="signup-wizard-given-name" label="Prénom" required value={givenName} error={profileValidationAttempted || touchedFields.givenName ? profileFieldErrors.givenName : undefined} valid={givenName.trim().length >= 2}>
                    <input autoComplete="given-name" required maxLength={40} value={givenName} onBlur={() => markTouched("givenName")} onChange={(event) => setGivenName(event.target.value)} className="min-h-11 w-full rounded-xl border bg-background px-3 font-normal" />
                  </FormFieldFeedback>
                </div>
                <FormFieldFeedback id="signup-wizard-phone" label="Téléphone (+225)" required value={phone} error={profileValidationAttempted || touchedFields.phone ? profileFieldErrors.phone : undefined} valid={/^\+225\d{10}$/.test(normalizeIvoryCoastPhone(phone))}>
                  <input autoComplete="tel" type="tel" inputMode="tel" required maxLength={24} placeholder="+225 07 00 00 00 00" value={phone} onBlur={() => markTouched("phone")} onChange={(event) => setPhone(event.target.value)} className="min-h-11 w-full rounded-xl border bg-background px-3 font-normal" />
                </FormFieldFeedback>
                <FormFieldFeedback id="signup-wizard-email" label="Adresse e-mail" required={!authReady} value={email} error={!authReady && (profileValidationAttempted || touchedFields.email) ? profileFieldErrors.email : undefined} valid={Boolean(authReady || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))}>
                  <input autoComplete="email" type="email" required={!authReady} readOnly={emailLocked} value={email} onBlur={() => markTouched("email")} onChange={(event) => setEmail(event.target.value)} className="min-h-11 w-full rounded-xl border bg-background px-3 font-normal read-only:bg-muted" />
                </FormFieldFeedback>
                {!authReady && (
                  <FormFieldFeedback id="signup-wizard-password" label="Mot de passe" required value={password} error={profileValidationAttempted || touchedFields.password ? profileFieldErrors.password : undefined} valid={password.length >= 6}>
                    <div className="relative mt-1">
                      <input autoComplete="new-password" type={passwordVisible ? "text" : "password"} minLength={6} required value={password} onBlur={() => markTouched("password")} onChange={(event) => setPassword(event.target.value)} className="min-h-11 w-full rounded-xl border bg-background px-3 pr-12 font-normal" />
                      <SecretVisibilityButton visible={passwordVisible} onToggle={() => setPasswordVisible((value) => !value)} label="le mot de passe" className="absolute right-1 top-1/2 -translate-y-1/2" />
                    </div>
                  </FormFieldFeedback>
                )}
                <LegalConsentFields idPrefix="signup-wizard-legal-consent" accepted={legalConsent} onAcceptedChange={setLegalConsent} marketingOptIn={marketingOptIn} onMarketingChange={setMarketingOptIn} error={profileValidationAttempted ? profileFieldErrors.legalConsent : undefined} />
                {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                {message && <p role="status" className="rounded-xl bg-primary/5 p-3 text-sm text-muted-foreground">{message}</p>}
                {profileValidationAttempted && <FormValidationSummary issues={profileIssues} />}
                {emailConfirmationPending ? (
                  <Button type="button" variant="outline" disabled={busy} onClick={() => void checkConfirmedSession()} className="mt-auto min-h-11 w-full">
                    J’ai confirmé mon e-mail
                  </Button>
                ) : (
                  <Button type="submit" disabled={busy} className="mt-auto min-h-11 w-full">
                    {busy ? "Veuillez patienter…" : "Continuer"}
                  </Button>
                )}
              </form>
              {!authReady && !emailConfirmationPending && (
                <>
                  <div className="my-4 flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />ou<span className="h-px flex-1 bg-border" /></div>
                  <Button type="button" variant="outline" disabled={busy} onClick={() => void continueWithGoogle()} className="min-h-11 w-full">
                    <GoogleMark /> Continuer avec Google
                  </Button>
                </>
              )}
              <button type="button" onClick={() => void switchToLogin()} className="mt-4 cursor-pointer py-2 text-sm font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                J’ai déjà un compte · Se connecter
              </button>
            </div>
          )}

          {step === "address" && (
            <div className="flex flex-1 flex-col">
              <div className="mb-5 pr-8">
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Étape 6 · Livraison</p>
                <h2 className="mt-1 text-2xl font-extrabold text-foreground">Votre adresse à Korhogo</h2>
                <p className="mt-1 text-sm text-muted-foreground">Votre quartier et votre repère aideront le livreur à vous trouver rapidement.</p>
              </div>
              <form noValidate className="flex flex-1 flex-col gap-4" onSubmit={(event) => void submitAddress(event)}>
                <Button type="button" variant="outline" disabled={positionBusy} onClick={useCurrentPosition} className="min-h-12 w-full justify-center rounded-2xl border-primary/30 bg-primary/5 text-primary hover:bg-primary/10">
                  <LocateFixed className="size-4" />
                  {positionBusy ? "Localisation en cours…" : position ? "Position GPS ajoutée" : "Utiliser ma position actuelle"}
                </Button>
                {positionMessage && <p role="status" className="text-sm text-muted-foreground">{positionMessage}</p>}
                <FormFieldFeedback id="signup-wizard-neighborhood" label="Quartier" required value={neighborhood} error={addressValidationAttempted || touchedFields.neighborhood ? addressFieldErrors.neighborhood : undefined} valid={Boolean(neighborhood.trim())}>
                  <input autoComplete="address-level3" required maxLength={80} placeholder="Ex. Koko, Commerce, Résidentiel 1" value={neighborhood} onBlur={() => markTouched("neighborhood")} onChange={(event) => setNeighborhood(event.target.value)} className="min-h-11 w-full rounded-xl border bg-background px-3 font-normal" />
                </FormFieldFeedback>
                <FormFieldFeedback id="signup-wizard-landmark" label="Point de repère" required value={landmark} error={addressValidationAttempted || touchedFields.landmark ? addressFieldErrors.landmark : undefined} valid={Boolean(landmark.trim())}>
                  <input required maxLength={100} placeholder="Ex. en face de la pharmacie" value={landmark} onBlur={() => markTouched("landmark")} onChange={(event) => setLandmark(event.target.value)} className="min-h-11 w-full rounded-xl border bg-background px-3 font-normal" />
                </FormFieldFeedback>
                <FormFieldFeedback id="signup-wizard-postal-address" label={<>Adresse postale <span className="font-normal text-muted-foreground">(facultatif)</span></>} value={postalAddress}>
                  <input maxLength={120} placeholder="Ex. BP 412 Korhogo" value={postalAddress} onChange={(event) => setPostalAddress(event.target.value)} className="min-h-11 w-full rounded-xl border bg-background px-3 font-normal" />
                </FormFieldFeedback>
                {position && <p className="rounded-xl bg-muted px-3 py-2 text-xs text-muted-foreground">Coordonnées GPS enregistrées pour aider à la livraison.</p>}
                {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                {addressValidationAttempted && <FormValidationSummary issues={addressIssues} />}
                <div className="mt-auto flex items-center justify-between gap-3 pt-4">
                  <Button type="button" variant="outline" onClick={() => setStep("form")}><ArrowLeft className="size-4" /> Retour</Button>
                  <Button type="submit" disabled={busy}>
                    {busy ? "Création du code…" : "Valider mon adresse"}
                    {!busy && <ArrowRight className="size-4" />}
                  </Button>
                </div>
              </form>
            </div>
          )}

          {step === "code" && (
            <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
              <span className="mb-5 grid size-20 place-items-center rounded-full bg-success/10 text-success">
                <CheckCircle2 aria-hidden="true" className="size-11" />
              </span>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Étape 7 · Compte validé</p>
              <h2 className="mt-2 text-2xl font-extrabold text-foreground">Bienvenue sur VIVIS, {givenName.trim()} !</h2>
              <p className="mt-2 max-w-md text-sm text-muted-foreground">Votre code client unique est prêt. Vous le retrouverez à tout moment dans votre profil.</p>
              <div className="mt-6 flex w-full max-w-sm items-center justify-between gap-3 rounded-2xl border-2 border-primary/25 bg-primary/5 p-4">
                <span className="font-mono text-2xl font-extrabold tracking-[0.18em] text-primary">{code}</span>
                <Button type="button" variant="outline" onClick={() => void copyCode()}>
                  {copied ? <CheckCircle2 className="size-4" /> : <Copy className="size-4" />}
                  {copied ? "Copié" : "Copier le code"}
                </Button>
              </div>
              {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
              <Button type="button" onClick={finishSignup} className="mt-7 min-h-11 w-full max-w-sm">
                Accéder à mon accueil
                <ArrowRight className="size-4" />
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" className="size-5">
      <path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.7c3.9-3.6 6-8.8 6-15Z" />
      <path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.8l-6.7-5.1c-1.8 1.2-4 2-6.8 2-5.2 0-9.6-3.5-11.2-8.2H5.9v5.2A20 20 0 0 0 24 44Z" />
      <path fill="#FBBC05" d="M12.8 27.9a12 12 0 0 1 0-7.8v-5.2H5.9a20 20 0 0 0 0 18.2l6.9-5.2Z" />
      <path fill="#EA4335" d="M24 11.9c3 0 5.6 1 7.7 3.1l5.8-5.8C34 5.8 29.5 4 24 4A20 20 0 0 0 5.9 14.9l6.9 5.2c1.6-4.7 6-8.2 11.2-8.2Z" />
    </svg>
  );
}
