import test from "node:test";
import assert from "node:assert/strict";
import {
  aggregate,
  currentReport, reportSpeech, reportHighlights, matchBenefits,
  buildReport,
  matchFor,
} from "../supabase/functions/_shared/scoring";
import {
  baseContext,
  followBand,
  responseBand,
  questions,
} from "../supabase/functions/_shared/interview";
import { extractPage } from "../src/extract";
import {
  cleanUrl,
  publicAddress,
  safeReadPath,
  readPublicPage,
} from "../src/net";
const lead = extractPage(
  '<html><head><title>Estudio Sur</title><meta name="description" content="Diseño de oficinas para empresas que buscan un espacio a medida."></head><body><h1>Diseño de oficinas</h1><h2>Servicios de interiorismo</h2><p>Diseñamos oficinas a medida para empresas. El equipo acompaña el proyecto desde la consulta inicial hasta la entrega.</p><a href="https://wa.me/55512345">Cotizar por WhatsApp</a><a href="/servicios">Servicios</a></body></html>',
  "https://estudiosur.com/",
);
const shop = extractPage(
  '<html><head><title>Tienda Norte</title></head><body><h1>Café de origen</h1><p>Selecciona tu café de especialidad, el formato y la molienda para recibir el pedido en casa.</p><a href="/producto/cafe">Ver producto</a><a href="?add-to-cart=2">Añadir al carrito</a><span>12 €</span><p>Ofrecemos un servicio de compra directa para disfrutar cada mañana.</p></body></html>',
  "https://tiendanorte.com/",
);
test("sopesa únicamente las dimensiones evaluadas y exige cobertura y diversidad", () => {
  assert.equal(
    aggregate([
      { weight: 20, score: 0 },
      { weight: 20, score: null },
      { weight: 20, score: 100 },
      { weight: 10, score: 50 },
    ]).score,
    50,
  );
  assert.deepEqual(
    aggregate([
      { weight: 20, score: null },
      { weight: 20, score: 0 },
    ]),
    { score: null, coverage: 20, classification: "Evidencia insuficiente" },
  );
  assert.equal(
    aggregate([
      { weight: 15, score: 0 },
      { weight: 15, score: 0 },
      { weight: 20, score: 0 },
    ]).score,
    0,
  );
});
test("la tienda y la empresa de cotizaciones reciben entrevistas y matches distintos", () => {
  const l = baseContext([lead], null, lead.url),
    s = baseContext([shop], null, shop.url);
  assert.equal(l.model, "leads");
  assert.equal(s.model, "store");
  assert.match(questions(s)[3].title, /carrito/);
  const a = {
    source: "Publicidad digital",
    volume: "Entre 70 y 199",
    response: "El mismo día",
    follow: "Seguimiento manual ocasional",
    challenge: "Calificar prospectos",
  };
  assert.equal(matchFor(l, [lead], a, null).level, "Alta");
  assert.equal(
    matchFor(s, [shop], { ...a, source: "Tráfico directo" }, null).level,
    "Baja",
  );
  const report = buildReport([lead], l, a, null);
  assert.equal(report.actions.length, 6);
  assert.equal(report.dimensions.length, 6);
  assert.equal(report.match.level, matchFor(l, [lead], a, null).level);
  assert.equal(
    shop.next.some((t) => t.url.includes("add-to-cart")),
    false,
  );
});
test("sin sitio o con respuestas desconocidas no inventa cifras", () => {
  const c = baseContext(
    [],
    {
      name: "Ejemplo",
      description: "Asesoría empresarial",
      channels: "Correo",
      model: "leads",
    },
    lead.url,
  );
  const r = buildReport(
    [],
    c,
    { follow: "No aplica", response: "No lo sé" },
    null,
  );
  assert.equal(r.coverage, 0);
  assert.equal(r.score, null);
  assert(r.dimensions.every((d) => d.score === null));
  assert.equal(followBand("No utilizamos CRM"), null);
  assert.equal(responseBand("En 20 minutos"), 80);
});
test("valida destinos y redirecciones de manera local, sin enviar tráfico de prueba", async () => {
  for (const v of [
    "localhost",
    "https://127.0.0.1",
    "https://user:pass@estudiosur.com",
    "ftp://tiendanorte.com",
    "https://intranet.local",
    "https://estudiosur.com:8080",
  ])
    assert.throws(() => cleanUrl(v));
  for (const addr of [
    "0.0.0.0",
    "10.0.0.1",
    "169.254.1.1",
    "::1",
    "::ffff:127.0.0.1",
    "2002:a00::1",
    "fc00::1",
  ])
    assert.equal(publicAddress(addr), false);
  assert.equal(publicAddress("1.1.1.1"), true);
  assert.equal(
    safeReadPath(new URL("https://tiendanorte.com/?add-to-cart=4")),
    false,
  );
  let requested = 0;
  await assert.rejects(
    readPublicPage(lead.url, async () => {
      requested++;
      return new Response(null, {
        status: 302,
        headers: { location: "http://127.0.0.1/" },
      });
    }),
  );
  assert.equal(requested, 1);
});
test("reconoce el carrito lateral de una tienda aunque no enlace a checkout", () => {
  const p = extractPage(
    '<html><body><h1>Café de origen</h1><p>Nuestra tienda ofrece una selección de cafés, distintos formatos y molienda para preparar el pedido en casa.</p><a href="/products/cafe">Café del mes</a><aside><h2>Tu carrito de la compra</h2><p>Tu carrito está vacío.</p></aside></body></html>',
    shop.url,
  );
  assert.equal(baseContext([p], null, p.url).model, "store");
});
test("leer varias páginas sin evidencia de confianza mantiene esa dimensión pendiente", () => {
  const pages = [lead, { ...lead, url: lead.url + "servicios" }].map((p) => ({
    ...p,
    signals: { heading: "Diseño de oficinas" },
  }));
  const r = buildReport(pages, baseContext(pages, null, lead.url), {}, null);
  assert.equal(r.dimensions.find((d) => d.id === "trust")?.score, null);
  assert.equal(r.score, null);
});

test("puntúa los plazos dictados y conserva los tramos de la entrevista", () => {
  for (const [text, score] of [
    ["Nuestros asesores responden en el lapso de veinticuatro horas.", 40],
    ["veinte y cuatro horas", 40], ["24h", 40], ["un día", 40],
    ["cuarenta y ocho horas", 20], ["más de 24 horas", 20],
    ["media hora", 80], ["treinta y cinco minutos", 60], ["una hora y media", 60],
    ["dos minutos", 100], ["cincuenta minutos o menos", 60],
    ["No lo sé", null], ["Tenemos atención las veinticuatro horas", null],
    ["Por correo electrónico", null],
  ] as const) assert.equal(responseBand(text), score, text);
  const options = questions(baseContext([lead], null, lead.url))[2].options;
  assert.deepEqual(options.map(responseBand), [100,80,60,40,20]);
});

test("al reabrir un informe recalcula la cobertura y el resumen sin alterar la cita", () => {
  const context = baseContext([lead], null, lead.url);
  const answers = {response:"Nuestros asesores responden en el lapso de veinticuatro horas.", follow:"Seguimiento manual ocasional"};
  const signals = Object.fromEntries(
    ["product", "description", "audience", "value", "cta", "contact",
     "internal", "location", "email"].map(key => [key, key])
  );
  const pages = [{...lead, signals}];
  const old = buildReport(pages, context, {follow: answers.follow}, null);
  const data = {context, pages, answers, manual:null, report:old};
  const report = currentReport(data)!;
  assert.equal(old.score,79);
  assert.equal(report.score,71);
  assert.equal(old.coverage,80);
  assert.equal(report.coverage,100);
  assert.equal(report.dimensions[4].score,40);
  assert.equal(report.dimensions[4].evidence[0].text,answers.response);
  assert.equal(report.journey[3].status,"Fricción");
  assert.equal(report.score,aggregate(report.dimensions).score);
  assert.equal(currentReport({...data,report}),report);
  const speech = reportSpeech(report);
  assert.ok(speech.includes(report.score + " sobre cien"));
  assert.match(speech,/capacidad de respuesta/);
  assert.match(speech,/descargar el informe/);
  assert.ok(!speech.includes(answers.response));
  const sparse = reportSpeech(buildReport([], context, {}, null));
  assert.match(sparse,/faltan datos/);
  assert.doesNotMatch(sparse,/null|undefined|sobre cien/);
});

test("el resumen y la voz priorizan la misma dimensión evaluada, incluso si vale cero", () => {
  const context = baseContext([lead], null, lead.url);
  const report = buildReport([lead], context, {}, null);
  const original = report.dimensions.map(d => d.id);
  for (const d of report.dimensions)
    d.score = d.id === "response" ? 0 : d.id === "conversion" ? 90 : null;
  const summary = reportHighlights(report);
  assert.equal(summary.assessed, 2);
  assert.equal(summary.priority?.id, "response");
  assert.equal(summary.strength?.id, "conversion");
  assert.ok(summary.step && reportSpeech(report).includes(summary.step));
  assert.deepEqual(report.dimensions.map(d => d.id), original);
  report.dimensions.forEach(d => d.score = 70);
  assert.equal(reportHighlights(report).priority, undefined);
  report.dimensions.forEach(d => d.score = null);
  assert.equal(reportHighlights(report).strength, undefined);
  assert.equal(reportHighlights(report).step, undefined);
});

test("Match muestra hasta dos beneficios sustentados y da preferencia al área prioritaria", () => {
  const context = baseContext([lead], null, lead.url);
  const match = matchFor({ ...context, model: "leads" }, [lead], {
    response: "24 horas", follow: "Seguimiento manual ocasional",
  }, null);
  const saved = JSON.stringify(match);
  assert.equal(match.level, "Alta");
  assert.equal(matchBenefits(match).length, 2);
  assert.match(matchBenefits(match, "follow")[0], /próximo contacto/);
  assert.match(matchBenefits(match, "response")[0], /Responde/);
  assert.equal(JSON.stringify(match), saved);
  assert.deepEqual(matchBenefits({...match, level:"Baja"}), []);
  assert.deepEqual(matchBenefits({...match, level:"Información insuficiente"}), []);
  assert.deepEqual(matchBenefits({...match, level:"Moderada", reasons: [
    {need:"Otro caso", feature:"Función específica"}
  ]}), ["Función específica"]);
});

test("la calificación, el seguimiento y Meta justifican Match alto con respuesta inmediata", () => {
  const answers = {
    source: "Redes sociales y recomendaciones",
    volume: "Ciento cincuenta o doscientos",
    response: "Es inmediato, tengo automatizado el chatbot",
    follow: "Llamo o escribo por WhatsApp",
    challenge: "El cliente compara precios con otros corredores",
  };
  const context = { ...baseContext([], null, lead.url), offer: "", model: "unknown" as const };
  for (const industry of ["Seguros", "Bienes raíces", "Automotriz"]) {
    const match = matchFor({ ...context, industry }, [], answers, null);
    assert.equal(match.level, "Alta");
    assert.match(matchBenefits(match).join(" "), /contacto.*Meta/);
    assert.doesNotMatch(matchBenefits(match).join(" "), /instante/);
  }
  const c = { ...context, model: "leads" as const };
  const report = buildReport([], c, answers, null);
  const stored = { ...report, match: { level: "Moderada" as const, reasons: [], explanation: "Anterior" } };
  const refreshed = currentReport({ report: stored, context: c, answers, pages: [], manual: null })!;
  assert.equal(refreshed.match.level, "Alta");
  assert.equal(refreshed.score, stored.score);
  assert.deepEqual(refreshed.actions, stored.actions);
  assert.equal(stored.match.level, "Moderada");
});
