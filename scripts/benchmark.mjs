// node --import tsx scripts/benchmark.mjs domains.txt > .local-data/sample.ndjson
// Each line is a reviewed public business domain (one per company). Never use interview answers.
import { readFile } from "node:fs/promises";
import { pinnedTransport } from "./node-transport.mjs";
import { publicAddress, readEntryPage, readPublicPage } from "../src/net.ts";
import { extractPage } from "../src/extract.ts";
import { baseContext } from "../supabase/functions/_shared/interview.ts";
import { buildReport } from "../supabase/functions/_shared/scoring.ts";
const transport = pinnedTransport(publicAddress);
const queue = [
  ...new Set(
    (await readFile(process.argv[2], "utf8")).split(/\s+/).filter(Boolean),
  ),
];
async function scan(host) {
  const entry = await readEntryPage(host, transport);
  const home = extractPage(entry.html, entry.url);
  const pages = [home];
  for (const link of home.next.slice(0, 4)) {
    try {
      const next = await readPublicPage(link.url, transport, entry.url);
      if (!pages.some((p) => p.url === next.url))
        pages.push(extractPage(next.html, next.url));
    } catch {}
  }
  const context = baseContext(pages, null, entry.url);
  const web = buildReport(pages, context, {}, null)
    .dimensions.slice(0, 4)
    .map((d) => d.score);
  console.log(
    JSON.stringify({
      host: new URL(entry.url).hostname.replace(/^www\./, ""),
      title: home.title,
      model: context.model,
      web,
      sources: pages.map((p) => p.url),
      observed: new Date().toISOString(),
    }),
  );
}
await Promise.all(
  Array.from({ length: 4 }, async () => {
    while (queue.length) {
      const host = queue.shift();
      try {
        await scan(host);
      } catch (e) {
        console.error(host, e.message);
      }
    }
  }),
);
