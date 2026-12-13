const feedbackPatterns = {
  correct: 10,
  incorrect: 18,
  again: 8,
  hard: 8,
  mastered: 12,
};

export function triggerStudyHaptic(feedback) {
  if (typeof navigator === "undefined"
    || typeof window === "undefined"
    || typeof navigator.vibrate !== "function"
    || !(navigator.maxTouchPoints > 0)
    || window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;

  const pattern = feedbackPatterns[feedback];
  if (pattern) navigator.vibrate(pattern);
}
