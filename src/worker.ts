import { handle } from "./static";
import { workerTransport } from "./net";
import type { Env } from "./gateway";
export default {
  fetch(request: Request, env: Env) {
    return handle(
      request,
      env,
      request.headers.get("cf-connecting-ip") || "shared-edge",
      workerTransport,
    );
  },
};
