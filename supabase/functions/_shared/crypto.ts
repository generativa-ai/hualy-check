export const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
export async function fingerprint(value: string) {
  return hex(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
  );
}
export function randomToken() {
  return hex(crypto.getRandomValues(new Uint8Array(32)));
}
const bytes = (value: string) =>
  Uint8Array.from(atob(value), (ch) => ch.charCodeAt(0));
export async function openEnvelope(token: string, encoded: string) {
  if (!encoded) return "";
  const [iv, cipher] = encoded.split(".");
  const material = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode("hualy:openai:v1:" + token),
  );
  const key = await crypto.subtle.importKey("raw", material, "AES-GCM", false, [
    "decrypt",
  ]);
  const raw = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: bytes(iv) },
    key,
    bytes(cipher),
  );
  return new TextDecoder().decode(raw);
}
