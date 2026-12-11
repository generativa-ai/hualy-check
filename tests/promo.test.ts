import test from "node:test";
import assert from "node:assert/strict";
import { gateway } from "../src/gateway";

const env = {
  HUALY_OFFER_URL: "https://wa.me/12025550100",
  HUALY_GATEWAY_TOKEN: "test-gateway",
  SUPABASE_URL: "https://example.supabase.co",
};
const transport = async () => {
  throw new Error("No se esperaba navegar a un sitio.");
};
const lead = {
  name: "Prueba",
  company: "Pruebas",
  email: "qa@example.invalid",
  consent: false,
};
const request = () =>
  new Request("https://score.example.com/api/promo", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ lead }),
  });

test("confirma la solicitud solo después de que Supabase guarda los datos de la empresa", async (t) => {
  const replies = [
    Response.json({ error: "No se guardó" }, { status: 503 }),
    Response.json({}),
    Response.json({ ok: true, whatsappUrl: env.HUALY_OFFER_URL }),
  ];
  t.mock.method(globalThis, "fetch", async (url: URL, init: RequestInit) => {
    assert.equal(url.hostname, "example.supabase.co");
    const payload = JSON.parse(init.body as string);
    assert.equal(payload.op, "promo");
    assert.deepEqual(payload.lead, lead);
    return replies.shift()!;
  });
  for (const status of [503, 502]) {
    const rejected = await gateway(request(), env, "qa", transport);
    assert.equal(rejected.status, status);
    assert.equal((await rejected.json()).whatsappUrl, undefined);
  }
  const saved = await gateway(request(), env, "qa", transport);
  assert.equal(saved.status, 200);
  assert.deepEqual(await saved.json(), { ok: true });
});

test("la configuración comercial omite el destino anterior", async () => {
  const res = await gateway(
    new Request("https://score.example.com/api/config"),
    env,
    "qa",
    transport,
  );
  assert.deepEqual(Object.keys(await res.json()).sort(), ["infoUrl", "terms"]);
});
