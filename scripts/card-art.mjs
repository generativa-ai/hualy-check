// The Worker has no native canvas. Rasterize the fixed artwork and Kanit glyphs once at build time.
import { createCanvas, GlobalFonts } from "@napi-rs/canvas";
import { zlibSync } from "fflate";
const pack = (bytes) => Buffer.from(zlibSync(bytes)).toString("base64");
export function cardArt() {
  if (
    !GlobalFonts.registerFromPath(
      "node_modules/@fontsource/kanit/files/kanit-latin-700-normal.woff",
      "Kanit",
    )
  )
    throw Error("Falta Kanit");
  const canvas = createCanvas(1200, 630),
    c = canvas.getContext("2d");
  const bg = c.createRadialGradient(945, 172, 0, 945, 172, 810);
  bg.addColorStop(0, "#631641");
  bg.addColorStop(0.55, "#241322");
  bg.addColorStop(1, "#100f14");
  c.fillStyle = bg;
  c.fillRect(0, 0, 1200, 630);
  function text(label, x, y, size, color = "#ffffff") {
    c.fillStyle = color;
    c.font = "700 " + size + "px Kanit";
    c.fillText(label, x, y);
  }
  text("HUALY.", 64, 88, 42);
  text("Score", 220, 88, 34, "#ff87c2");
  text("PRESENCIA DIGITAL", 64, 171, 24, "#ff87c2");
  text("¿Dónde está tu empresa?", 64, 568, 32);
  text("Pruébalo gratis en score.hualy.ai", 645, 568, 30, "#ff8ac2");
  c.fillStyle = "#ffffff40";
  c.fillRect(64, 510, 1072, 2);
  text("Confianza", 655, 78, 22, "#ffb6d9");
  text("Facilidad de contacto", 894, 474, 22, "#ffb6d9");
  c.fillStyle = "#ffffff09";
  c.fillRect(655, 100, 465, 330);

  c.fillStyle = "#ffb3db80";
  c.fillRect(957, 100, 2, 330);
  c.fillRect(655, 215, 465, 2);
  for (let i = 0; i <= 20; i++)
    for (let j = 0; j <= 14; j++) {
      c.fillStyle = "#ffffff30";
      c.fillRect(655 + i * 23.25, 100 + j * 23.57, 2, 2);
    }
  const base = pack(
    new Uint8Array(c.getImageData(0, 0, 1200, 630).data.buffer),
  );
  const glyphs = {};
  const chars =
    "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890. /%·-áéíóúÁÉÍÓÚñÑ¿?+";
  for (const ch of chars) {
    c.clearRect(0, 0, 120, 130);
    c.font = "700 96px Kanit";
    c.fillStyle = "white";
    c.fillText(ch, 4, 101);
    const width = Math.ceil(c.measureText(ch).width) + 8;
    const alpha = c
      .getImageData(0, 0, width, 130)
      .data.filter((_, i) => i % 4 === 3);
    glyphs[ch] = [width, pack(new Uint8Array(alpha.buffer))];
  }
  return { base, glyphs };
}
