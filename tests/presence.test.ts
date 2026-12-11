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
