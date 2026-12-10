import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ensureCustomerAccount } from "@/lib/access.functions";
import { supabase } from "@/integrations/supabase/client";

type AccountView = "login" | "signup";
type AccountMethod = "email" | "phone";
type AuthenticatedClient = {
  role: "client";
  name: string;
  code: string;
  accountAuthenticated: true;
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
  onAuthenticated,
}: {
  initialView: AccountView;
  initialError?: string;
  onAuthenticated: (user: AuthenticatedClient) => void;
}) {
  const resolveAccount = useServerFn(ensureCustomerAccount);
  const [view] = useState<AccountView>(initialView);
  const [method, setMethod] = useState<AccountMethod>("email");
  const [familyName, setFamilyName] = useState("");
  const [givenName, setGivenName] = useState("");
  const [phone, setPhone] = useState("");
  const [postalAddress, setPostalAddress] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);
  const [message, setMessage] = useState("");
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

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
  };

  const completeSignIn = async (
    accessToken: string,
    profile?: { familyName: string; givenName: string; phone: string; postalAddress?: string },
  ) => {
    const account = await resolveAccount({
      data: profile ? { accessToken, profile } : { accessToken },
    });
    onAuthenticated({ ...account, accountAuthenticated: true });
  };

  const submitEmail = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || cooldownSeconds > 0) return;
    resetFeedback();
    if (view === "signup" && !isValidInternationalPhone(phone)) {
      setError("Saisissez un téléphone au format international, par exemple +225 07 00 00 00 00.");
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
          await completeSignIn(currentSession.access_token, profile);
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
            },
          },
        });
        if (authError) throw authError;
        if (data.session) {
          await completeSignIn(data.session.access_token, profile);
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
        await completeSignIn(data.session.access_token);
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
    if (!isValidInternationalPhone(phone)) {
      setError("Saisissez un téléphone au format international, par exemple +225 07 00 00 00 00.");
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
            }
          : undefined,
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
        <form className="mt-5 space-y-3" onSubmit={submitEmail}>
          {view === "signup" && (
            <>
              <label className="block space-y-1 text-sm font-medium">
                Nom
                <input
                  autoComplete="family-name"
                  required
                  maxLength={40}
                  value={familyName}
                  onChange={(event) => setFamilyName(event.target.value)}
                  className="min-h-11 w-full rounded-xl border bg-background px-3"
                />
              </label>
              <label className="block space-y-1 text-sm font-medium">
                Prénom
                <input
                  autoComplete="given-name"
                  required
                  maxLength={40}
                  value={givenName}
                  onChange={(event) => setGivenName(event.target.value)}
                  className="min-h-11 w-full rounded-xl border bg-background px-3"
                />
              </label>
              <label className="block space-y-1 text-sm font-medium">
                Téléphone
                <input
                  autoComplete="tel"
                  type="tel"
                  inputMode="tel"
                  placeholder="+225 07 00 00 00 00"
                  required
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  className="min-h-11 w-full rounded-xl border bg-background px-3"
                />
              </label>
              <label className="block space-y-1 text-sm font-medium">
                Adresse postale <span className="font-normal text-muted-foreground">(facultatif)</span>
                <input
                  autoComplete="street-address"
                  maxLength={120}
                  placeholder="Ex. BP 412 Korhogo"
                  value={postalAddress}
                  onChange={(event) => setPostalAddress(event.target.value)}
                  className="min-h-11 w-full rounded-xl border bg-background px-3"
                />
              </label>
            </>
          )}
          <label className="block space-y-1 text-sm font-medium">
            Adresse e-mail
            <input
              autoComplete="email"
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="min-h-11 w-full rounded-xl border bg-background px-3"
            />
          </label>
          <label className="block space-y-1 text-sm font-medium">
            Mot de passe
            <input
              autoComplete={view === "signup" ? "new-password" : "current-password"}
              type="password"
              minLength={6}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="min-h-11 w-full rounded-xl border bg-background px-3"
            />
          </label>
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
        <form className="mt-5 space-y-3" onSubmit={submitPhone}>
          {view === "signup" && !otpSent && (
            <>
              <label className="block space-y-1 text-sm font-medium">
                Nom
                <input
                  autoComplete="family-name"
                  required
                  maxLength={40}
                  value={familyName}
                  onChange={(event) => setFamilyName(event.target.value)}
                  className="min-h-11 w-full rounded-xl border bg-background px-3"
                />
              </label>
              <label className="block space-y-1 text-sm font-medium">
                Prénom
                <input
                  autoComplete="given-name"
                  required
                  maxLength={40}
                  value={givenName}
                  onChange={(event) => setGivenName(event.target.value)}
                  className="min-h-11 w-full rounded-xl border bg-background px-3"
                />
              </label>
              <label className="block space-y-1 text-sm font-medium">
                Adresse postale <span className="font-normal text-muted-foreground">(facultatif)</span>
                <input
                  autoComplete="street-address"
                  maxLength={120}
                  placeholder="Ex. BP 412 Korhogo"
                  value={postalAddress}
                  onChange={(event) => setPostalAddress(event.target.value)}
                  className="min-h-11 w-full rounded-xl border bg-background px-3"
                />
              </label>
            </>
          )}
          <label className="block space-y-1 text-sm font-medium">
            Téléphone
            <input
              autoComplete="tel"
              type="tel"
              inputMode="tel"
              placeholder="+225 07 00 00 00 00"
              required
              readOnly={otpSent}
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              className="min-h-11 w-full rounded-xl border bg-background px-3 read-only:bg-muted"
            />
          </label>
          {otpSent && (
            <label className="block space-y-1 text-sm font-medium">
              Code reçu par SMS
              <input
                autoComplete="one-time-code"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={8}
                required
                value={otp}
                onChange={(event) => setOtp(event.target.value)}
                className="min-h-11 w-full rounded-xl border bg-background px-3 tracking-widest"
              />
            </label>
          )}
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
