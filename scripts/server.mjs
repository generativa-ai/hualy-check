import { createServer } from "node:http";
import { Readable } from "node:stream";
import { handle, publicAddress } from "../.local-data/server.mjs";
import { pinnedTransport } from "./node-transport.mjs";
const port = Number(process.env.PORT || 4173),
  host = process.env.HUALY_LISTEN || "127.0.0.1";
const transport = pinnedTransport(publicAddress);
const server = createServer(async (req, res) => {
  try {
    const origin = "http://" + req.headers.host;
    const hasBody = !["GET", "HEAD"].includes(req.method);
    const request = new Request(new URL(req.url, origin), {
      method: req.method,
      headers: req.headers,
      ...(hasBody ? { body: Readable.toWeb(req), duplex: "half" } : {}),
    });
    const response = await handle(
      request,
      process.env,
      req.socket.remoteAddress || "local",
      transport,
    );
    res.writeHead(response.status, Object.fromEntries(response.headers));
    if (response.body) Readable.fromWeb(response.body).pipe(res);
    else res.end();
  } catch {
    res.writeHead(500, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "No se pudo completar la solicitud." }));
  }
});
server.listen(port, host, () =>
  console.log("Hualy Score en http://" + host + ":" + port),
);
