import assert from "node:assert/strict";
import test from "node:test";
import { nextInterviewStep } from "../web/interviewStep";
import { example } from "../web/example";
import { questions } from "../supabase/functions/_shared/interview";

const completed = { ...example, questions: questions(example.context!) };

test("al revisar un informe completo se recorren las cinco preguntas antes de volver al resultado", () => {
  assert.deepEqual(completed.questions.map((_, i) => nextInterviewStep(completed, i)), [1, 2, 3, 4, null]);
});

test("una pregunta pendiente o una respuesta sin confirmar impiden finalizar", () => {
  const view = { ...completed, answers: { ...completed.answers, volume: "" } };
  assert.equal(nextInterviewStep(view, 4), 1);
  assert.throws(() => nextInterviewStep(view, 1));
  assert.throws(() => nextInterviewStep({ ...completed, questions: completed.questions.slice(0, 1) }, 0));
});
