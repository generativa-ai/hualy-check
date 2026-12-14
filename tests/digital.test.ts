import { test } from "node:test";
import assert from "node:assert/strict";
import {
  coordinates,
  digitalReview,
  compare,
  card,
  commercialScore,
  narration,
  type Peer,
} from "../supabase/functions/_shared/digital";
import { extractPage } from "../src/extract";
import { socialUrl, inspectSource, ratingText } from "../src/publicSignals";
import { baseContext } from "../supabase/functions/_shared/interview";
import { buildReport } from "../supabase/functions/_shared/scoring";
const html =
  '<title>Seguros Ideal</title><meta name="description" content="Pólizas de seguros para empresas"><h1>Seguros a medida</h1><p>Diseñamos una póliza personalizada para empresas y familias que necesitan protección para su casa o su vehículo.</p><a href="https://wa.me/5555555">Cotiza ahora</a><script type="application/ld+json">' +
  JSON.stringify({
    "@type": "Organization",
    aggregateRating: { ratingValue: 4.5, reviewCount: 20 },
    review: {
      "@type": "Review",
      reviewBody: "Texto privado de muestra",
      replyFromBusiness: { text: "Gracias" },
      datePublished: "2025-08-20",
    },
  }) +
  "</script>";
const p = extractPage(html, "https://www.ideal.com.sv/?internal=secret");
const context = baseContext([p], null, p.url);
const d = digitalReview([p], context, "2026-12-14");
const peers: Peer[] = Array.from({ length: 30 }, (_, i) => ({
  host: i + ".com.sv",
  country: "sv",
  model: "leads",
  sector: "Seguros",
  x: 75,
  y: 75,
  score: i < 15 ? d.score! : d.score! - 1,
}));
test("un dato ausente nunca se asigna a cero", () => {
  assert.deepEqual(coordinates([75, 100, 50, 25]), { x: 75, y: 50, score: 63 });
  assert.deepEqual(coordinates([null, 100, 50, 25]), {
    x: 75,
    y: null,
    score: null,
  });
  assert.equal(compare({ ...d, score: null }, "leads", peers), null);
  assert.equal(
    commercialScore(buildReport([p], context, { response: "5 minutos" }, null)),
    null,
  );
});
test("30 dominios comparables, sin el propio, duplicados, otros modelos ni empates como victorias", () => {
  assert.equal(d.sector, "Seguros");
  assert.equal(d.country, "sv");
  assert.notEqual(d.score, null);
  assert.equal(
    compare(d, "leads", [
      ...peers.slice(1),
      peers[1],
      { ...peers[0], host: d.domain },
      { ...peers[0], sector: "Salud" },
      { ...peers[0], model: "store" },
    ]),
    null,
  );
  const local = compare(d, "leads", [
    ...peers,
    { ...peers[0], host: "otra.pe", country: "pe" },
  ]);
  assert.equal(local?.below, 50);
  assert.equal(local?.count, 30);
  assert.equal(local?.scope, "SV");
  assert.equal(
    compare({ ...d, country: "gt" }, "leads", peers)?.scope,
    "muestra internacional",
  );
});
test("la tarjeta solo expone datos digitales permitidos", () => {
  const result = card({ ...d, comparison: compare(d, "leads", peers) });
  assert.equal(result.domain, "ideal.com.sv");
  assert.doesNotMatch(
    JSON.stringify(result),
    /secret|55555|signals|findings|prompt|Texto privado|0.com.sv/,
  );
  assert.match(narration(d), /WhatsApp/);
});
test("se distingue entre reseña, respuesta publicada, actividad enlazada y acceso restringido", () => {
  assert.equal(p.signals.reviewDate, "2025-08-20");
  assert.ok(p.signals.reply);
  assert.equal(ratingText({ ratingValue: 30, reviewCount: 2 }), "");
  assert.equal(
    inspectSource(
      html,
      "https://www.trustpilot.com/review/ideal.com.sv",
      "Trustpilot",
      "Ideal",
    ).length,
    3,
  );
  assert.deepEqual(
    inspectSource(
      '<meta property="og:title" content="Login">',
      "https://instagram.com/ideal",
      "Instagram",
      "Ideal",
    ),
    [],
  );
  assert.equal(
    socialUrl("https://www.instagram.com/ideal/?track=1")?.url,
    "https://www.instagram.com/ideal/",
  );
  for (const url of [
    "https://instagram.com.example.org/ideal",
    "https://www.facebook.com/sharer",
    "https://x.com:8080/test",
    "https://www.linkedin.com@intranet/xx",
  ])
    assert.equal(socialUrl(url), undefined);
});
test("las agendas y la mensajería directas permiten evaluar el contacto sin divulgar identificadores", () => {
  for (const [dest, name] of [
    [
      "https://outlook.office.com/bookwithme/user/private@example.com?x=1",
      "Agenda de citas",
    ],
    ["https://calendly.com/private/demo", "Agenda de citas"],
    ["https://m.me/private", "Messenger"],
    ["https://t.me/private", "Telegram"],
  ]) {
    const page = extractPage(
      html
        .replace("https://wa.me/5555555", dest)
        .replace("Cotiza por WhatsApp", "Agenda una demo"),
      p.url,
    );
    const review = digitalReview(
      [page],
      baseContext([page], null, page.url),
      "2026-12-14",
    );
    assert.ok(page.signals.directLink);
    assert.equal(page.channels[0].type, name);
    assert.doesNotMatch(page.channels[0].value, /private/);
    assert.equal(review.dimensions[2].score, 75);
  }
  const spoof = extractPage(
    html.replace(
      "https://wa.me/5555555",
      "https://calendly.com.example.org/private/demo",
    ),
    p.url,
  );
  assert.equal(spoof.signals.directLink, undefined);
});

test("la comparación bajo demanda verifica actividad y mercado y reserva el percentil para treinta sitios", async () => {
  const { peerScope, verifyPeer, selectPeerSample, summarizePeers } =
    await import("../supabase/functions/_shared/peers");
  const broker = extractPage(
    html.replace(/Seguros Ideal/g, "Bróker de seguros en Ecuador"),
    "https://ideal.ec/",
  );
  const scope = peerScope([broker]);
  assert.equal(scope?.country, "Ecuador");
  assert.equal(scope?.category, "Correduría de seguros");
  assert.equal(verifyPeer([p], scope!, "2026-12-14"), undefined);
  assert.equal(verifyPeer([broker], scope!, "2026-12-14")?.host, "ideal.ec");
  const peers = Array.from({ length: 30 }, (_, i) => ({
    host: "example-" + i + ".ec",
    brand: "Ejemplo " + i,
    x: 75,
    y: 70,
    score: 80,
  }));
  assert.equal(
    summarizePeers(85, "Ecuador", selectPeerSample(peers.slice(0, 2))),
    null,
  );
  const sample = selectPeerSample([
    ...peers.slice(0, 3),
    { ...peers[2], host: "duplicate.ec" },
  ]);
  assert.equal(summarizePeers(85, "Ecuador", sample)?.average, 80);
  assert.equal(summarizePeers(85, "Ecuador", sample)?.below, null);
  assert.equal(
    summarizePeers(85, "Ecuador", selectPeerSample(peers))?.below,
    100,
  );
});
