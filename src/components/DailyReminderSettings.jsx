import { useEffect, useState } from "react";
import { Bell, BellOff, Check, LoaderCircle } from "lucide-react";
import { disableDailyPush, enableDailyPush, getPushSupportError } from "../lib/dailyReminders.js";
import { t } from "../lib/i18n.js";

export default function DailyReminderSettings({ reminder, language, onChange }) {
  const [time, setTime] = useState(reminder?.time || "18:00");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const enabled = Boolean(reminder?.enabled);
  const supportError = getPushSupportError(language);
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

  useEffect(() => {
    setTime(reminder?.time || "18:00");
  }, [reminder?.time]);

  const saveReminder = async (event) => {
    event.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const next = await enableDailyPush(time, language);
      onChange(next);
      setFeedback({
        kind: "success",
        text: t(language,
          `Daily push set for ${time} (${timeZone}). It is skipped on days when you study.`,
          `Rappel push quotidien réglé à ${time} (${timeZone}). Il est ignoré les jours où vous révisez.`),
      });
    } catch (error) {
      const text = error instanceof TypeError
        ? t(language, "Could not reach the push server. Check that it is configured and running.", "Impossible de joindre le serveur push. Vérifiez qu'il est configuré et démarré.")
        : error instanceof Error ? error.message : t(language, "The daily reminder could not be saved.", "Le rappel quotidien n'a pas pu être enregistré.");
      setFeedback({ kind: "error", text });
    } finally {
      setBusy(false);
    }
  };

  const removeReminder = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      await disableDailyPush(language);
      onChange({ enabled: false, time });
      setFeedback({
        kind: "success",
        text: t(language, "Daily push reminders are disabled.", "Les rappels push quotidiens sont désactivés."),
      });
    } catch (error) {
      const text = error instanceof TypeError
        ? t(language, "Could not reach the push server. Check that it is running.", "Impossible de joindre le serveur push. Vérifiez qu'il est démarré.")
        : error instanceof Error ? error.message : t(language, "The daily reminder could not be disabled.", "Le rappel quotidien n'a pas pu être désactivé.");
      setFeedback({ kind: "error", text });
    } finally {
      setBusy(false);
    }
  };

  return <section className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
    <div className="flex items-start gap-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-sky-300/10 text-sky-200">{enabled ? <Bell size={18} /> : <BellOff size={18} />}</span>
      <div>
        <h2 className="text-sm font-bold text-white">{t(language, "Daily study reminder", "Rappel quotidien de révision")}</h2>
        <p className="mt-1 text-[11px] leading-relaxed text-slate-500">{t(language, "Choose a local time. No reminder is sent if you have already studied that day.", "Choisissez une heure locale. Aucun rappel n'est envoyé si vous avez déjà révisé ce jour-là.")}</p>
      </div>
    </div>

    <form onSubmit={saveReminder} className="mt-4 space-y-3">
      <label htmlFor="daily-reminder-time" className="block text-xs font-semibold text-slate-300">{t(language, "Reminder time", "Heure du rappel")}
        <input id="daily-reminder-time" type="time" required value={time} onChange={(event) => setTime(event.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-white/[0.08] bg-[#0b1220] px-3 text-sm text-slate-100" />
      </label>
      <p className="text-[10px] text-slate-500">{t(language, `Your time zone: ${timeZone}. Push reminders require HTTPS, browser permission, and the push server to stay online.`, `Votre fuseau horaire : ${timeZone}. Les rappels push nécessitent HTTPS, l'autorisation du navigateur et un serveur push en ligne.`)}</p>
      {supportError && <p className="text-[11px] text-amber-200">{supportError}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy || Boolean(supportError)} className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-sky-400 px-3 text-xs font-bold text-navy-950 disabled:cursor-not-allowed disabled:opacity-45">
          {busy ? <LoaderCircle size={15} className="animate-spin" /> : <Bell size={15} />}
          {busy
            ? t(language, "Saving…", "Enregistrement…")
            : enabled
              ? t(language, "Update reminder", "Mettre à jour le rappel")
              : t(language, "Enable daily push", "Activer les notifications push")}
        </button>
        {enabled && <button type="button" onClick={removeReminder} disabled={busy} className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/[0.09] px-3 text-xs font-semibold text-slate-300 disabled:opacity-45">
          <BellOff size={15} />{t(language, "Disable", "Désactiver")}
        </button>}
      </div>
    </form>

    {feedback && <p role={feedback.kind === "error" ? "alert" : "status"} className={`mt-3 flex items-start gap-2 rounded-xl border p-3 text-[11px] leading-relaxed ${feedback.kind === "error" ? "border-rose-400/20 bg-rose-400/[0.07] text-rose-200" : "border-emerald-400/20 bg-emerald-400/[0.07] text-emerald-200"}`}>
      {feedback.kind === "error" ? null : <Check size={14} className="mt-0.5 shrink-0" />}
      <span>{feedback.text}</span>
    </p>}
  </section>;
}
