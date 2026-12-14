import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { Snapshot } from "../supabase/functions/_shared/digital";

export async function presencePdf(d: Snapshot, png: Blob) {
  const pdf = await PDFDocument.create();
  pdf.setTitle("Hualy Score · " + d.domain);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const page = pdf.addPage([595, 842]),
    image = await pdf.embedPng(await png.arrayBuffer());
  page.drawImage(image, { x: 0, y: 530, width: 595, height: 312 });
  let y = 500;
  function block(text: string, heading = false) {
    const font = heading ? bold : regular,
      size = heading ? 15 : 11;
    const clean = text
      .normalize("NFC")
      .replace(/[^\x20-\x7e\u00a0-\u00ff¿¡]/g, " ");
    let line = "";
    for (const word of clean.split(/\s+/)) {
      if (font.widthOfTextAtSize(line + " " + word, size) > 508) {
        print(line);
        line = "";
      }
      line = (line + " " + word).trim();
    }
    if (line) print(line);
    y -= 7;
    function print(t: string) {
      if (y < 30) return;
      page.drawText(t, {
        x: 38,
        y,
        font,
        size,
        color: heading ? rgb(0.69, 0.08, 0.34) : rgb(0.14, 0.12, 0.16),
      });
      y -= heading ? 22 : 15;
    }
  }
  block("Presencia digital  ·  " + d.date, true);
  block(d.detail);
  if (d.comparison?.average !== undefined)
    block(
      "Promedio de " +
        d.comparison.count +
        " sitios comparables en " +
        d.comparison.scope +
        " · " +
        d.comparison.average +
        "/100.",
    );
  if (d.comparison && d.comparison.below !== null)
    block(
      "Tu puntuación supera al " +
        d.comparison.below +
        "% de " +
        d.comparison.count +
        " sitios de tu sector y modelo comercial (" +
        d.comparison.scope +
        ").",
    );
  else if (!d.comparison)
    block(
      "Evaluación por criterios. Se necesitan al menos tres sitios similares para mostrar el promedio.",
    );
  block("Resultados por área", true);
  for (const v of d.dimensions)
    block(
      v.label + "  ·  " + (v.score === null ? "Sin evaluar" : v.score + "/100"),
    );
  block("Tres hallazgos", true);
  for (const f of d.findings) block(f);
  block("Siguiente paso", true);
  block(
    d.prompt +
      " Completa la entrevista para recibir tu plan de acción en score.hualy.ai.",
  );
  block(
    "Páginas leídas · " +
      d.evaluated +
      ". El perfil se basa en cuatro áreas con el mismo peso.",
  );
  const bytes = await pdf.save();
  return new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
}
