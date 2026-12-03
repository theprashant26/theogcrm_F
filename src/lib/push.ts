import { api, ensureOk, unwrap } from "../api/client";
import type { NotificationSettings } from "../api/types";

/** Where this browser stands with push alerts, in the order the questions are asked. */
export type PushState = "unsupported" | "needs-install" | "not-ready" | "blocked" | "off" | "on";

export function isPushSupported(): boolean {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

/** iPhone and iPad (iPadOS reports itself as a Mac with a touch screen). */
export function isIos(userAgent: string, touchPoints: number): boolean {
  return /iPad|iPhone|iPod/.test(userAgent) || (userAgent.includes("Macintosh") && touchPoints > 1);
}

function isStandalone(): boolean {
  return matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function describePushState(input: {
  supported: boolean;
  ios: boolean;
  standalone: boolean;
  serverReady: boolean;
  permission: NotificationPermission | "unknown";
  thisBrowserOn: boolean;
}): PushState {
  if (!input.supported) return input.ios && !input.standalone ? "needs-install" : "unsupported";
  if (!input.serverReady) return "not-ready";
  if (input.permission === "denied") return "blocked";
  return input.thisBrowserOn && input.permission === "granted" ? "on" : "off";
}

export function pushState(settings: NotificationSettings | undefined): PushState {
  const supported = isPushSupported();
  return describePushState({
    supported,
    ios: typeof navigator !== "undefined" && isIos(navigator.userAgent, navigator.maxTouchPoints ?? 0),
    standalone: typeof window !== "undefined" && isStandalone(),
    serverReady: Boolean(settings?.push_ready),
    permission: supported ? Notification.permission : "unknown",
    thisBrowserOn: Boolean(settings?.devices.some((d) => d.current)),
  });
}

/** The VAPID public key, as pushManager.subscribe wants it. */
export function urlBase64ToUint8Array(value: string): Uint8Array<ArrayBuffer> {
  const padded = value + "=".repeat((4 - (value.length % 4)) % 4);
  const raw = atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

function sameKey(subscription: PushSubscription, publicKey: string): boolean {
  const key = subscription.options.applicationServerKey;
  if (!key) return true;
  const a = new Uint8Array(key);
  const b = urlBase64ToUint8Array(publicKey);
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

async function registration(): Promise<ServiceWorkerRegistration> {
  await navigator.serviceWorker.register("/sw.js");
  return navigator.serviceWorker.ready;
}

async function save(subscription: PushSubscription, refreshOnly: boolean) {
  const { endpoint, keys } = subscription.toJSON();
  return unwrap(
    api.POST("/api/v1/push-subscriptions", {
      body: { endpoint: endpoint!, keys: { p256dh: keys!.p256dh, auth: keys!.auth }, refresh_only: refreshOnly },
    }),
  );
}

export class PushBlocked extends Error {}

/** After the person clicks "Turn on": ask the browser, subscribe, and tell the server. */
export async function turnOn(publicKey: string) {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new PushBlocked("Alerts weren't allowed.");
  const reg = await registration();
  let subscription = await reg.pushManager.getSubscription();
  if (subscription && !sameKey(subscription, publicKey)) {
    await subscription.unsubscribe(); // made for another server key: it can't receive ours
    subscription = null;
  }
  subscription ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) });
  return save(subscription, false);
}

/** Turning alerts off here, and on sign-out, so the next person on this browser doesn't get them. */
export async function turnOff(): Promise<void> {
  if (!isPushSupported()) return;
  const reg = await navigator.serviceWorker.getRegistration();
  const subscription = reg ? await reg.pushManager.getSubscription() : null;
  if (!subscription) return;
  await ensureOk(api.POST("/api/v1/push-subscriptions/remove", { body: { endpoint: subscription.endpoint } })).catch(() => undefined);
  await subscription.unsubscribe();
}

/** When the app opens: re-link this browser to the current sign-in, if this person turned it on before. */
export async function relink(publicKey: string): Promise<boolean> {
  if (!isPushSupported() || Notification.permission !== "granted") return false;
  const reg = await navigator.serviceWorker.getRegistration();
  const subscription = reg ? await reg.pushManager.getSubscription() : null;
  if (!subscription || !sameKey(subscription, publicKey)) return false;
  try {
    await save(subscription, true);
    return true;
  } catch {
    return false;
  }
}

export function pushErrorText(error: unknown, apiMessage: (e: unknown) => string): string {
  if (error instanceof PushBlocked) return "The browser didn't allow alerts. You can allow them in the site settings next to the address bar.";
  if (error instanceof DOMException) {
    // Chrome refuses push in incognito windows even when alerts are allowed, and says "permission denied".
    if (error.name === "NotAllowedError" && "Notification" in window && Notification.permission === "granted") {
      return "Private (incognito) windows can't get alerts. Open OG CRM in a normal window and turn them on there.";
    }
    return `This browser couldn't turn on alerts (${error.message || error.name}).`;
  }
  return apiMessage(error);
}
