import test from "node:test";
import assert from "node:assert/strict";
import { adaptNextQuestion } from "../supabase/functions/_shared/ai";
import {
  baseContext,
  questions,
} from "../supabase/functions/_shared/interview";
const context = baseContext([], null, "https://example.com");
const original = questions(context);
const offline = async () => ({ key: "", model: "" });
test("una respuesta libre personaliza la siguiente pregunta sin cambiar su dimensión ni sus opciones", async (t) => {
  const line =
    "Cuando alguien te descubre en una feria, ¿cuántas consultas recibes en un mes contando todos los canales?";
  t.mock.method(globalThis, "fetch", async (_url, init) => {
    const input = JSON.parse(JSON.parse(init.body).input);
    assert.equal(input.historial.at(-1).respuesta, "Nos encuentran en ferias.");
    return Response.json({
      status: "completed",
      output: [
        {
          content: [
            {
              type: "output_text",
              text: JSON.stringify({ apoyo: "ferias", pregunta: line }),
            },
          ],
        },
      ],
    });
  });
  const adapted = await adaptNextQuestion(
    original,
    {},
    { source: "Nos encuentran en ferias." },
    context,
    async () => ({ key: "test", model: "test" }),
  );
  assert.equal(adapted[1].title, line);
  assert.deepEqual(adapted[1].options, original[1].options);
  assert.equal(adapted[1].baseTitle, original[1].title);
  assert.deepEqual(
    adapted.map((q) => q.id),
    original.map((q) => q.id),
  );
  const changed = await adaptNextQuestion(
    adapted,
    { source: "Nos encuentran en ferias." },
    { source: "No lo sé" },
    context,
    offline,
  );
  assert.doesNotMatch(changed[1].title, /feria/);
  assert.match(changed[1].title, /pendiente/);
  assert.equal(changed[1].baseTitle, original[1].title);
});
test("al corregir una respuesta descarta las conexiones posteriores y conserva la numeración", async () => {
  const a = await adaptNextQuestion(
    original,
    {},
    { source: "Referidos" },
    context,
    offline,
  );
  const b = await adaptNextQuestion(
    a,
    { source: "Referidos" },
    { source: "Referidos", volume: "Entre 20 y 69" },
    context,
    offline,
  );
  assert.match(b[2].title, /Entre 20 y 69/);
  const c = await adaptNextQuestion(
    b,
    { source: "Referidos", volume: "Entre 20 y 69" },
    { source: "Instagram", volume: "Entre 20 y 69" },
    context,
    offline,
  );
  assert.match(c[1].title, /Instagram/);
  assert.doesNotMatch(c[1].title, /Referidos/);
  assert.equal(c[2].baseTitle, original[2].title);
});
