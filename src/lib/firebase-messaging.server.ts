import { createSign } from "node:crypto";
import { createServerOnlyFn } from "@tanstack/react-start";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const FCM_SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
const FCM_API = "https://fcm.googleapis.com/v1/projects";
const TOKEN_GRANT = "urn:ietf:params:oauth:grant-type:jwt-bearer";

type FirebaseServiceAccount = {
  type: "service_account";
  project_id: string;
  client_email: string;
  private_key: string;
};

type OAuthTokenResponse = {
  access_token?: string;
  expires_in?: number;
  error?: string;
};

export type FirebaseSendResult = {
  ok: boolean;
  status: number;
  body: string;
};

let cachedAccessToken: { value: string; expiresAt: number } | null = null;
let accessTokenRequest: Promise<string> | null = null;

function readServiceAccount(): FirebaseServiceAccount {
  const raw = process.env["FIREBASE_SERVICE_ACCOUNT_JSON"];
  if (!raw) {
    throw new Error("Firebase push is not configured: add FIREBASE_SERVICE_ACCOUNT_JSON to the server environment.");
  }

  let account: Partial<FirebaseServiceAccount>;
  try {
    account = JSON.parse(raw) as Partial<FirebaseServiceAccount>;
  } catch {
    throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON must contain the Firebase service account JSON.");
  }

  if (
    account.type !== "service_account"
    || typeof account.project_id !== "string"
    || typeof account.client_email !== "string"
    || typeof account.private_key !== "string"
  ) {
    throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON is missing the service account project, email, or private key.");
  }

  const browserProjectId = process.env["VITE_FIREBASE_PROJECT_ID"];
  if (browserProjectId && browserProjectId !== account.project_id) {
    throw new Error("Firebase browser configuration and service account refer to different projects.");
  }

  return account as FirebaseServiceAccount;
}

function encodeJwtPart(value: object) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

async function requestAccessToken(account: FirebaseServiceAccount) {
  const now = Math.floor(Date.now() / 1000);
  const unsignedAssertion = [
    encodeJwtPart({ alg: "RS256", typ: "JWT" }),
    encodeJwtPart({
      iss: account.client_email,
      scope: FCM_SCOPE,
      aud: TOKEN_URL,
      iat: now,
      exp: now + 3600,
    }),
  ].join(".");

  const signer = createSign("RSA-SHA256");
  signer.update(unsignedAssertion);
  signer.end();
  const assertion = `${unsignedAssertion}.${signer.sign(account.private_key, "base64url")}`;

  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: TOKEN_GRANT, assertion }),
  });
  const tokenResponse = await response.json().catch(() => ({})) as OAuthTokenResponse;
  if (!response.ok || !tokenResponse.access_token) {
    const code = tokenResponse.error ? ` (${tokenResponse.error})` : "";
    throw new Error(`Firebase service account authentication failed${code}.`);
  }

  cachedAccessToken = {
    value: tokenResponse.access_token,
    expiresAt: Date.now() + Math.max(0, (tokenResponse.expires_in ?? 3600) - 60) * 1000,
  };
  return tokenResponse.access_token;
}

async function getAccessToken() {
  if (cachedAccessToken && cachedAccessToken.expiresAt > Date.now()) return cachedAccessToken.value;
  if (!accessTokenRequest) {
    accessTokenRequest = requestAccessToken(readServiceAccount()).finally(() => {
      accessTokenRequest = null;
    });
  }
  return accessTokenRequest;
}

export const ensureFirebaseMessagingConfigured = createServerOnlyFn(async () => {
  await getAccessToken();
});

export const sendFirebaseMessage = createServerOnlyFn(async (
  message: Record<string, unknown>,
): Promise<FirebaseSendResult> => {
  const account = readServiceAccount();
  const accessToken = await getAccessToken();
  const response = await fetch(`${FCM_API}/${encodeURIComponent(account.project_id)}/messages:send`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json; charset=utf-8",
    },
    body: JSON.stringify({ message }),
  });

  return { ok: response.ok, status: response.status, body: await response.text() };
});

export function isUnregisteredFirebaseToken(body: string) {
  try {
    const response = JSON.parse(body) as {
      error?: {
        details?: Array<{
          errorCode?: string;
          fieldViolations?: Array<{ field?: string }>;
        }>;
      };
    };
    return response.error?.details?.some((detail) =>
      detail.errorCode === "UNREGISTERED"
      || detail.fieldViolations?.some((violation) => violation.field === "message.token"),
    ) ?? false;
  } catch {
    return /\bUNREGISTERED\b/.test(body);
  }
}
