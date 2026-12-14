import { fingerprint } from "../supabase/functions/_shared/crypto";

export type SavedLead = {
  name: string;
  company: string;
  email: string;
  whatsapp?: string | null;
};

export async function emailLead({
  apiKey, from, id, lead, promotion,
}: {
  apiKey: string;
  from: string;
  id: string;
  lead: SavedLead;
  promotion: boolean;
}) {
  const action = promotion ? "Solicitud de descuento" : "Diagnóstico guardado";
  const body = JSON.stringify({
    from,
    to: ["hey@hualy.ai"],
    reply_to: lead.email,
    subject: "Hualy Score · " + action,
    text: [
      action,
      "Empresa: " + lead.company,
      "Contacto: " + lead.name,
      "Correo: " + lead.email,
      "Teléfono: " + (lead.whatsapp || "Sin teléfono"),
      "Diagnóstico: " + id,
    ].join("\n"),
  });
  const headers = {
    authorization: "Bearer " + apiKey,
    "content-type": "application/json",
    "idempotency-key": "hualy-score/" + await fingerprint(body),
  };
  // Resend deduplicates retries if a prior request succeeded but timed out.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers,
        body,
        redirect: "error",
        signal: AbortSignal.timeout(3500),
      });
      await response.body?.cancel();
      if (response.ok) return true;
      if (response.status < 500 && response.status !== 429) return false;
    } catch {
      // Retry once with the same idempotency key.
    }
  }
  return false;
}
