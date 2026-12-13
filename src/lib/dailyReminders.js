import { t } from "./i18n.js";

async function requestPushApi(endpoint, body, language) {
  const response = await fetch(`/api/push/${endpoint}`, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.headers.get("content-type")?.includes("application/json")) {
    throw new Error(t(language, "The push API did not respond. Start and configure the push server.", "L'API push ne répond pas. Démarrez et configurez le serveur push."));
  }
  const result = await response.json();
  if (!response.ok) {
    if (response.status === 503) {
      throw new Error(t(language, "The push server is not configured yet. Add its VAPID settings.", "Le serveur push n'est pas encore configuré. Ajoutez ses paramètres VAPID."));
    }
    throw new Error(result.error || t(language, "The reminder service could not complete the request.", "Le service de rappel n'a pas pu terminer la demande."));
  }
  return result;
}

export function getPushSupportError(language) {
  if (typeof window === "undefined" || typeof navigator === "undefined"
    || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    return t(language, "This browser does not support web push notifications.", "Ce navigateur ne prend pas en charge les notifications push web.");
  }
  if (!window.isSecureContext) {
    return t(language, "Web push requires HTTPS (localhost is supported for development).", "Les notifications push nécessitent HTTPS (localhost est accepté en développement).");
  }
  return null;
}

function decodeApplicationServerKey(value) {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const encoded = value.replace(/-/g, "+").replace(/_/g, "/") + padding;
  const raw = window.atob(encoded);
  const bytes = new Uint8Array(raw.length);
  for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index);
  return bytes;
}

export async function enableDailyPush(time, language) {
  const supportError = getPushSupportError(language);
  if (supportError) throw new Error(supportError);
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    throw new Error(t(language, "Choose a valid reminder time.", "Choisissez une heure de rappel valide."));
  }

  const permission = Notification.permission === "granted"
    ? "granted"
    : await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error(t(language, "Notification permission was not granted. You can enable it in your browser settings.", "L'autorisation des notifications n'a pas été accordée. Vous pouvez l'activer dans les réglages du navigateur."));
  }

  const existingRegistration = await navigator.serviceWorker.getRegistration();
  if (!existingRegistration) {
    throw new Error(t(language, "Open the installed app over HTTPS before enabling reminders.", "Ouvrez l'application installée en HTTPS avant d'activer les rappels."));
  }
  const registration = await navigator.serviceWorker.ready;
  const { publicKey } = await requestPushApi("public-key", null, language);
  if (typeof publicKey !== "string" || !publicKey) {
    throw new Error(t(language, "The push server did not provide its public key.", "Le serveur push n'a pas fourni sa clé publique."));
  }

  const subscription = await registration.pushManager.getSubscription()
    || await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: decodeApplicationServerKey(publicKey),
    });
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  await requestPushApi("subscribe", {
    subscription: subscription.toJSON(),
    time,
    timeZone,
    language,
  }, language);
  return { enabled: true, time };
}

export async function disableDailyPush(language) {
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = registration ? await registration.pushManager.getSubscription() : null;
  if (subscription) {
    await requestPushApi("unsubscribe", { endpoint: subscription.endpoint }, language);
    const removed = await subscription.unsubscribe();
    if (!removed) {
      throw new Error(t(language, "The browser kept the push subscription. Try again.", "Le navigateur a conservé l'abonnement push. Réessayez."));
    }
  }
}

export async function reportDailyStudyActivity(language) {
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = registration ? await registration.pushManager.getSubscription() : null;
  if (!subscription) return false;
  await requestPushApi("activity", {
    endpoint: subscription.endpoint,
    language,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  }, language);
  return true;
}
