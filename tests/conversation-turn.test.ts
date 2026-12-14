import test from "node:test";
import assert from "node:assert/strict";
import { rememberTurn } from "../supabase/functions/_shared/ai";
import {
  baseContext,
  interviewProgress,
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
                completos: [
                  {
                    tema: "volume",
                    origen: "source",
                    cita: "40 consultas al mes",
                  },
                  {
                    tema: "follow",
                    origen: "source",
                    cita: "seguimiento automático",
                  },
                ],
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

test("un solo turno que adelanta los cinco temas deja cuatro preguntas abiertas", () => {
  const stored = {
    source:
      "Instagram, 40 consultas al mes, respondemos en 5 minutos y hacemos seguimiento manual. Nos cuesta cerrar la venta.",
    volume: "40 consultas al mes",
    response: "respondemos en 5 minutos",
    follow: "hacemos seguimiento manual",
    challenge: "Nos cuesta cerrar la venta",
  };
  const prompts = qs.map((q) => ({
    ...q,
    answeredFrom: q.id === "source" ? undefined : ("source" as const),
  }));
  for (const [index, q] of qs.entries()) {
    const progress = interviewProgress(prompts, stored);
    if (index === 0) {
      assert.deepEqual(Object.keys(progress.answers), ["source"]);
      continue;
    }
    assert.equal(progress.pending, q.id);
    assert.notEqual(progress.questions[index].title, q.title);
    assert.equal(progress.questions[index].partialQuote, stored[q.id]);
    prompts[index].answeredFrom = undefined;
  }
  assert.equal(interviewProgress(prompts, stored).pending, undefined);
});

test("un turno enlaza con el anterior y la corrección evita referencias obsoletas", async () => {
  const first = await rememberTurn(
    qs,
    {},
    { source: "La mayoría viene de Instagram" },
    ctx,
    offline,
  );
  assert.match(first.questions[1].title, /Instagram/);
  const second = await rememberTurn(
    first.questions,
    first.answers,
    { ...first.answers, volume: "Unas 50" },
    ctx,
    offline,
  );
  assert.equal(second.questions[1].title, first.questions[1].title);
  assert.match(second.questions[2].title, /esas consultas/);
  const edit = await rememberTurn(
    second.questions,
    second.answers,
    { ...second.answers, source: "Por recomendación" },
    ctx,
    offline,
  );
  assert.doesNotMatch(edit.questions[1].title, /Instagram/);
  assert.equal(edit.answers.volume, "Unas 50");
});

test("una duda recibe un ejemplo del tema actual sin cambiar las respuestas", async () => {
  const { answerInterviewInquiry } =
    await import("../supabase/functions/_shared/ai");
  const { conversationIntent } = await import("../web/conversationIntent");
  const answers = { source: "Google" };
  for (const message of [
    "Me das un ejemplo",
    "¿Cuentan los correos?",
    "Incluyo los mensajes de Instagram?",
  ]) {
    assert.equal(conversationIntent(message), "inquiry");
    assert.match(
      await answerInterviewInquiry(qs[1], message, answers, ctx, offline),
      /mes típico/,
    );
  }
  assert.equal(
    conversationIntent("Hola, llegan unas 40 personas al mes."),
    undefined,
  );
  assert.deepEqual(answers, { source: "Google" });
});

test("la consulta escrita se envía a la función de entrevista sin guardar una respuesta ni pedir audio", async (t) => {
  const { gateway } = await import("../src/gateway");
  const text = "¿Incluyo los mensajes de Instagram?";
  t.mock.method(globalThis, "fetch", async (_: URL, init: RequestInit) => {
    const payload = JSON.parse(String(init.body));
    assert.equal(payload.op, "inquiry");
    assert.equal(payload.question, "volume");
    assert.equal(payload.inquiry, text);
    assert.equal(payload.answers, undefined);
    assert.equal(new Headers(init.headers).get("x-hualy-ai-envelope"), "test");
    return Response.json({
      reply: "Sí, si te escriben para pedir información.",
    });
  });
  const response = await gateway(
    new Request("https://hualy.com/api/inquiry", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        inquiry: text,
        question: "volume",
        answers: { volume: "100" },
      }),
    }),
    {
      SUPABASE_URL: "https://example.supabase.co",
      HUALY_GATEWAY_TOKEN: "demo",
      HUALY_AI_ENVELOPE: "test",
    },
    "test",
    async () => {
      throw new Error();
    },
  );
  assert.match((await response.json()).reply, /Sí/);
});

test("las respuestas breves de voz conservan el contexto y evitan otra llamada al modelo", async () => {
  let calls = 0;
  const config = async () => {
    calls++;
    return offline();
  };
  const first = await rememberTurn(qs, {}, {source: "Por Instagram."}, ctx, config, true);
  assert.match(first.questions[1].title, /Instagram/);
  const second = await rememberTurn(
    first.questions, first.answers, {...first.answers, volume: "Unas cuarenta al mes."},
    ctx, config, true,
  );
  assert.match(second.questions[2].title, /esas consultas/);
  assert.equal(calls, 0);
  const volunteered = await rememberTurn(qs, {}, {
    source: "Instagram. Recibimos cuarenta consultas al mes.",
  }, ctx, config, true);
  assert.equal(calls, 0);
  const interview = interviewProgress(volunteered.questions, volunteered.answers);
  assert.equal(interview.questions[1].partialQuote, "cuarenta consultas al mes");
  assert.match(interview.questions[1].title, /meses con muchas/);
  assert.equal(interview.pending, "volume");
  const detailed = await rememberTurn(qs, {}, {
    source: "Instagram. Recibimos 40 consultas al mes y respondemos en 5 minutos.",
  }, ctx, config, true);
  assert.equal(calls, 1);
  assert.equal(detailed.answers.volume, "40 consultas al mes");
  assert.equal(detailed.answers.response, "respondemos en 5 minutos");
});

test("la voz y el texto conectan la pregunta con la respuesta sin repetir datos privados", async () => {
  const { conversationalPrompt, anticipatedPrompt } = await import("../supabase/functions/_shared/interview");
  const previous = ["Instagram y Facebook, escríbeme a prueba@example.com", "40 consultas", "En quince minutos", "Seguimiento manual ocasional"];
  let conversation = { questions: qs, answers: {} };
  for (const [i, value] of previous.entries()) {
    const next = qs[i + 1];
    const prompt = conversationalPrompt(next, value, false);
    conversation = await rememberTurn(
      conversation.questions, conversation.answers,
      { ...conversation.answers, [qs[i].id]: value }, ctx, offline, true,
    );
    assert.equal(conversation.questions[i + 1].title, prompt);
    assert.equal(prompt.split("?").length, 2);
    assert.doesNotMatch(prompt, /example.com/);
    assert.match(prompt, [/Instagram, Facebook/, /Perfecto, lo tengo/, /Entiendo/, /seguimiento manual/][i]);
    if (i === 1 || i === 2) assert.equal(prompt, anticipatedPrompt(next, false));
  }
});

test("las transiciones no confirman datos desconocidos, negativos o ya adelantados", async () => {
  const { conversationalPrompt: next } = await import("../supabase/functions/_shared/interview");
  for (const text of ["No lo sé.", "Prefiero no responder", "No aplica", "No sé"])
    assert.match(next(qs[2], text, false), /pendiente/);
  assert.doesNotMatch(next(qs[1], "Antes Instagram, pero ya no.", false), /Instagram/);
  assert.doesNotMatch(next(qs[2], "Cero consultas", false), /Perfecto/);
  assert.doesNotMatch(next(qs[2], "Son 10 y nos cuesta atenderlas", false), /Perfecto/);
  assert.match(next(qs[4], "Sin seguimiento", false), /retomar el contacto/);
  assert.match(next(qs[4], "Recuperación automática del carrito", true), /compra/);
  const partial = {...qs[2], partialQuote: "respondemos por correo", title: "¿Cuánto tardas en contestar ese correo?"};
  assert.equal(next(partial, "30", false), partial.title);
});
