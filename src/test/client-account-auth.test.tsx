import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, resolveAccount } = vi.hoisted(() => ({
  auth: {
    getSession: vi.fn(),
    signUp: vi.fn(),
    signInWithPassword: vi.fn(),
    signInWithOtp: vi.fn(),
    verifyOtp: vi.fn(),
    signInWithOAuth: vi.fn(),
  },
  resolveAccount: vi.fn(),
}));

vi.mock("@tanstack/react-start", () => ({
  useServerFn: () => resolveAccount,
  createServerFn: () => ({
    inputValidator: (validate: (input: unknown) => unknown) => ({
      handler: (handler: (args: { data: unknown }) => unknown) => (args: { data: unknown }) =>
        handler({ data: validate(args.data) }),
    }),
  }),
}));
vi.mock("@/lib/access.functions", () => ({ ensureCustomerAccount: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth } }));

import { ClientAccountAuth } from "@/components/client-account-auth";
import { APP_URL } from "@/lib/app-url";

describe("Client account authentication", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
    auth.signUp.mockResolvedValue({
      data: { session: { access_token: "account-token" } },
      error: null,
    });
    auth.signInWithOtp.mockResolvedValue({ error: null });
    auth.signInWithOAuth.mockResolvedValue({ error: null });
    auth.verifyOtp.mockResolvedValue({
      data: { session: { access_token: "account-token" } },
      error: null,
    });
    resolveAccount.mockResolvedValue({
      role: "client",
      name: "Diallo Awa",
      code: "VV-CLDA26JA01",
    });
  });

  it("creates an email account and resolves its VIVIS customer identity", async () => {
    const onAuthenticated = vi.fn();
    render(<ClientAccountAuth initialView="signup" onAuthenticated={onAuthenticated} />);

    fireEvent.change(screen.getByLabelText("Nom"), { target: { value: "Diallo" } });
    fireEvent.change(screen.getByLabelText("Prénom"), { target: { value: "Awa" } });
    fireEvent.change(screen.getByLabelText("Téléphone"), {
      target: { value: "+225 07 00 00 00 00" },
    });
    fireEvent.change(screen.getByLabelText("Adresse e-mail"), {
      target: { value: "awa@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Mot de passe"), { target: { value: "secret123" } });
    fireEvent.click(screen.getAllByRole("checkbox")[0]!);
    fireEvent.click(screen.getByRole("button", { name: "Créer mon compte" }));

    await waitFor(() => {
      expect(onAuthenticated).toHaveBeenCalledWith({
        role: "client",
        name: "Diallo Awa",
        code: "VV-CLDA26JA01",
        accountAuthenticated: true,
        loginType: "client_email",
        loginIdentifier: "awa@example.com",
      });
    });
    expect(auth.signUp).toHaveBeenCalledWith({
      email: "awa@example.com",
      password: "secret123",
      options: {
        data: {
          family_name: "Diallo",
          given_name: "Awa",
          full_name: "Diallo Awa",
          phone: "+2250700000000",
          postal_address: "",
          legal_consent_accepted: true,
          legal_terms_version: "v1.0-2026-12-12",
          legal_privacy_version: "v1.0-2026-12-12",
          marketing_opt_in: false,
        },
      },
    });
    expect(resolveAccount).toHaveBeenCalledWith({
      data: {
        accessToken: "account-token",
        profile: {
          familyName: "Diallo",
          givenName: "Awa",
          phone: "+2250700000000",
          postalAddress: "",
          legalConsentAccepted: true,
          marketingOptIn: false,
        },
      },
    });
  });

  it("recovers a failed signup from the same authenticated email session", async () => {
    auth.getSession.mockResolvedValue({
      data: {
        session: {
          access_token: "account-token",
          user: { email: "awa@example.com" },
        },
      },
      error: null,
    });
    const onAuthenticated = vi.fn();
    render(<ClientAccountAuth initialView="signup" onAuthenticated={onAuthenticated} />);

    fireEvent.change(screen.getByLabelText("Nom"), { target: { value: "Diallo" } });
    fireEvent.change(screen.getByLabelText("Prénom"), { target: { value: "Awa" } });
    fireEvent.change(screen.getByLabelText("Téléphone"), {
      target: { value: "+225 07 00 00 00 00" },
    });
    fireEvent.change(screen.getByLabelText("Adresse e-mail"), {
      target: { value: "awa@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Mot de passe"), { target: { value: "secret123" } });
    fireEvent.click(screen.getAllByRole("checkbox")[0]!);
    fireEvent.click(screen.getByRole("button", { name: "Créer mon compte" }));

    await waitFor(() => {
      expect(resolveAccount).toHaveBeenCalledWith({
        data: {
          accessToken: "account-token",
          profile: {
            familyName: "Diallo",
            givenName: "Awa",
            phone: "+2250700000000",
            postalAddress: "",
            legalConsentAccepted: true,
            marketingOptIn: false,
          },
        },
      });
    });
    expect(auth.signUp).not.toHaveBeenCalled();
    expect(onAuthenticated).toHaveBeenCalledWith({
      role: "client",
      name: "Diallo Awa",
      code: "VV-CLDA26JA01",
      accountAuthenticated: true,
      loginType: "client_email",
      loginIdentifier: "awa@example.com",
    });
  });

  it("localizes auth rate limits and prevents another request during the cooldown", async () => {
    auth.signUp.mockResolvedValue({
      data: { session: null },
      error: new Error("For security purposes, you can only request this after 42 seconds."),
    });
    render(<ClientAccountAuth initialView="signup" onAuthenticated={vi.fn()} />);

    fireEvent.change(screen.getByLabelText("Nom"), { target: { value: "Diallo" } });
    fireEvent.change(screen.getByLabelText("Prénom"), { target: { value: "Awa" } });
    fireEvent.change(screen.getByLabelText("Téléphone"), {
      target: { value: "+225 07 00 00 00 00" },
    });
    fireEvent.change(screen.getByLabelText("Adresse e-mail"), {
      target: { value: "awa@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Mot de passe"), { target: { value: "secret123" } });
    fireEvent.click(screen.getAllByRole("checkbox")[0]!);
    fireEvent.click(screen.getByRole("button", { name: "Créer mon compte" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Trop de demandes successives. Réessayez dans 42 secondes.",
    );
    const submitButton = screen.getByRole("button", { name: "Réessayez dans 42 s" });
    expect(submitButton).toBeDisabled();

    fireEvent.submit(screen.getByLabelText("Adresse e-mail").closest("form")!);
    expect(auth.signUp).toHaveBeenCalledOnce();
  });

  it("creates a phone account through SMS verification", async () => {
    const onAuthenticated = vi.fn();
    render(<ClientAccountAuth initialView="signup" onAuthenticated={onAuthenticated} />);

    fireEvent.click(screen.getByRole("button", { name: "Téléphone" }));
    fireEvent.change(screen.getByLabelText("Nom"), { target: { value: "Diallo" } });
    fireEvent.change(screen.getByLabelText("Prénom"), { target: { value: "Awa" } });
    fireEvent.change(screen.getByLabelText("Téléphone"), {
      target: { value: "+225 07 00 00 00 00" },
    });
    fireEvent.click(screen.getAllByRole("checkbox")[0]!);
    fireEvent.click(screen.getByRole("button", { name: "Créer mon compte et envoyer un code" }));

    await waitFor(() => {
      expect(auth.signInWithOtp).toHaveBeenCalledWith({
        phone: "+2250700000000",
        options: {
          shouldCreateUser: true,
          data: {
            family_name: "Diallo",
            given_name: "Awa",
            full_name: "Diallo Awa",
            phone: "+2250700000000",
            postal_address: "",
            legal_consent_accepted: true,
            legal_terms_version: "v1.0-2026-12-12",
            legal_privacy_version: "v1.0-2026-12-12",
            marketing_opt_in: false,
          },
        },
      });
    });

    fireEvent.change(screen.getByLabelText("Code reçu par SMS"), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Vérifier le code" }));

    await waitFor(() => {
      expect(auth.verifyOtp).toHaveBeenCalledWith({
        phone: "+2250700000000",
        token: "123456",
        type: "sms",
      });
      expect(onAuthenticated).toHaveBeenCalledWith({
        role: "client",
        name: "Diallo Awa",
        code: "VV-CLDA26JA01",
        accountAuthenticated: true,
        loginType: "client_phone",
        loginIdentifier: "+2250700000000",
      });
      expect(resolveAccount).toHaveBeenCalledWith({
        data: {
          accessToken: "account-token",
          profile: {
            familyName: "Diallo",
            givenName: "Awa",
            phone: "+2250700000000",
            postalAddress: "",
            legalConsentAccepted: true,
            marketingOptIn: false,
          },
        },
      });
    });
  });

  it("prefills a remembered email and focuses the password without filling it", async () => {
    render(
      <ClientAccountAuth
        initialView="login"
        initialIdentifier="awa@example.com"
        initialMethod="email"
        onAuthenticated={vi.fn()}
      />,
    );

    expect(screen.getByLabelText("Adresse e-mail")).toHaveValue("awa@example.com");
    expect(screen.getByLabelText("Mot de passe")).toHaveValue("");
    await waitFor(() => expect(screen.getByLabelText("Mot de passe")).toHaveFocus());
  });

  it("prefills a remembered phone but waits for the user to request an SMS", async () => {
    render(
      <ClientAccountAuth
        initialView="login"
        initialMethod="phone"
        initialIdentifier="+2250700000000"
        onAuthenticated={vi.fn()}
      />,
    );

    expect(screen.getByLabelText("Téléphone")).toHaveValue("+2250700000000");
    expect(auth.signInWithOtp).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByLabelText("Téléphone")).toHaveFocus());

    fireEvent.click(screen.getByRole("button", { name: "Recevoir un code de connexion" }));
    await waitFor(() => expect(auth.signInWithOtp).toHaveBeenCalledWith({
      phone: "+2250700000000",
      options: { shouldCreateUser: false },
    }));
  });

  it("offers Google again for a remembered Google account", async () => {
    render(
      <ClientAccountAuth
        initialView="login"
        initialMethod="email"
        initialIdentifier="awa@example.com"
        initialProvider="google"
        onAuthenticated={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Continuer avec Google" }));
    await waitFor(() => expect(auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: { redirectTo: APP_URL },
    }));
  });
});
