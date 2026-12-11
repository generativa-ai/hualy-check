import test from "node:test";
import assert from "node:assert/strict";
import { extractPage } from "../src/extract";
import { interviewAudio } from "../supabase/functions/_shared/voice";
const html =
  '<meta property="og:image" content="/media/portada.webp"><meta name="theme-color" content="#165830"><title>Estudio</title><script type="application/ld+json">{"@type":"Product","review":{"@type":"Review","reviewBody":"Respondieron el mismo día."}}</script><h1>Diseño de oficinas</h1><p>Diseñamos oficinas de principio a fin para empresas que quieren un espacio propio. Nuestro equipo acompaña cada proyecto desde la primera consulta.</p><a href="https://instagram.com/estudio">Instagram</a>';
test("la recreación conserva contenido publicado y descarta imágenes externas", () => {
  const p = extractPage(html, "https://estudio.com/");
  assert.equal(p.previewImage, "https://estudio.com/media/portada.webp");
  assert.equal(p.review, "Respondieron el mismo día.");
  assert.equal(p.theme, "#165830");
  assert.equal(p.channels[0].value, "https://instagram.com/estudio");
  assert.equal(
    extractPage(
      html.replace(
        "/media/portada.webp",
        "https://example.org/media/portada.webp",
      ),
      p.url,
    ).previewImage,
    undefined,
  );
  assert.equal(
    extractPage(html.replace("reviewBody", "notReviewBody"), p.url).review,
    undefined,
  );
});
test("ElevenLabs recibe la pregunta o el archivo correcto y devuelve el resultado", async (t) => {
  const calls: string[] = [];
  t.mock.method(
    globalThis,
    "fetch",
    async (url: string, options: RequestInit) => {
      calls.push(url);
      assert.equal(new Headers(options.headers).get("xi-api-key"), "test");
      if (typeof options.body === "string") {
        assert.equal(
          JSON.parse(options.body).text,
          "¿Cómo llegan tus clientes?",
        );
        return new Response(new Uint8Array([3, 5]), {
          headers: { "content-type": "audio/mpeg" },
        });
      }
      const form = options.body as FormData;
      assert.equal(form.get("language_code"), "spa");
      assert.equal((form.get("file") as Blob).size, 3);
      return Response.json({ text: " Por referidos. " });
    },
  );
  const speak = await interviewAudio(
    "speak",
    "test",
    "¿Cómo llegan tus clientes?",
  );
  assert.equal(speak.headers.get("content-type"), "audio/mpeg");
  assert.deepEqual([...new Uint8Array(await speak.arrayBuffer())], [3, 5]);
  const transcript = await interviewAudio(
    "transcribe",
    "test",
    "",
    "AQID",
    "audio/mp4",
  );
  assert.equal((await transcript.json()).text, "Por referidos.");
  assert.equal(
    (await interviewAudio("transcribe", "test", "", "AQID", "text/html"))
      .status,
    422,
  );
  assert.equal(calls.length, 2);
});

test("la vista estática conserva la maquetación y limita los recursos al negocio", async () => {
  const { pagePreview } = await import("../src/preview");
  const fetched: string[] = [];
  const doc = await pagePreview(
    `<!DOCTYPE html><html><head>
    <script>runScript()</script><meta http-equiv="refresh" content="0;url=https://otro.com">
    <link rel="stylesheet" href="/css/main.css?v=1"></head>
    <body onload="alert(1)"><main class="hero"><h1>Mi negocio</h1>
    <a href="https://instagram.com/negocio/?ref=1">Instagram</a>
    <img src="/foto.webp"><img src="/checkout/action.png"><img src="https://otro.com/img.jpg">
    <iframe src="https://otro.com"></iframe><form action="/checkout"><input value="privado"></form>
    </main></body></html>`,
    "https://negocio.com/",
    async (url) => {
      fetched.push(url.pathname);
      return url.pathname.endsWith(".css")
        ? new Response(
            '.hero{background-image:url("../fondo.png");font-family:"Open Sans"}',
            { headers: { "content-type": "text/css" } },
          )
        : new Response(new Uint8Array([1, 2, 3]), {
            headers: { "content-type": "image/webp" },
          });
    },
  );
  assert.ok(doc);
  assert.match(doc, /default-src 'none'/);
  assert.match(doc, /<main class="hero"><h1>Mi negocio<\/h1>/);
  assert.match(doc, /font-family:"Open Sans"/);
  assert.match(doc, /background-image:url\("data:image\/webp;base64,AQID"\)/);
  assert.match(doc, /src="data:image\/webp;base64,AQID"/);
  assert.match(doc, /data-hx-link="https:\/\/instagram.com\/negocio\/"/);
  assert.doesNotMatch(
    doc,
    /onload|<script|<iframe|refresh|privado|checkout|otro.com/i,
  );
  assert.deepEqual(fetched.sort(), [
    "/css/main.css",
    "/fondo.png",
    "/foto.webp",
  ]);
});

test("una hoja de estilos inaccesible permite identificar el contenido como extracto", async () => {
  const { pagePreview } = await import("../src/preview");
  const result = await pagePreview(
    '<link rel="stylesheet" href="/principal.css"><main>Negocio</main>',
    "https://negocio.com/",
    async () => new Response(null, { status: 404 }),
  );
  assert.equal(result, null);
});

test("el enlace a Facebook no se confunde con una llamada a reservar", () => {
  const p = extractPage(
    html +
      '<a href="https://facebook.com/estudio">Facebook de Estudio</a><button>Cotiza</button>',
    "https://estudio.com/",
  );
  assert.equal(p.signals.cta, "Cotiza");
});

test("la pasarela solo prepara la página seleccionada entre las fuentes de la evaluación", async (t) => {
  const { gateway } = await import("../src/gateway");
  const view = {
    url: "https://estudio.com/",
    sources: [
      { url: "https://estudio.com/" },
      { url: "https://estudio.com/contacto" },
    ],
  };
  t.mock.method(globalThis, "fetch", async (_: URL, init: RequestInit) => {
    assert.equal(JSON.parse(String(init.body)).op, "get");
    return Response.json({ view });
  });
  const pages: string[] = [];
  const request = (index: number) =>
    gateway(
      new Request("https://hualy.com/api/preview", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ index, url: "https://otro.com/" }),
      }),
      {
        SUPABASE_URL: "https://example.supabase.co",
        HUALY_GATEWAY_TOKEN: "demo",
      },
      "test",
      async (url) => {
        pages.push(url.href);
        return new Response("<h1>Contacto</h1>" + html, {
          headers: { "content-type": "text/html" },
        });
      },
    );
  assert.equal((await request(9)).status, 404);
  const page = await request(1);
  assert.match((await page.json()).document, /<h1>Contacto<\/h1>/);
  assert.deepEqual(pages, [view.sources[1].url]);
});
