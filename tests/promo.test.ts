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

test("Brevo recibe un aviso para hey@hualy.ai después de guardar el formulario", async (t) => {
  const normalized = { ...lead, whatsapp: "+50370123456" };
  let saved = false;
  let sent = 0;
  t.mock.method(globalThis, "fetch", async (url: URL | string, init: RequestInit) => {
    const destination = new URL(url);
    const body = JSON.parse(String(init.body));
    if (destination.hostname === "example.supabase.co") {
      saved = true;
      return Response.json({ ok: true, lead: normalized });
    }
    assert.ok(saved);
    assert.equal(destination.href, "https://api.brevo.com/v3/smtp/email");
    assert.equal(new Headers(init.headers).get("api-key"), "qa");
    assert.deepEqual(body.sender, { name: "Hualy Score", email: "score@example.invalid" });
    assert.deepEqual(body.to, [{ email: "hey@hualy.ai" }]);
    assert.deepEqual(body.replyTo, { email: lead.email });
    assert.ok(body.textContent.includes("+50370123456"));
    assert.match(body.subject, /Solicitud de descuento/);
    sent++;
    return Response.json({ messageId: "mail-qa" }, { status: 201 });
  });
  const result = await gateway(request(), {
    ...env, BREVO_API_KEY: "qa", BREVO_FROM_EMAIL: "score@example.invalid",
  }, "qa", transport);
  assert.deepEqual(await result.json(), { ok: true });
  assert.equal(sent, 1);
});
