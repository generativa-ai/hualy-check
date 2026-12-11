import assert from "node:assert/strict";
import { appendFile, mkdir } from "node:fs/promises";
import { gateway } from "../src/gateway.ts";
import { publicAddress } from "../src/net.ts";
import { pinnedTransport } from "./node-transport.mjs";
const published = process.argv[2] || "",
  base = published || "http://localhost";
const accounts = [
  {
    domain: "https://topiprint.com/",
    answers: {
      source: "Publicidad digital",
      volume: "Entre 70 y 199",
      response: "El mismo día",
      follow: "Seguimiento manual ocasional",
      challenge: "Calificar prospectos",
    },
  },
  {
    domain: "https://nomadcoffee.es/",
    answers: {
      source: "Tráfico directo",
      volume: "Menos de 20",
      response: "Menos de 5 minutos",
      follow: "Recuperación automática del carrito",
      challenge: "Costos de envío poco claros",
    },
  },
];
await mkdir(".local-data", { recursive: true });
const run = async ({ domain, answers }) => {
  let auth = "";
  const api = async (op, data = {}) => {
    const request = new Request(new URL("/api/" + op, base), {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(auth ? { authorization: "Bearer " + auth } : {}),
      },
      body: JSON.stringify(data),
    });
    const res = published
      ? await fetch(request)
      : await gateway(
          request,
          process.env,
          "qa-business-models",
          pinnedTransport(publicAddress),
        );
    const dataOut = await res.json();
    if (!res.ok)
      throw Error(op + " " + res.status + " " + JSON.stringify(dataOut));
    return dataOut;
  };
  let result = await api("start", { url: domain });
  auth = result.view.id + "." + result.token;
  await appendFile(".local-data/qa-ids.txt", result.view.id + "\n", {
    mode: 0o600,
  });
  for (const op of ["home", "more", "context"]) {
    result = await api(op);
    console.log(
      new URL(domain).hostname,
      op,
      result.view.phase,
      result.view.sources.length,
    );
    assert.notEqual(
      result.view.phase,
      "manual",
      result.view.missed.join(" | "),
    );
  }
  assert.equal(result.view.questions.length, 5);
  for (const question of result.view.questions) {
    result = await api("answers", {
      answers: { ...result.view.answers, [question.id]: answers[question.id] },
    });
  }
  result = await api("report");
  const v = result.view,
    r = v.report;
  console.log(
    JSON.stringify({
      domain,
      model: v.context.model,
      aiInterview: v.context.ai,
      aiReport: r.ai,
      score: r.score,
      coverage: r.coverage,
      match: r.match.level,
      actionCount: r.actions.length,
      notice: r.aiNotice,
      missed: v.missed,
      urls: v.sources.map((x) => x.url),
    }),
  );
  assert(r.score !== null && r.score >= 0 && r.score <= 100);
  assert(r.actions.length >= 6);
  assert.equal(v.phase, "done");
  if (r.match.level === "Alta") {
    const promo = await api("promo", {
      lead: {
        name: "Prueba interna",
        company: "Control de Hualy Score",
        email: "qa-hualy@example.invalid",
        consent: false,
      },
    });
    assert.equal(promo.ok, true);
    const { view: saved } = await api("get");
    assert.equal(saved.saved, true);
    assert.equal(saved.promo_interest, true);
  }
  const recovered = await api("get");
  assert.equal(recovered.view.report.score, r.score);
  const share = await api("share");
  const privateAuth = auth;
  auth = "";
  const shared = await api("shared", { share: share.share });
  assert.deepEqual(Object.keys(shared).sort(), [
    "business",
    "classification",
    "coverage",
    "dimensions",
    "score",
  ]);
  auth = privateAuth;
  return { model: v.context.model, match: r.match.level };
};
const outcomes = await Promise.allSettled(accounts.map(run));
for (const out of outcomes)
  if (out.status === "rejected") {
    console.error(out.reason.message);
    process.exitCode = 1;
  }
if (outcomes.every((o) => o.status === "fulfilled")) {
  assert.equal(outcomes[0].value.model, "leads");
  assert.equal(outcomes[1].value.model, "store");
  assert.notEqual(outcomes[0].value.match, outcomes[1].value.match);
}
