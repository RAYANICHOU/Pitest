import "dotenv/config";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import webPush from "web-push";
import { handleCoachRequest } from "./lib/coach.js";

const root = path.dirname(fileURLToPath(import.meta.url));
const distDirectory = path.join(root, "dist");
const dataDirectory = path.resolve(process.env.PUSH_DATA_DIR || path.join(root, ".data"));
const subscriptionsPath = path.join(dataDirectory, "push-subscriptions.json");
const port = Number(process.env.PORT || 8787);
const host = process.env.HOST || "0.0.0.0";
const vapidPublicKey = process.env.VAPID_PUBLIC_KEY || "";
const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY || "";
const vapidSubject = process.env.VAPID_SUBJECT || "";
const hasAnyVapidSetting = Boolean(vapidPublicKey || vapidPrivateKey || vapidSubject);
const hasAllVapidSettings = Boolean(vapidPublicKey && vapidPrivateKey && vapidSubject);

if (hasAnyVapidSetting && !hasAllVapidSettings) {
  throw new Error("Set VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, and VAPID_SUBJECT together.");
}

if (hasAllVapidSettings) {
  webPush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
}

await mkdir(dataDirectory, { recursive: true });

async function loadSubscriptions() {
  let contents;
  try {
    contents = await readFile(subscriptionsPath, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return new Map();
    throw error;
  }

  const records = JSON.parse(contents);
  if (!Array.isArray(records)) throw new Error("Push subscription storage must contain an array.");
  const subscriptions = new Map();
  for (const record of records) {
    const endpoint = record?.subscription?.endpoint;
    if (!isValidPushSubscription(record?.subscription)
      || !isValidTime(record.time)
      || !isValidTimeZone(record.timeZone)) {
      throw new Error("Push subscription storage contains an invalid record.");
    }
    subscriptions.set(endpoint, record);
  }
  return subscriptions;
}

let subscriptions = await loadSubscriptions();

async function saveSubscriptions() {
  const temporaryPath = `${subscriptionsPath}.tmp`;
  await writeFile(temporaryPath, JSON.stringify([...subscriptions.values()], null, 2), { mode: 0o600 });
  await rename(temporaryPath, subscriptionsPath);
}

function getLocalDateTime(timeZone, date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return {
    date: `${values.year}-${values.month}-${values.day}`,
    time: `${values.hour}:${values.minute}`,
  };
}

function isValidTime(value) {
  if (typeof value !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return false;
  return true;
}

function isWithinReminderWindow(scheduledTime, currentTime) {
  const toMinutes = (value) => {
    const [hours, minutes] = value.split(":").map(Number);
    return hours * 60 + minutes;
  };
  const minutesAfterReminder = toMinutes(currentTime) - toMinutes(scheduledTime);
  return minutesAfterReminder >= 0 && minutesAfterReminder < 5;
}

function isValidTimeZone(value) {
  if (typeof value !== "string" || !value) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch (error) {
    if (error instanceof RangeError) return false;
    throw error;
  }
}

function isValidPushSubscription(value) {
  if (!value || typeof value.endpoint !== "string" || !value.keys) return false;
  try {
    return new URL(value.endpoint).protocol === "https:"
      && typeof value.keys.p256dh === "string"
      && typeof value.keys.auth === "string";
  } catch (error) {
    if (error instanceof TypeError) return false;
    throw error;
  }
}

function sameOriginOnly(request, response, next) {
  const origin = request.get("origin");
  if (!origin) return next();
  const expectedOrigin = `${request.protocol}://${request.get("host")}`;
  if (origin === expectedOrigin) return next();
  return response.status(403).json({ error: "Push requests must use the app's origin." });
}

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", process.env.TRUST_PROXY === "true");
app.use(express.json({ limit: "16kb" }));
app.use("/api/push", sameOriginOnly);
app.use("/api/coach", sameOriginOnly);

app.get("/api/push/public-key", (_request, response) => {
  if (!hasAllVapidSettings) {
    return response.status(503).json({ error: "Push notifications are not configured on this server." });
  }
  return response.json({ publicKey: vapidPublicKey });
});

app.post("/api/push/subscribe", async (request, response, next) => {
  if (!hasAllVapidSettings) {
    return response.status(503).json({ error: "Push notifications are not configured on this server." });
  }

  const { subscription, time, timeZone, language } = request.body || {};
  if (!isValidPushSubscription(subscription) || !isValidTime(time) || !isValidTimeZone(timeZone)) {
    return response.status(400).json({ error: "A valid push subscription, local time, and time zone are required." });
  }

  const previous = subscriptions.get(subscription.endpoint);
  subscriptions.set(subscription.endpoint, {
    subscription: {
      endpoint: subscription.endpoint,
      keys: { p256dh: subscription.keys.p256dh, auth: subscription.keys.auth },
    },
    time,
    timeZone,
    language: language === "fr" ? "fr" : "en",
    lastSentDate: previous?.lastSentDate || null,
    lastStudiedDate: previous?.lastStudiedDate || null,
  });

  try {
    await saveSubscriptions();
    return response.json({ saved: true });
  } catch (error) {
    subscriptions.delete(subscription.endpoint);
    if (previous) subscriptions.set(subscription.endpoint, previous);
    return next(error);
  }
});

app.post("/api/push/unsubscribe", async (request, response, next) => {
  const { endpoint } = request.body || {};
  if (typeof endpoint !== "string") {
    return response.status(400).json({ error: "A subscription endpoint is required." });
  }

  const previous = subscriptions.get(endpoint);
  if (!previous) return response.json({ removed: true });
  subscriptions.delete(endpoint);

  try {
    await saveSubscriptions();
    return response.json({ removed: true });
  } catch (error) {
    subscriptions.set(endpoint, previous);
    return next(error);
  }
});

app.post("/api/push/activity", async (request, response, next) => {
  const { endpoint, language, timeZone } = request.body || {};
  if (typeof endpoint !== "string" || !isValidTimeZone(timeZone)) {
    return response.status(400).json({ error: "A subscription endpoint and valid time zone are required." });
  }

  const record = subscriptions.get(endpoint);
  if (!record) return response.status(404).json({ error: "The push subscription was not found." });
  const previous = { lastStudiedDate: record.lastStudiedDate, timeZone: record.timeZone, language: record.language };
  record.timeZone = timeZone;
  record.language = language === "fr" ? "fr" : "en";
  record.lastStudiedDate = getLocalDateTime(timeZone).date;

  try {
    await saveSubscriptions();
    return response.json({ recorded: true });
  } catch (error) {
    Object.assign(record, previous);
    return next(error);
  }
});

app.post("/api/coach", async (request, response) => {
  const result = await handleCoachRequest(request.body, { clientIp: request.ip });
  return response.status(result.status).json(result.body);
});

let dispatchingReminders = false;
async function sendDueReminders() {
  if (!hasAllVapidSettings || dispatchingReminders) return;
  dispatchingReminders = true;
  let changed = false;

  try {
    const now = new Date();
    for (const [endpoint, record] of subscriptions) {
      const localTime = getLocalDateTime(record.timeZone, now);
      if (!isWithinReminderWindow(record.time, localTime.time)
        || record.lastSentDate === localTime.date
        || record.lastStudiedDate === localTime.date) continue;

      const isFrench = record.language === "fr";
      const payload = JSON.stringify({
        title: isFrench ? "Rappel de révision" : "Study reminder",
        body: isFrench ? "Une courte session de révision vous attend." : "A short study session is waiting for you.",
        url: "/",
      });

      try {
        await webPush.sendNotification(record.subscription, payload, { TTL: 3600, urgency: "normal" });
        record.lastSentDate = localTime.date;
        changed = true;
      } catch (error) {
        if (error.statusCode === 404 || error.statusCode === 410) {
          subscriptions.delete(endpoint);
          changed = true;
        } else {
          console.error("Could not send scheduled push reminder:", error);
        }
      }
    }

    if (changed) await saveSubscriptions();
  } finally {
    dispatchingReminders = false;
  }
}

app.use(express.static(distDirectory));
app.get("*", (_request, response, next) => {
  response.sendFile(path.join(distDirectory, "index.html"), (error) => {
    if (error) next(error);
  });
});

app.use((error, _request, response, _next) => {
  console.error("Push server request failed:", error);
  if (response.headersSent) return;
  return response.status(500).json({ error: "The server could not complete the request." });
});

const server = app.listen(port, host, () => {
  console.info(`Pilot Prep push server listening on ${host}:${port}`);
  if (!hasAllVapidSettings) console.warn("Push reminders are disabled until VAPID settings are configured.");
});

const reminderTimer = setInterval(() => {
  sendDueReminders().catch((error) => console.error("Push reminder scheduler failed:", error));
}, 30_000);
reminderTimer.unref();
sendDueReminders().catch((error) => console.error("Push reminder scheduler failed:", error));

function shutdown() {
  clearInterval(reminderTimer);
  server.close((error) => {
    if (error) {
      console.error("Push server shutdown failed:", error);
      process.exitCode = 1;
    }
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
