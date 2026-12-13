import { useState } from "react";
import { Bot, LoaderCircle, Send, Sparkles, X } from "lucide-react";
import { t } from "../lib/i18n.js";

const sectionLabels = {
  home: ["home", "accueil"],
  training: ["practice", "entraînement"],
  cards: ["flashcards", "flashcards"],
  settings: ["settings", "paramètres"],
};

export default function StudyCoach({ language, section, activeItem, progress }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const sendMessage = async (event) => {
    event.preventDefault();
    const content = draft.trim();
    if (!content || busy) return;

    const conversation = [...messages, { role: "user", content }].slice(-8);
    setMessages(conversation);
    setDraft("");
    setError("");
    setBusy(true);

    try {
      const response = await fetch("/api/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: conversation.slice(-4),
          language,
          section,
          context: { activeItem, progress },
        }),
      });
      if (!response.headers.get("content-type")?.includes("application/json")) {
        throw new Error(t(
          language,
          "The coach API is unavailable. In development, start `npm run push:server`; on Vercel, check that the API function was deployed.",
          "L'API du coach est indisponible. En local, lancez `npm run push:server`; sur Vercel, vérifiez le déploiement de la fonction API.",
        ));
      }
      let result;
      try {
        result = await response.json();
      } catch {
        throw new Error(t(language, "The coach returned an unreadable response.", "Le coach a renvoyé une réponse illisible."));
      }
      if (!response.ok) throw new Error(result.error || t(language, "The coach could not respond.", "Le coach n'a pas pu répondre."));
      if (typeof result.reply !== "string" || !result.reply.trim()) {
        throw new Error(t(language, "The coach returned an empty reply.", "Le coach a renvoyé une réponse vide."));
      }
      setMessages((current) => [...current, { role: "assistant", content: result.reply }].slice(-9));
    } catch (requestError) {
      setError(requestError.message || t(language, "The coach could not respond. Please try again.", "Le coach n'a pas pu répondre. Réessayez."));
      setDraft(content);
    } finally {
      setBusy(false);
    }
  };

  return <>
    {open && <section
      id="study-coach-panel"
      role="dialog"
      aria-modal="false"
      aria-labelledby="study-coach-title"
      className="fixed z-40 flex max-h-[min(70vh,560px)] flex-col overflow-hidden rounded-2xl border border-sky-300/20 bg-[#101c2e] shadow-2xl shadow-black/50"
      style={{
        right: "max(1rem, calc((100vw - 520px) / 2 + 1rem))",
        top: "calc(4.5rem + env(safe-area-inset-top))",
        width: "min(400px, calc(100vw - 2rem))",
      }}
    >
      <header className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-sky-300/10 text-sky-200"><Bot size={17} /></span>
          <div>
            <h2 id="study-coach-title" className="text-sm font-bold text-white">{t(language, "Study coach", "Coach d'étude")}</h2>
            <p className="text-[10px] text-slate-400">{t(language, `Context: ${sectionLabels[section][0]}`, `Contexte : ${sectionLabels[section][1]}`)}</p>
          </div>
        </div>
        <button type="button" onClick={() => setOpen(false)} aria-label={t(language, "Close coach", "Fermer le coach")} className="grid h-9 w-9 place-items-center rounded-lg text-slate-400 hover:bg-white/[0.06]"><X size={17} /></button>
      </header>

      <div className="min-h-24 flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
        {!messages.length && <p className="text-sm leading-6 text-slate-300">{t(language, "Ask about a concept, your current question or card, or how to organize your revision. The coach uses a short progress summary and does not browse the web.", "Posez une question sur une notion, la question ou la carte affichée, ou l'organisation de vos révisions. Le coach utilise un résumé de progression et ne navigue pas sur Internet.")}</p>}
        {messages.map((message, index) => <div key={`${index}-${message.role}`} className={`rounded-xl px-3 py-2.5 text-sm leading-6 ${message.role === "user" ? "ml-8 bg-sky-300/10 text-sky-100" : "mr-5 bg-white/[0.05] text-slate-200"}`}>
          <p className="whitespace-pre-wrap">{message.content}</p>
        </div>)}
        {busy && <p className="flex items-center gap-2 text-xs text-slate-400"><LoaderCircle size={14} className="animate-spin" />{t(language, "The coach is thinking…", "Le coach réfléchit…")}</p>}
        {error && <p role="alert" className="rounded-lg border border-rose-300/15 bg-rose-300/[0.06] p-2.5 text-xs leading-5 text-rose-200">{error}</p>}
      </div>

      <p className="border-t border-white/[0.06] px-4 pt-2 text-[10px] leading-4 text-slate-500">{t(language, "When you send a message, the current question/card, your answer, and a short progress and review summary are sent to OpenRouter. Your full question bank is not sent. Avoid personal information.", "Quand vous envoyez un message, la question/carte affichée, votre réponse et un bref résumé de progression et de révision sont transmis à OpenRouter. Toute la banque de questions n'est pas envoyée. Évitez les informations personnelles.")}</p>
      <form onSubmit={sendMessage} className="flex items-end gap-2 p-3">
        <label className="sr-only" htmlFor="study-coach-message">{t(language, "Your message", "Votre message")}</label>
        <textarea
          id="study-coach-message"
          rows={2}
          maxLength={1000}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={t(language, "Ask the coach…", "Demandez au coach…")}
          className="min-h-11 max-h-28 flex-1 resize-y rounded-xl border border-white/[0.1] bg-black/20 p-3 text-sm leading-5 text-white placeholder:text-slate-500"
        />
        <button type="submit" disabled={!draft.trim() || busy} aria-label={t(language, "Send message", "Envoyer le message")} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-sky-400 text-navy-950 disabled:cursor-not-allowed disabled:opacity-40">
          {busy ? <Sparkles size={16} className="animate-pulse" /> : <Send size={16} />}
        </button>
      </form>
    </section>}

    <button
      type="button"
      aria-expanded={open}
      aria-controls={open ? "study-coach-panel" : undefined}
      onClick={() => setOpen((value) => !value)}
      aria-label={open
        ? t(language, "Close study coach", "Fermer le coach d'étude")
        : t(language, "Open study coach", "Ouvrir le coach d'étude")}
      title={t(language, "Study coach", "Coach d'étude")}
      className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-sky-200/20 bg-[#14263a] text-sky-100 hover:bg-[#1b3550]"
    >
      {open ? <X size={17} /> : <Sparkles size={17} />}
    </button>
  </>;
}
