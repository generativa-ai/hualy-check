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
    sender: { name: "Hualy Score", email: from.trim() },
    to: [{ email: "hey@hualy.ai" }],
    replyTo: { email: lead.email },
    subject: "Hualy Score · " + action,
    textContent: [
      action,
      "Empresa: " + lead.company,
      "Contacto: " + lead.name,
      "Correo: " + lead.email,
      "Teléfono: " + (lead.whatsapp || "Sin teléfono"),
      "Diagnóstico: " + id,
    ].join("\n"),
  });
  try {
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": apiKey.trim(), "content-type": "application/json" },
      body,
      redirect: "error",
      signal: AbortSignal.timeout(3500),
    });
    await response.body?.cancel();
    if (!response.ok) console.warn("hualy_lead_email_brevo", response.status);
    return response.ok;
  } catch {
    return false;
  }
}
