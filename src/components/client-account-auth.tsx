import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ensureCustomerAccount } from "@/lib/access.functions";
import { supabase } from "@/integrations/supabase/client";
import { LegalConsentFields } from "@/components/legal-account-controls";
import { focusFirstInvalidField, FormFieldFeedback, FormValidationSummary, type FormValidationIssue } from "@/components/form-feedback";
import { LEGAL_PRIVACY_VERSION, LEGAL_TERMS_VERSION } from "@/lib/legal-documents";
import { APP_URL } from "@/lib/app-url";
import { SecretVisibilityButton } from "@/components/secret-visibility-button";

type AccountView = "login" | "signup";
type AccountMethod = "email" | "phone";
type AccountFieldErrors = {
  familyName: string;
  givenName: string;
  phone: string;
  email: string;
  password: string;
  otp: string;
  legalConsent: string;
};
type AuthenticatedClient = {
  role: "client";
  name: string;
  code: string;
  accountAuthenticated: true;
  loginType: "client_email" | "client_phone";
  loginIdentifier: string;
  authProvider?: "google";
};

function normalizedPhone(phone: string) {
  return phone.replace(/[\s()-]/g, "");
}

function isValidInternationalPhone(phone: string) {
  return /^\+[1-9]\d{7,14}$/.test(normalizedPhone(phone));
}

function getRateLimitSeconds(reason: unknown) {
  if (!(reason instanceof Error)) return 0;
  const match = reason.message.match(/only request this after\s+(\d+)\s+seconds?/i);
  return match ? Number(match[1]) : 0;
}

function authErrorMessage(reason: unknown, fallback: string) {
  if (!(reason instanceof Error)) return fallback;
  const message = reason.message.trim();
  if (!message || /^(?:<!doctype\s+html|<html\b)/i.test(message) || message === "HTTPError") {
    return fallback;
  }
  return message;
}

export function ClientAccountAuth({
  initialView,
  initialError = "",
  initialMethod = "email",
  initialIdentifier = "",
  initialProvider,
  onAuthenticated,
}: {
  initialView: AccountView;
  initialError?: string;
  initialMethod?: AccountMethod;
  initialIdentifier?: string;
  initialProvider?: "google";
  onAuthenticated: (user: AuthenticatedClient) => void;
}) {
  const resolveAccount = useServerFn(ensureCustomerAccount);
  const [view] = useState<AccountView>(initialView);
  const [method, setMethod] = useState<AccountMethod>(initialMethod);
  const [familyName, setFamilyName] = useState("");
  const [givenName, setGivenName] = useState("");
  const [phone, setPhone] = useState(initialMethod === "phone" ? initialIdentifier : "");
  const [postalAddress, setPostalAddress] = useState("");
  const [legalConsent, setLegalConsent] = useState(false);
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [email, setEmail] = useState(initialMethod === "email" ? initialIdentifier : "");
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [otp, setOtp] = useState("");
  const [otpVisible, setOtpVisible] = useState(true);
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);
  const [message, setMessage] = useState("");
  const [validationAttempted, setValidationAttempted] = useState(false);
  const [touchedFields, setTouchedFields] = useState<Record<string, boolean>>({});
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const phoneInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!initialIdentifier) return;
    const frame = window.requestAnimationFrame(() => {
      (initialMethod === "phone" ? phoneInputRef.current : passwordInputRef.current)
        ?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [initialIdentifier, initialMethod]);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setTimeout(
      () => setCooldownSeconds((seconds) => Math.max(0, seconds - 1)),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [cooldownSeconds]);

  const resetFeedback = () => {
    setError("");
    setMessage("");
    setValidationAttempted(false);
    setTouchedFields({});
  };

  const markTouched = (field: string) => setTouchedFields((current) => ({ ...current, [field]: true }));
  const shouldShowFieldError = (field: string) => validationAttempted || touchedFields[field];
  const emailFieldErrors: AccountFieldErrors = {
    familyName: !familyName.trim() ? "Saisissez votre nom." : "",
    givenName: !givenName.trim() ? "Saisissez votre prénom." : "",
    phone: !isValidInternationalPhone(phone)
      ? "Numéro invalide : vérifiez l’indicatif et les chiffres après +225."
      : "",
    email: !email.trim()
      ? "Saisissez votre adresse e-mail."
      : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
        ? "Saisissez une adresse e-mail valide."
        : "",
    password: !password
      ? "Saisissez votre mot de passe."
      : password.length < 6
        ? "Le mot de passe doit contenir au moins 6 caractères."
        : "",
    otp: "",
    legalConsent: !legalConsent ? "Acceptez les informations juridiques pour créer votre compte." : "",
  };
  const emailIssues: FormValidationIssue[] = [
    ...(view === "signup" ? [
      { id: "account-family-name", label: "Nom", message: emailFieldErrors.familyName },
      { id: "account-given-name", label: "Prénom", message: emailFieldErrors.givenName },
      { id: "account-phone", label: "Téléphone", message: emailFieldErrors.phone },
      { id: "account-legal-consent", label: "Consentement juridique", message: emailFieldErrors.legalConsent },
    ] : []),
    { id: "account-email", label: "Adresse e-mail", message: emailFieldErrors.email },
    { id: "account-password", label: "Mot de passe", message: emailFieldErrors.password },
  ].filter((issue) => Boolean(issue.message));
  const phoneFieldErrors: AccountFieldErrors = {
    familyName: !familyName.trim() ? "Saisissez votre nom." : "",
    givenName: !givenName.trim() ? "Saisissez votre prénom." : "",
    email: "",
    password: "",
    phone: !isValidInternationalPhone(phone)
      ? "Numéro invalide : vérifiez l’indicatif et les chiffres après +225."
      : "",
    otp: !otp.trim() ? "Saisissez le code reçu par SMS." : "",
    legalConsent: !legalConsent ? "Acceptez les informations juridiques pour créer votre compte." : "",
  };
  const phoneIssues: FormValidationIssue[] = [
    ...(view === "signup" && !otpSent ? [
      { id: "account-family-name", label: "Nom", message: phoneFieldErrors.familyName },
      { id: "account-given-name", label: "Prénom", message: phoneFieldErrors.givenName },
      { id: "account-legal-consent", label: "Consentement juridique", message: phoneFieldErrors.legalConsent },
    ] : []),
    { id: "account-phone", label: "Téléphone", message: phoneFieldErrors.phone },
    ...(otpSent ? [{ id: "account-otp", label: "Code SMS", message: phoneFieldErrors.otp }] : []),
  ].filter((issue) => Boolean(issue.message));

  const completeSignIn = async (
    accessToken: string,
    profile: { familyName: string; givenName: string; phone: string; postalAddress?: string; legalConsentAccepted?: boolean; marketingOptIn?: boolean } | undefined,
    connection: { loginType: "client_email" | "client_phone"; loginIdentifier: string; authProvider?: "google" },
  ) => {
    const account = await resolveAccount({
      data: profile ? { accessToken, profile } : { accessToken },
    });
    onAuthenticated({ ...account, accountAuthenticated: true, ...connection });
  };

  const submitEmail = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || cooldownSeconds > 0) return;
    resetFeedback();
    setValidationAttempted(true);
    const issues = view === "signup" ? emailIssues : emailIssues.filter((issue) => issue.id === "account-email" || issue.id === "account-password");
    if (issues.length > 0) {
      focusFirstInvalidField(issues);
      return;
    }

    setBusy(true);
    try {
      if (view === "signup") {
        const profile = {
          familyName: familyName.trim(),
          givenName: givenName.trim(),
          phone: normalizedPhone(phone),
          postalAddress: postalAddress.trim(),
          ...(view === "signup" ? { legalConsentAccepted: true, marketingOptIn } : {}),
        };
        const {
          data: { session: currentSession },
          error: sessionError,
        } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;
        if (
          currentSession &&
          currentSession.user.email?.trim().toLowerCase() === email.trim().toLowerCase()
        ) {
          await completeSignIn(currentSession.access_token, profile, {
            loginType: "client_email",
            loginIdentifier: email.trim(),
          });
          return;
        }

        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              family_name: familyName.trim(),
              given_name: givenName.trim(),
              full_name: `${familyName.trim()} ${givenName.trim()}`,
              phone: normalizedPhone(phone),
              postal_address: postalAddress.trim(),
              legal_consent_accepted: true,
              legal_terms_version: LEGAL_TERMS_VERSION,
              legal_privacy_version: LEGAL_PRIVACY_VERSION,
              marketing_opt_in: marketingOptIn,
            },
          },
        });
        if (authError) throw authError;
        if (data.session) {
          await completeSignIn(data.session.access_token, profile, {
            loginType: "client_email",
            loginIdentifier: email.trim(),
          });
        } else {
          setMessage(
            "Vérifiez votre adresse e-mail pour confirmer votre compte, puis connectez-vous.",
          );
        }
      } else {
        const { data, error: authError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (authError) throw authError;
        if (!data.session) throw new Error("Aucune session n’a été créée. Réessayez.");
        await completeSignIn(data.session.access_token, undefined, {
          loginType: "client_email",
          loginIdentifier: email.trim(),
        });
      }
    } catch (reason) {
      const delay = getRateLimitSeconds(reason);
      if (delay > 0) setCooldownSeconds(delay);
      else setError(authErrorMessage(reason, "Connexion impossible. Réessayez dans quelques instants."));
    } finally {
      setBusy(false);
    }
  };

  const submitPhone = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || cooldownSeconds > 0) return;
    resetFeedback();
    setValidationAttempted(true);
    const issues = phoneIssues;
    if (issues.length > 0) {
      focusFirstInvalidField(issues);
      return;
    }

    setBusy(true);
    try {
      if (!otpSent) {
        const { error: authError } = await supabase.auth.signInWithOtp({
          phone: normalizedPhone(phone),
          options: {
            shouldCreateUser: view === "signup",
            ...(view === "signup"
              ? {
                  data: {
                    family_name: familyName.trim(),
                    given_name: givenName.trim(),
                    full_name: `${familyName.trim()} ${givenName.trim()}`,
                    phone: normalizedPhone(phone),
                    postal_address: postalAddress.trim(),
                    legal_consent_accepted: true,
                    legal_terms_version: LEGAL_TERMS_VERSION,
                    legal_privacy_version: LEGAL_PRIVACY_VERSION,
                    marketing_opt_in: marketingOptIn,
                  },
                }
              : {}),
          },
        });
        if (authError) throw authError;
        setOtpSent(true);
        setMessage(`Un code de vérification a été envoyé au ${normalizedPhone(phone)}.`);
        return;
      }

      const { data, error: authError } = await supabase.auth.verifyOtp({
        phone: normalizedPhone(phone),
        token: otp.trim(),
        type: "sms",
      });
      if (authError) throw authError;
      if (!data.session) throw new Error("Aucune session n’a été créée. Vérifiez le code reçu.");
      await completeSignIn(
        data.session.access_token,
        view === "signup"
          ? {
              familyName: familyName.trim(),
              givenName: givenName.trim(),
              phone: normalizedPhone(phone),
              postalAddress: postalAddress.trim(),
              legalConsentAccepted: true,
              marketingOptIn,
            }
          : undefined,
        { loginType: "client_phone", loginIdentifier: normalizedPhone(phone) },
      );
    } catch (reason) {
      const delay = getRateLimitSeconds(reason);
      if (delay > 0) setCooldownSeconds(delay);
      else
        setError(authErrorMessage(reason, "Vérification impossible. Réessayez dans quelques instants."));
    } finally {
      setBusy(false);
    }
  };

  const changeMethod = (nextMethod: AccountMethod) => {
    setMethod(nextMethod);
    setOtpSent(false);
    setOtp("");
    resetFeedback();
  };

  const continueWithGoogle = async () => {
    if (busy) return;
    setBusy(true);
    resetFeedback();
    try {
      const { error: authError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: APP_URL },
      });
      if (authError) throw authError;
    } catch (reason) {
      setError(authErrorMessage(reason, "Connexion Google impossible. Réessayez."));
      setBusy(false);
    }
  };

  return (
    <section className="rounded-3xl bg-card p-5 text-card-foreground shadow-soft sm:p-6">
      <div className="mb-5 flex rounded-xl bg-muted p-1" aria-label="Mode de connexion client">
        <button
          type="button"
          aria-pressed={method === "email"}
          onClick={() => changeMethod("email")}
          className={`min-h-10 flex-1 rounded-lg px-3 text-sm font-semibold ${method === "email" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"}`}
        >
          E-mail
        </button>
        <button
          type="button"
          aria-pressed={method === "phone"}
          onClick={() => changeMethod("phone")}
          className={`min-h-10 flex-1 rounded-lg px-3 text-sm font-semibold ${method === "phone" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"}`}
        >
          Téléphone
        </button>
      </div>

      <h2 className="text-xl font-bold">
        {view === "signup" ? "Créer un compte client" : "Connexion client"}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Restaurants, courses et livraisons de colis, avec le même compte.
      </p>

      {method === "email" ? (
        <form noValidate className="mt-5 space-y-3" onSubmit={submitEmail}>
          {view === "signup" && (
            <>
              <FormFieldFeedback id="account-family-name" label="Nom" required value={familyName} error={shouldShowFieldError("familyName") ? emailFieldErrors.familyName : undefined} valid={Boolean(familyName.trim())}>
                <input
                  autoComplete="family-name"
                  required
                  maxLength={40}
                  value={familyName}
                  onChange={(event) => setFamilyName(event.target.value)}
                  onBlur={() => markTouched("familyName")}
                  className="min-h-11 w-full rounded-xl border bg-background px-3"
                />
              </FormFieldFeedback>
              <FormFieldFeedback id="account-given-name" label="Prénom" required value={givenName} error={shouldShowFieldError("givenName") ? emailFieldErrors.givenName : undefined} valid={Boolean(givenName.trim())}>
                <input
                  autoComplete="given-name"
                  required
                  maxLength={40}
                  value={givenName}
                  onChange={(event) => setGivenName(event.target.value)}
                  onBlur={() => markTouched("givenName")}
                  className="min-h-11 w-full rounded-xl border bg-background px-3"
                />
              </FormFieldFeedback>
              <FormFieldFeedback id="account-phone" label="Téléphone" required value={phone} error={shouldShowFieldError("phone") ? emailFieldErrors.phone : undefined} valid={isValidInternationalPhone(phone)}>
                <input
                  autoComplete="tel"
                  type="tel"
                  inputMode="tel"
                  placeholder="+225 07 00 00 00 00"
                  required
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  onBlur={() => markTouched("phone")}
                  className="min-h-11 w-full rounded-xl border bg-background px-3"
                />
              </FormFieldFeedback>
              <FormFieldFeedback id="account-postal-address" label={<>Adresse postale <span className="font-normal text-muted-foreground">(facultatif)</span></>} value={postalAddress}>
                <input
                  autoComplete="street-address"
                  maxLength={120}
                  placeholder="Ex. BP 412 Korhogo"
                  value={postalAddress}
                  onChange={(event) => setPostalAddress(event.target.value)}
                  className="min-h-11 w-full rounded-xl border bg-background px-3"
                />
              </FormFieldFeedback>
            </>
          )}
          <FormFieldFeedback id="account-email" label="Adresse e-mail" required value={email} error={shouldShowFieldError("email") ? emailFieldErrors.email : undefined} valid={Boolean(email.trim() && !emailFieldErrors.email)}>
            <input
              autoComplete="email"
              type="email"
              required
              ref={emailInputRef}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              onBlur={() => markTouched("email")}
              className="min-h-11 w-full rounded-xl border bg-background px-3 text-base"
            />
          </FormFieldFeedback>
          <FormFieldFeedback id="account-password" label="Mot de passe" required value={password} error={shouldShowFieldError("password") ? emailFieldErrors.password : undefined} valid={Boolean(password && password.length >= 6)}>
            <div className="relative mt-1">
              <input
                autoComplete={view === "signup" ? "new-password" : "current-password"}
                type={passwordVisible ? "text" : "password"}
                ref={passwordInputRef}
                minLength={6}
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                onBlur={() => markTouched("password")}
                className="min-h-11 w-full rounded-xl border bg-background px-3 pr-12 text-base"
              />
              <SecretVisibilityButton visible={passwordVisible} onToggle={() => setPasswordVisible((value) => !value)} label="le mot de passe" className="absolute right-1 top-1/2 -translate-y-1/2" />
            </div>
          </FormFieldFeedback>
          {view === "signup" && (
            <LegalConsentFields accepted={legalConsent} onAcceptedChange={setLegalConsent} marketingOptIn={marketingOptIn} onMarketingChange={setMarketingOptIn} error={shouldShowFieldError("legalConsent") ? emailFieldErrors.legalConsent : undefined} />
          )}
          {(validationAttempted || Object.values(touchedFields).some(Boolean)) && <FormValidationSummary issues={view === "signup" ? emailIssues : emailIssues.filter((issue) => issue.id === "account-email" || issue.id === "account-password")} />}
          <button
            type="submit"
            disabled={busy || cooldownSeconds > 0}
            className="min-h-11 w-full rounded-xl bg-primary px-4 font-bold text-primary-foreground disabled:opacity-60"
          >
            {busy
              ? "Veuillez patienter…"
              : cooldownSeconds > 0
                ? `Réessayez dans ${cooldownSeconds} s`
                : view === "signup"
                  ? "Créer mon compte"
                  : "Se connecter"}
          </button>
        </form>
      ) : (
        <form noValidate className="mt-5 space-y-3" onSubmit={submitPhone}>
          {view === "signup" && !otpSent && (
            <>
              <FormFieldFeedback id="account-family-name" label="Nom" required value={familyName} error={shouldShowFieldError("familyName") ? phoneFieldErrors.familyName : undefined} valid={Boolean(familyName.trim())}>
                <input
                  autoComplete="family-name"
                  required
                  maxLength={40}
                  value={familyName}
                  onChange={(event) => setFamilyName(event.target.value)}
                  onBlur={() => markTouched("familyName")}
                  className="min-h-11 w-full rounded-xl border bg-background px-3"
                />
              </FormFieldFeedback>
              <FormFieldFeedback id="account-given-name" label="Prénom" required value={givenName} error={shouldShowFieldError("givenName") ? phoneFieldErrors.givenName : undefined} valid={Boolean(givenName.trim())}>
                <input
                  autoComplete="given-name"
                  required
                  maxLength={40}
                  value={givenName}
                  onChange={(event) => setGivenName(event.target.value)}
                  onBlur={() => markTouched("givenName")}
                  className="min-h-11 w-full rounded-xl border bg-background px-3"
                />
              </FormFieldFeedback>
              <FormFieldFeedback id="account-postal-address" label={<>Adresse postale <span className="font-normal text-muted-foreground">(facultatif)</span></>} value={postalAddress}>
                <input
                  autoComplete="street-address"
                  maxLength={120}
                  placeholder="Ex. BP 412 Korhogo"
                  value={postalAddress}
                  onChange={(event) => setPostalAddress(event.target.value)}
                  className="min-h-11 w-full rounded-xl border bg-background px-3"
                />
              </FormFieldFeedback>
            </>
          )}
          <FormFieldFeedback id="account-phone" label="Téléphone" required value={phone} error={shouldShowFieldError("phone") ? phoneFieldErrors.phone : undefined} valid={isValidInternationalPhone(phone)}>
            <input
              ref={phoneInputRef}
              autoComplete="tel"
              type="tel"
              inputMode="tel"
              placeholder="+225 07 00 00 00 00"
              required
              readOnly={otpSent}
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              onBlur={() => markTouched("phone")}
              className="min-h-11 w-full rounded-xl border bg-background px-3 text-base read-only:bg-muted"
            />
          </FormFieldFeedback>
          {otpSent && (
            <FormFieldFeedback id="account-otp" label="Code reçu par SMS" required value={otp} error={shouldShowFieldError("otp") ? phoneFieldErrors.otp : undefined} valid={Boolean(otp.trim())}>
              <div className="relative mt-1">
                <input
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  type={otpVisible ? "text" : "password"}
                  pattern="[0-9]*"
                  maxLength={8}
                  required
                  value={otp}
                  onChange={(event) => setOtp(event.target.value)}
                  onBlur={() => markTouched("otp")}
                  className="min-h-11 w-full rounded-xl border bg-background px-3 pr-12 tracking-widest"
                />
                <SecretVisibilityButton visible={otpVisible} onToggle={() => setOtpVisible((value) => !value)} label="le code SMS" className="absolute right-1 top-1/2 -translate-y-1/2" />
              </div>
            </FormFieldFeedback>
          )}
          {view === "signup" && !otpSent && (
            <LegalConsentFields accepted={legalConsent} onAcceptedChange={setLegalConsent} marketingOptIn={marketingOptIn} onMarketingChange={setMarketingOptIn} error={shouldShowFieldError("legalConsent") ? phoneFieldErrors.legalConsent : undefined} />
          )}
          {(validationAttempted || Object.values(touchedFields).some(Boolean)) && <FormValidationSummary issues={phoneIssues} />}
          <button
            type="submit"
            disabled={busy || cooldownSeconds > 0}
            className="min-h-11 w-full rounded-xl bg-primary px-4 font-bold text-primary-foreground disabled:opacity-60"
          >
            {busy
              ? "Veuillez patienter…"
              : cooldownSeconds > 0
                ? `Réessayez dans ${cooldownSeconds} s`
                : otpSent
                  ? "Vérifier le code"
                  : view === "signup"
                    ? "Créer mon compte et envoyer un code"
                    : "Recevoir un code de connexion"}
          </button>
          {otpSent && (
            <button
              type="button"
              onClick={() => {
                setOtpSent(false);
                setOtp("");
                resetFeedback();
              }}
              className="w-full py-2 text-sm font-semibold text-primary"
            >
              Modifier le numéro
            </button>
          )}
        </form>
      )}

      {view === "login" && method === "email" && initialProvider === "google" && (
        <button
          type="button"
          onClick={() => void continueWithGoogle()}
          disabled={busy}
          className="mt-3 flex min-h-11 w-full cursor-pointer items-center justify-center rounded-xl border border-border bg-background px-4 font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-wait disabled:opacity-60"
        >
          {busy ? "Ouverture de Google…" : "Continuer avec Google"}
        </button>
      )}

      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      )}
      {cooldownSeconds > 0 && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          Trop de demandes successives. Réessayez dans {cooldownSeconds} seconde
          {cooldownSeconds === 1 ? "" : "s"}.
        </p>
      )}
      {message && (
        <p aria-live="polite" className="mt-3 text-sm text-muted-foreground">
          {message}
        </p>
      )}

    </section>
  );
}
