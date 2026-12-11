import test from "node:test";
import assert from "node:assert/strict";
import { rememberTurn } from "../supabase/functions/_shared/ai";
import {
  baseContext,
  questions,
} from "../supabase/functions/_shared/interview";
const ctx = baseContext([], null, "https://example.com");
const qs = questions(ctx);
const offline = async () => ({ key: "", model: "" });
test("recuerda citas literales, pregunta solo por el matiz pendiente y conserva opciones", async (t) => {
  const answer =
    "Nos encuentran en ferias. Recibimos 40 consultas al mes y respondemos por correo.";
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      status: "completed",
      output: [
        {
          content: [
            {
              type: "output_text",
              text: JSON.stringify({
                completos: {
                  volume: { origen: "source", cita: "40 consultas al mes" },
                  follow: { origen: "source", cita: "seguimiento automático" },
                },
                siguiente: "response",
                pregunta:
                  "¿Cuánto suelen esperar hasta recibir ese primer correo?",
                detalleParcial: "respondemos por correo",
              }),
            },
          ],
        },
      ],
    }),
  );
  const result = await rememberTurn(
    qs,
    {},
    { source: answer },
    ctx,
    async () => ({ key: "test", model: "test" }),
  );
  assert.equal(result.answers.volume, "40 consultas al mes");
  assert.equal(result.answers.follow, undefined);
  assert.equal(result.questions[1].answeredFrom, "source");
  assert.equal(result.questions[2].partialQuote, "respondemos por correo");
  assert.equal(
    result.questions[2].title,
    "¿Cuánto suelen esperar hasta recibir ese primer correo?",
  );
  assert.deepEqual(result.questions[2].options, qs[2].options);
});
test("una corrección retira los datos derivados del turno anterior y conserva respuestas directas", async () => {
  const first = await rememberTurn(
    qs,
    {},
    { source: "Google, 35 consultas al mes. Respondemos en 5 minutos." },
    ctx,
    offline,
  );
  assert.equal(first.answers.volume, "35 consultas al mes");
  assert.match(first.answers.response!, /5 minutos/);
  const edit = await rememberTurn(
    first.questions,
    first.answers,
    { ...first.answers, source: "Instagram", response: "2 horas" },
    ctx,
    offline,
  );
  assert.equal(edit.answers.volume, undefined);
  assert.equal(edit.answers.response, "2 horas");
  assert.equal(edit.questions[2].answeredFrom, undefined);
});
