// The Worker has no native canvas. Rasterize the fixed artwork and Kanit glyphs once at build time.
import { createCanvas, GlobalFonts, loadImage, Path2D } from "@napi-rs/canvas";
import { zlibSync } from "fflate";
const pack = (bytes) => Buffer.from(zlibSync(bytes)).toString("base64");
export async function cardArt() {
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
  const original = await loadImage("web/assets/hualy-personaje.png");
  const character = createCanvas(480, 480);
  const face = character.getContext("2d");
  face.drawImage(original, 0, 0, 480, 480);
  const glass = face.createRadialGradient(271, 237, 4, 270, 224, 97);
  glass.addColorStop(0, "#200d20");
  glass.addColorStop(0.65, "#090912");
  glass.addColorStop(1, "#242431");
  face.fillStyle = glass;
  face.fill(
    new Path2D(
      "M187 209 Q188 180 204 173 Q230 160 268 159 Q311 158 324 178 Q337 196 337 230 Q337 252 325 260 Q309 271 267 271 Q213 272 199 257 Q186 246 187 209Z",
    ),
  );
  face.fillStyle = "#d7e6ff38";
  face.fill(
    new Path2D("M196 184 Q213 163 259 161 Q288 159 307 167 Q242 166 200 217Z"),
  );
  face.fillStyle = "#ff53b9";
  face.shadowColor = "#ff0088";
  face.shadowBlur = 13;
  for (const [x, y, width, height] of [
    [225, 194, 19, 40],
    [295, 193, 16, 38],
  ]) {
    face.beginPath();
    face.roundRect(x, y, width, height, width / 2);
    face.fill();
  }
  face.shadowBlur = 0;
  face.strokeStyle = "#ff7fcd";
  face.lineWidth = 4;
  face.lineCap = "round";
  face.stroke(new Path2D("M260 242 Q274 253 288 241"));
  const landing = createCanvas(1200, 630);
  const cover = landing.getContext("2d");
  cover.fillStyle = bg;
  cover.fillRect(0, 0, 1200, 630);
  for (const [radius, color, width] of [
    [210, "#f581c499", 2],
    [240, "#f581c444", 1],
    [265, "#f581c433", 1],
  ]) {
    cover.beginPath();
    cover.ellipse(911, 309, radius, radius * 0.54, -0.46, 0, 2 * Math.PI);
    cover.strokeStyle = color;
    cover.lineWidth = width;
    cover.stroke();
  }
  cover.drawImage(character, 681, 65, 468, 468);
  function coverText(label, x, y, size, color = "#fff") {
    cover.font = "700 " + size + "px Kanit";
    cover.fillStyle = color;
    cover.fillText(label, x, y);
  }
  coverText("HUALY.", 70, 100, 48);
  coverText("Score", 249, 100, 39, "#ff87c2");
  coverText("¿Cómo está tu", 70, 236, 76);
  coverText("empresa frente a", 70, 321, 76);
  coverText("la competencia?", 70, 406, 76, "#ff83c4");
  coverText("Analiza tu presencia digital", 74, 477, 34, "#e4d4df");
  cover.fillStyle = "#ff80bd";
  cover.beginPath();
  cover.roundRect(73, 513, 375, 58, 29);
  cover.fill();
  coverText("Gratis · Sin registro", 104, 552, 30, "#211019");
  coverText("score.hualy.ai", 872, 561, 36, "#ffb0db");
  const coverJpeg = landing.toBuffer("image/jpeg", 90).toString("base64");

  text("HUALY.", 64, 88, 42);
  text("Score", 220, 88, 34, "#ff87c2");
  text("PRESENCIA DIGITAL", 64, 171, 24, "#ff87c2");
  text("¿Dónde está tu empresa?", 64, 568, 32);
  text("Pruébalo gratis en score.hualy.ai", 495, 568, 30, "#ff8ac2");
  c.drawImage(character, 1007, 477, 133, 133);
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
  return { base, glyphs, coverJpeg };
}
