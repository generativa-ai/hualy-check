import { answerIds, type View } from "../supabase/functions/_shared/types";

export function nextInterviewStep(view: View, current: number) {
  if (
    view.questions.length !== answerIds.length ||
    view.questions.some((q, i) => q.id !== answerIds[i]) ||
    !view.answers[answerIds[current]]?.trim()
  ) {
    throw Error("No se pudo confirmar tu respuesta. Vuelve a intentarlo.");
  }
  const pending = answerIds.findIndex((id) => !view.answers[id]?.trim());
  if (pending >= 0) return Math.min(current + 1, pending);
  return current < answerIds.length - 1 ? current + 1 : null;
}
