import test from "node:test";
import assert from "node:assert/strict";
import { isQuestionEcho, requestsRepeat } from "../web/repeatQuestion";
import { endSilence } from "../web/turnTiming";

test("una petición breve de repetición no se guarda como respuesta y cierra pronto", () => {
  for (const phrase of [
    "¿Qué dijiste?",
    "Perdón, ¿qué dijo?",
    "Hualy, ¿puedes repetir la pregunta por favor?",
    "No te escuché.",
  ]) {
    assert.ok(requestsRepeat(phrase), phrase);
    assert.equal(endSilence(phrase, 2), 1.5);
  }
  assert.equal(
    requestsRepeat("No te escuché, pero vienen principalmente por Instagram."),
    false,
  );
});

test("distingue el eco literal de una respuesta", () => {
  const question = "¿Por dónde llegan la mayoría de tus posibles clientes?";
  assert.ok(
    isQuestionEcho("Llegan la mayoría de tus posibles clientes.", question),
  );
  assert.equal(
    isQuestionEcho("La mayoría llega desde Google Maps.", question),
    false,
  );
});
