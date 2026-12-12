import assert from "node:assert/strict";
import test from "node:test";
import { readEvidence, screenshotPreview } from "../src/dynamic";
import { readEntryPage, readPublicPage } from "../src/net";
const site = "https://example.com/";
const description =
  "Ofrecemos seguros para vehículos y viviendas con atención personalizada para familias.";
const shell =
  '<title>Seguros</title><meta name="description" content="' +
  description +
  '"><body><app-root></app-root><script src="main.js"></script></body>';

test("la lectura dinámica conserva la ruta final y extrae enlaces de la página renderizada", async (t) => {
  t.mock.method(globalThis, "fetch", async (url: string) => {
    assert.equal(url, "https://r.jina.ai/" + site);
    return Response.json({
      data: {
        url: site,
        finalUrl: site + "inicio",
        httpStatus: 200,
        content:
          "# Seguros para familias\n" +
          description +
          "\n[Contáctanos](https://example.com/contacto)\n[Llamar](tel:22223333)\n[Instagram](https://instagram.com/seguros)",
      },
    });
  });
  const p = await readEvidence(shell, site + "empresa/", site);
  assert.equal(p.reading, "rendered");
  assert.equal(p.url, site + "inicio");
  assert.equal(p.next[0].url, site + "contacto");
  assert.equal(p.channels[0].value, "22223333");
  assert.equal(p.channels[1].value, "https://instagram.com/seguros");
});
test("si falla la lectura dinámica o cambia el dominio, solo conserva la descripción verificada", async (t) => {
  const request = t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      data: {
        url: site,
        httpStatus: 200,
        finalUrl: "https://otro.com/",
        content: "otro sitio ".repeat(100),
      },
    }),
  );
  for (const url of [site, site + "?ref=privado"]) {
    const page = await readEvidence(shell, url, url);
    assert.equal(page.reading, "metadata");
    assert.deepEqual(page.signals, { description });
    assert.deepEqual(page.next, []);
  }
  await assert.rejects(
    readEvidence(shell.replace("Seguros", "Access denied"), site, site),
    /verificación/,
  );
  assert.equal(request.mock.callCount(), 1);
});
test("la captura acepta el almacenamiento esperado y descarta orígenes arbitrarios", async (t) => {
  let screenshotUrl = "https://otro.com/image.png";
  const request = t.mock.method(
    globalThis,
    "fetch",
    async (url: string | URL) =>
      String(url).startsWith("https://r.jina.ai/")
        ? Response.json({ data: { url: site, httpStatus: 200, screenshotUrl } })
        : new Response(new Uint8Array([12]), {
            headers: { "content-type": "image/png" },
          }),
  );
  assert.equal(await screenshotPreview(site, site), undefined);
  assert.equal(request.mock.callCount(), 1);
  for (const folder of ["instant-screenshots", "screenshots"]) {
    screenshotUrl =
      "https://storage.googleapis.com/reader-6b7dc.appspot.com/" +
      folder +
      "/shot.png";
    assert.equal(
      (await screenshotPreview(site, site))?.headers.get("content-type"),
      "image/png",
    );
  }
});
test("sigue cadenas de redirección internas y detiene ciclos", async () => {
  const r = await readPublicPage(site, async (u) =>
    u.pathname.length < 5
      ? Response.redirect(u.href + "a")
      : new Response(shell, { headers: { "content-type": "text/html" } }),
  );
  assert.equal(r.url, site + "aaaa");
  await assert.rejects(
    readPublicPage(site, async () => Response.redirect(site)),
    /redirecciones/,
  );
});

test("la entrada recupera la página con www si falla el certificado del dominio ingresado", async () => {
  const attempts: string[] = [];
  const page = await readEntryPage(site + "seguros/", async (url) => {
    attempts.push(url.href);
    if (url.hostname === "example.com")
      throw Object.assign(new Error(), { code: "ERR_TLS_CERT_ALTNAME_INVALID" });
    return new Response(shell, { headers: { "content-type": "text/html" } });
  });
  assert.deepEqual(attempts, [site + "seguros/", "https://www.example.com/seguros/"]);
  assert.equal(page.url, "https://www.example.com/seguros/");
  assert.equal(page.html, shell);
});

test("también recupera una portada sin www ante un error HTTPS del servidor", async () => {
  const page = await readEntryPage("https://www.example.com/", async (url) =>
    url.hostname.startsWith("www.")
      ? new Response(null, { status: 526 })
      : new Response(shell, { headers: { "content-type": "text/html" } }),
  );
  assert.equal(page.url, site);
});

test("el reintento preserva el ámbito, el diagnóstico y las restricciones de acceso", async () => {
  for (const [input, response, reason] of [
    [site + "?origen=correo", new Response(null, { status: 526 }), /HTTPS/],
    [site, new Response(null, { status: 403 }), /autorización/],
    [site, new Response(null, { status: 429 }), /limitando/],
    [site, Response.redirect("https://otro.com/"), /recorrido público/],
    [site, Response.redirect("http://www.example.com/"), /insegura/],
  ] as const) {
    const attempts: string[] = [];
    await assert.rejects(readEntryPage(input, async (url) => {
      attempts.push(url.href);
      return response;
    }), reason);
    assert.deepEqual(attempts, [input]);
  }

  await assert.rejects(
    readEntryPage(site, async (url) => {
      if (url.hostname === "example.com") throw new DOMException("", "TimeoutError");
      return new Response(null, { status: 404 });
    }),
    /tardó demasiado/,
  );
});

test("un sitio sin descripción puede completar la lectura en el navegador sin ampliar el rastreo", async (t) => {
  const { browserEvidence } = await import("../src/dynamic");
  t.mock.method(
    globalThis,
    "fetch",
    async () => new Response(null, { status: 429 }),
  );
  const partial = await readEvidence(
    '<body><app-root></app-root><script src="app.js"></script></body>',
    site,
    site,
    true,
  );
  assert.equal(partial.reading, "pending");
  assert.equal(browserEvidence(partial, ""), undefined);
  const result = browserEvidence(
    partial,
    "# Productos\n" +
      description.repeat(2) +
      "\n[Contáctanos](https://example.com/contacto)\n[Llamar](tel:22223333)",
  );
  assert.equal(result?.reading, "browser");
  assert.deepEqual(result?.next, []);
  assert.equal(result?.channels[0].value, "22223333");
});
