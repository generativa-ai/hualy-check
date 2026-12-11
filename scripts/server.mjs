import { createServer } from "node:http";
import { isIP } from "node:net";
import { Readable } from "node:stream";
import { handle, publicAddress } from "../.local-data/server.mjs";
import { pinnedTransport } from "./node-transport.mjs";
const port = Number(process.env.PORT || 4173);
const onRailway = Boolean(process.env.RAILWAY_ENVIRONMENT_ID);
const host =
  process.env.HUALY_LISTEN || (onRailway ? "0.0.0.0" : "127.0.0.1");
const transport = pinnedTransport(publicAddress);
const server = createServer(async (req, res) => {
  try {
    const fromRailwayProxy =
      onRailway && req.headers["x-forwarded-proto"] === "https";
    const origin = `${fromRailwayProxy ? "https" : "http"}://${req.headers.host}`;
    const forwardedIp = fromRailwayProxy ? req.headers["x-real-ip"] : undefined;
    const clientIp =
      typeof forwardedIp === "string" && isIP(forwardedIp)
        ? forwardedIp
        : req.socket.remoteAddress || "local";
    const hasBody = !["GET", "HEAD"].includes(req.method);
    const request = new Request(new URL(req.url, origin), {
      method: req.method,
      headers: req.headers,
      ...(hasBody ? { body: Readable.toWeb(req), duplex: "half" } : {}),
    });
    const response = await handle(
      request,
      process.env,
      clientIp,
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
