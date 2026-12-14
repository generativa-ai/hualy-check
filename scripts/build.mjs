import {cardArt} from "./card-art.mjs";
import { build } from "esbuild";
import { readFile, writeFile, mkdir, copyFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
await Promise.all(
  [".local-data", "dist/server", "dist/.openai"].map((d) =>
    mkdir(d, { recursive: true }),
  ),
);
await build({
  entryPoints: ["web/example.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  outfile: ".local-data/example.mjs",
});
const { example } = await import(
  pathToFileURL(resolve(".local-data/example.mjs")).href + "?v=" + Date.now()
);
if (example.report.score !== 72)
  throw Error("Revisa la puntuación del ejemplo de la portada.");
const virtual = (name, source) => ({
  name: name.replaceAll(":", "-"),
  setup(b) {
    b.onResolve({ filter: new RegExp("^" + name + "$") }, () => ({
      path: name,
      namespace: name,
    }));
    b.onLoad({ filter: /.*/, namespace: name }, () => ({
      contents: source,
      loader: "js",
    }));
  },
});
const bundles = await build({
  entryPoints: ["web/App.tsx"],
  bundle: true,
  write: false,
  outdir: "assets",
  minify: true,
  format: "esm",
  jsx: "automatic",
  target: ["es2022"],
  loader: { ".woff2": "dataurl", ".png": "dataurl" },
  plugins: [
    virtual(
      "virtual:hualy-example",
      "export const example=" + JSON.stringify(example),
    ),
  ],
  define: { "process.env.NODE_ENV": '"production"' },
  legalComments: "none",
});
const assets = {};
let script = "",
  style = "";
for (const out of bundles.outputFiles) {
  const ext = out.path.endsWith(".css") ? "css" : "js";
  const name =
    "/assets/hualy-" +
    createHash("sha256").update(out.contents).digest("hex").slice(0, 12) +
    "." +
    ext;
  assets[name] = {
    body: out.text,
    type:
      ext === "css"
        ? "text/css;charset=utf-8"
        : "text/javascript;charset=utf-8",
  };
  if (ext === "css") style = name;
  else script = name;
}
assets["/voice-capture.js"] = {
  body: await readFile("public/voice-capture.js", "utf8"),
  type: "application/javascript;charset=utf-8",
};
assets["/favicon.svg"] = {
  body: await readFile("public/favicon.svg", "utf8"),
  type: "image/svg+xml",
};
assets["/robots.txt"] = {
  body: "User-agent: *\nDisallow: /api/\n",
  type: "text/plain",
};
assets["/index.html"] = {
  type: "text/html;charset=utf-8",
  body:
    '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#0e0e10"><meta name="description" content="Evalúa el recorrido comercial de tu negocio y recibe un diagnóstico con evidencia y un plan de acción personalizado."><title>Hualy Score · Diagnóstico comercial</title><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="' +
    style +
    '"></head><body><div id="root"></div><script type="module" src="' +
    script +
    '"></script></body></html>',
};
const {coverJpeg, ...art} = await cardArt();
assets["/social/hualy-score.jpg"] = {body:coverJpeg,type:"image/jpeg",base64:true};
await writeFile(".local-data/social-cover.jpg",Buffer.from(coverJpeg,"base64"));
const artPlugin = virtual("virtual:hualy-art","export const art="+JSON.stringify(art));
const plugin = virtual(
  "virtual:hualy-assets",
  "export const assets=" + JSON.stringify(assets),
);
await Promise.all([
  build({
    entryPoints: ["src/worker.ts"],
    platform: "browser",
    format: "esm",
    target: "es2022",
    bundle: true,
    minify: true,
    legalComments: "none",
    outfile: "dist/server/index.js",
    plugins: [plugin, artPlugin],
  }),
  build({
    entryPoints: ["src/local.ts"],
    platform: "node",
    format: "esm",
    target: "node22",
    bundle: true,
    outfile: ".local-data/server.mjs",
    plugins: [plugin, artPlugin],
  }),
  copyFile(".openai/hosting.json", "dist/.openai/hosting.json"),
]);
console.log("Cliente, servidor y artefacto de despliegue listos.");
