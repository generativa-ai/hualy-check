import { digitalReview } from "../supabase/functions/_shared/digital";
import { buildReport } from "../supabase/functions/_shared/scoring";
import type { Page, View, Context } from "../supabase/functions/_shared/types";
// Only imported by the build script to produce a labeled, illustrative preview.
const url = "https://estudio-nopal.example/";
const context: Context = {
  name: "Estudio Nopal",
  industry: "Diseño de interiores",
  offer: "Diseño de interiores a medida",
  audience: "",
  value: "Proyecto a medida",
  model: "leads",
  observation: "",
  ai: false,
  aiNotice: "",
  manual: false,
};
const page: Page = {
  url,
  title: "Estudio Nopal",
  brand: "Estudio Nopal",
  heading: "Diseño de interiores a medida",
  headings: [],
  description: "",
  excerpt: "",
  signals: {
    heading: context.offer,
    description: "Diseño y ejecución de proyectos de interiores.",
    value: "Diseño a medida",
    cta: "Solicitar cotización",
    quote: "Cotizar un proyecto",
    product: "Proyecto integral",
    whatsapp: "Canal de WhatsApp",
    identity: "Sobre el estudio",
    email: "Correo de atención publicado",
  },
  channels: [],
  next: [],
};
const pages = [
  page,
  { ...page, url: url + "servicios", title: "Servicios del estudio" },
];
const answers = {
  source: "Referidos",
  volume: "Entre 20 y 69",
  response: "De 5 a 30 minutos",
  follow: "Seguimiento manual ocasional",
  challenge: "Dar seguimiento",
};
const report = buildReport(pages, context, answers, null);
for (const d of report.dimensions)
  for (const evidence of d.evidence) delete evidence.url;
export const example: View = {
  id: "example",
  digital:digitalReview(pages,context,"2026-12-14"),
  url,
  phase: "done",
  manual: null,
  context,
  questions: [],
  answers,
  report,
  missed: [],
  share_id: null,
  promo_interest: false,
  sources: pages.map(({ url, title }) => ({ url, title })),
  channels: [{ type: "WhatsApp", value: "Canal ilustrativo" }],
};
