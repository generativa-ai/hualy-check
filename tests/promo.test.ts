import test from "node:test";
import assert from "node:assert/strict";
import { gateway } from "../src/gateway";

const env = {
  HUALY_OFFER_URL: "+1 202 555 0100",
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

test("entrega WhatsApp solo después de que Supabase confirma el guardado", async (t) => {
  const replies = [
    Response.json({ error: "No se guardó" }, { status: 503 }),
    Response.json({}),
    Response.json({ ok: true }),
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
  const chat = new URL((await saved.json()).whatsappUrl);
  assert.equal(chat.origin + chat.pathname, "https://wa.me/12025550100");
  assert.match(chat.searchParams.get("text")!, /50% de descuento/);
  assert(!chat.href.includes("example.invalid"));
});

test("el destino de la oferta se limita a chats oficiales de WhatsApp", async () => {
  for (const [value, expected] of [
    ["https://wa.me.elsewhere.com/12025550100", ""],
    ["https://wa.me/otro-destino", ""],
    [
      "https://api.whatsapp.com/send?phone=12025550100",
      "https://wa.me/12025550100",
    ],
    ["https://wa.me/message/QAEXAMPLE", "https://wa.me/message/QAEXAMPLE"],
  ]) {
    const res = await gateway(
      new Request("https://score.example.com/api/config"),
      { HUALY_OFFER_URL: value },
      "qa",
      transport,
    );
    assert.equal((await res.json()).offerUrl.split("?")[0], expected);
  }
});
