import { getApps, initializeApp } from "firebase/app";
import { getMessaging, getToken, isSupported, onMessage, type MessagePayload } from "firebase/messaging";

const appId = import.meta.env["VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_APP_ID"];
const vapidKey = import.meta.env["VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_VAPID_KEY"];
const firebaseConfig = {
  apiKey: import.meta.env["VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_WEB_API_KEY"],
  projectId: import.meta.env["VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_PROJECT_ID"],
  appId,
  messagingSenderId: appId?.split(":")[1] ?? "",
};

export type PushResult = { status: "registered"; token: string } | { status: "not-configured" | "unsupported" | "open-in-new-tab" | "denied" };

function messagingApp() {
  return getApps().find((app) => app.name === "vivis-push") ?? initializeApp(firebaseConfig, "vivis-push");
}

async function getPushServiceWorker() {
  const query = new URLSearchParams(firebaseConfig).toString();
  return navigator.serviceWorker.register(`/firebase-messaging-sw.js?${query}`, { scope: "/" });
}

export async function listenForForegroundPush(
  handler: (payload: MessagePayload, registration: ServiceWorkerRegistration) => void | Promise<void>,
) {
  if (!firebaseConfig.apiKey || !firebaseConfig.projectId || !appId || !vapidKey || !firebaseConfig.messagingSenderId) return () => {};
  if (!(await isSupported())) return () => {};
  const registration = await getPushServiceWorker();
  return onMessage(getMessaging(messagingApp()), (payload) => {
    void handler(payload, registration);
  });
}

// Must be called from a click: browsers ignore permission requests without a user gesture.
export async function enablePush(): Promise<PushResult> {
  if (!firebaseConfig.apiKey || !firebaseConfig.projectId || !appId || !vapidKey || !firebaseConfig.messagingSenderId) return { status: "not-configured" };
  if (!("Notification" in window) || !(await isSupported())) return { status: "unsupported" };
  if (window.top !== window.self) return { status: "open-in-new-tab" };
  const permission = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
  if (permission !== "granted") return { status: "denied" };
  const serviceWorkerRegistration = await getPushServiceWorker();
  const token = await getToken(getMessaging(messagingApp()), { vapidKey, serviceWorkerRegistration });
  return token ? { status: "registered", token } : { status: "denied" };
}
