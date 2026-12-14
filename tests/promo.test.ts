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

test("envía un aviso a hey@hualy.ai después de guardar teléfono y formulario, con reintento sin duplicar", async (t) => {
  const normalized = { ...lead, whatsapp: "+50370123456" };
  let attempts = 0;
  let pendingKey = "";
  t.mock.method(globalThis, "fetch", async (url: URL | string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    if (new URL(url).hostname === "example.supabase.co")
      return Response.json({ ok: true, lead: normalized });
    assert.equal(new URL(url).href, "https://api.resend.com/emails");
    assert.deepEqual(body.to, ["hey@hualy.ai"]);
    assert.equal(body.reply_to, lead.email);
    assert.match(body.text, /\+50370123456/);
    const key = new Headers(init.headers).get("idempotency-key");
    assert.ok(key);
    if (++attempts === 1) {
      pendingKey = key;
      return new Response(null, { status: 502 });
    }
    assert.equal(key, pendingKey);
    return Response.json({ id: "mail-qa" });
  });
  const result = await gateway(request(), {
    ...env, HUALY_RESEND_API_KEY: "qa", HUALY_LEAD_FROM: "Hualy <score@example.invalid>",
  }, "qa", transport);
  assert.deepEqual(await result.json(), { ok: true });
  assert.equal(attempts, 2);
});
