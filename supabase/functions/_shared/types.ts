export const dimensions = [
  {
    id: "clarity",
    label: "Claridad de la propuesta",
    short: "Claridad",
    weight: 15,
  },
  {
    id: "conversion",
    label: "Facilidad de conversión",
    short: "Conversión",
    weight: 20,
  },
  {
    id: "access",
    label: "Accesibilidad y contacto",
    short: "Contacto",
    weight: 15,
  },
  {
    id: "trust",
    label: "Credibilidad y confianza",
    short: "Confianza",
    weight: 10,
  },
  {
    id: "response",
    label: "Capacidad de respuesta",
    short: "Respuesta",
    weight: 20,
  },
  {
    id: "follow",
    label: "Seguimiento de oportunidades",
    short: "Seguimiento",
    weight: 20,
  },
] as const;
export type DimensionId = (typeof dimensions)[number]["id"];
export type Model = "leads" | "store" | "mixed" | "unknown";
export type Origin = "Observada" | "Declarada" | "Inferida";
export type Page = {
  reading?: "rendered" | "metadata" | "browser" | "pending";
  url: string;
  title: string;
  brand: string;
  heading: string;
  headings: string[];
  description: string;
  excerpt: string;
  previewImage?: string;
  theme?: string;
  publicSignals?: import("./digital.ts").SourceSignal[];
  review?: string;
  signals: Record<string, string>;
  channels: { type: string; value: string }[];
  next: { url: string; label: string; priority: number }[];
};
export type Manual = {
  name: string;
  description: string;
  model: Model;
  channels: string;
};
export type Context = {
  name: string;
  industry: string;
  offer: string;
  audience: string;
  value: string;
  model: Model;
  observation: string;
  ai: boolean;
  aiNotice: string;
  manual: boolean;
};
export const answerIds = [
  "source",
  "volume",
  "response",
  "follow",
  "challenge",
] as const;
export type AnswerId = (typeof answerIds)[number];
export type Answers = Partial<Record<AnswerId, string>>;
export type Question = {
  id: AnswerId;
  title: string;
  baseTitle?: string;
  answeredFrom?: AnswerId;
  partialQuote?: string;
  options: string[];
};
export type Evidence = { origin: Origin; text: string; url?: string };
export type Dimension = {
  id: DimensionId;
  label: string;
  weight: number;
  score: number | null;
  why: string;
  evidence: Evidence[];
  strengths: string[];
  issues: string[];
  opportunities: string[];
};
export type Action = {
  tier: "Rápida" | "Estratégica" | "Transformación";
  area: string;
  problem: string;
  action: string;
  why: string;
  impact: string;
  effort: string;
  time: string;
  example?: string;
};
export type Match = {
  level: "Alta" | "Moderada" | "Baja" | "Información insuficiente";
  reasons: { need: string; feature: string }[];
  explanation: string;
};
export type Report = {
  locale?: string;
  rubricVersion?: string;
  score: number | null;
  coverage: number;
  classification: string;
  summary: string;
  dimensions: Dimension[];
  actions: Action[];
  match: Match;
  strengths: string[];
  opportunities: string[];
  journey: { label: string; status: string; detail: string }[];
  ai: boolean;
  aiNotice: string;
};
export type Phase =
  "new" | "home" | "manual" | "context" | "interview" | "done";
export type Row = {
  digital?: import("./digital.ts").Snapshot | null;
  digital_share?: string | null;
  comparison_started_at?: string | null;
  comparison_finished?: boolean;
  referral?: string | null;
  id: string;
  owner_hash: string;
  url: string;
  phase: Phase;
  pages: Page[];
  missed: string[];
  manual: Manual | null;
  context: Context | null;
  questions: Question[];
  answers: Answers;
  report: Report | null;
  lease_id: string | null;
  lease_until: string | null;
  share_id: string | null;
  promo_interest: boolean;
  created_at: string;
};
export type View = Pick<
  Row,
  | "id"
  | "digital"
  | "digital_share"
  | "url"
  | "phase"
  | "manual"
  | "context"
  | "questions"
  | "answers"
  | "report"
  | "missed"
  | "share_id"
  | "promo_interest"
> & {
  voiceAvailable?: boolean;
  sources: {
    reading?: Page["reading"];
    url: string;
    title: string;
    heading?: string;
    description?: string;
    brand?: string;
    cta?: string;
    socials?: string[];
    theme?: string;
    review?: string;
    previewImage?: string;
  }[];
  channels: { type: string; value: string }[];
  saved?: boolean;
};
export const plain = (s: unknown, max = 450) =>
  typeof s === "string"
    ? s
        .replace(/[\u0000-\u001f\u007f]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, max)
    : "";
export const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
export const known = (s?: string) =>
  !!s &&
  !/^(no lo s[eé]|no aplica|no s[eé]|prefiero no responder|desconozco|no estoy segur[oa])\b/i.test(
    s.trim(),
  );
export function publicView(r: Row): View {
  const {
    id,
    url,
    phase,
    manual,
    context,
    questions,
    answers,
    report,
    missed,
    share_id,
    promo_interest,
  } = r;
  return {
    id, url, phase, manual, context, questions, answers, report, missed, share_id, promo_interest,
    digital:r.digital, digital_share:r.digital_share,
    sources: r.pages.map((p) => ({
      url: p.url,
      reading: p.reading,
      title: p.title,
      heading: p.heading,
      description: p.description,
      brand: p.brand,
      cta: p.signals?.cta,
      socials: p.channels.filter((c) => c.type === "Red social").map((c) => c.value),
      theme: p.theme,
      review: p.review,
      previewImage: p.previewImage,
    })),
    channels: r.pages
      .flatMap((p) => p.channels)
      .filter(
        (v, i, a) =>
          a.findIndex((x) => x.type === v.type && x.value === v.value) === i,
      )
      .slice(0, 20),
  };
}
