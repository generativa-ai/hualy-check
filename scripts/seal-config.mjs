import { createHash, randomBytes, createCipheriv } from "node:crypto";
import { appendFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
// Run from the checkout with .env.local loaded. The one-use input is hidden by the caller.
const rl = createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: false,
});
console.log("Ready for the gateway secret on hidden stdin.");
const token = (await rl.question("")).trim();
rl.close();
if (!/^[a-f0-9]{64}$/.test(token) || !process.env.OPENAI_API_KEY)
  throw Error("Configuración incompleta.");
const url = new URL(process.argv[2]);
if (url.protocol !== "https:" || !url.hostname.endsWith(".supabase.co"))
  throw Error("Destino inválido.");
const hash = (s) => createHash("sha256").update(s).digest();
const iv = randomBytes(12),
  cipher = createCipheriv("aes-256-gcm", hash("hualy:openai:v1:" + token), iv);
const encrypted = Buffer.concat([
  cipher.update(process.env.OPENAI_API_KEY, "utf8"),
  cipher.final(),
  cipher.getAuthTag(),
]);
const envelope = iv.toString("base64") + "." + encrypted.toString("base64");
appendFileSync(
  ".env.local",
  "\nSUPABASE_URL=" +
    url.origin +
    "\nHUALY_GATEWAY_TOKEN=" +
    token +
    "\nHUALY_AI_ENVELOPE=" +
    envelope +
    "\n",
  { mode: 0o600 },
);
console.log(
  JSON.stringify({ fingerprint: hash(token).toString("hex"), envelope }),
);
