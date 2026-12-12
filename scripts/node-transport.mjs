import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { Readable } from "node:stream";
import { createGunzip, createBrotliDecompress, createInflate } from "node:zlib";
export function pinnedTransport(publicAddress) {
  return async (url, signal) => {
    const addresses = await lookup(url.hostname, { all: true, verbatim: true });
    if (!addresses.length)
      throw Object.assign(new Error("El dominio no tiene registros de dirección."), {
        code: "ENOTFOUND",
      });
    if (addresses.some((a) => !publicAddress(a.address)))
      throw Object.assign(new Error("El dominio apunta a una dirección no pública."), {
        code: "ERR_HUALY_NONPUBLIC_HOST",
      });
    const selected = addresses.find((a) => a.family === 4) || addresses[0];
    // Pin the actual connection; retain the original hostname for certificate verification and Host.
    return new Promise((resolve, reject) => {
      const library = url.protocol === "https:" ? https : http;
      const req = library.request(
        {
          hostname: selected.address,
          family: selected.family,
          servername: url.hostname,
          path: url.pathname + url.search,
          method: "GET",
          agent: false,
          signal,
          headers: {
            host: url.host,
            accept: "text/html,application/xhtml+xml",
            "accept-encoding": "gzip, br, deflate",
            "user-agent": "HualyScore/1.0 (commercial website review)",
          },
        },
        (res) => {
          const headers = new Headers();
          for (const [k, v] of Object.entries(res.headers))
            if (typeof v === "string") headers.set(k, v);
          const encoding = headers.get("content-encoding");
          const unzip =
            encoding === "gzip"
              ? createGunzip()
              : encoding === "br"
                ? createBrotliDecompress()
                : encoding === "deflate"
                  ? createInflate()
                  : null;
          let body = res;
          if (unzip) {
            res.on("error", (e) => unzip.destroy(e));
            body = res.pipe(unzip);
            unzip.on("close", () => res.destroy());
            headers.delete("content-encoding");
            headers.delete("content-length");
          }
          const status = res.statusCode || 500;
          if ([204, 205, 304].includes(status)) {
            body.resume();
            resolve(new Response(null, { status, headers }));
          } else
            resolve(new Response(Readable.toWeb(body), { status, headers }));
        },
      );
      req.on("error", reject);
      req.end();
    });
  };
}
