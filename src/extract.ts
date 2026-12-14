import { publishedDate, ratingText } from "./publicSignals";
import { parseDocument, DomUtils } from "htmlparser2";
import type { Element } from "domhandler";
import { plain, fold, type Page } from "../supabase/functions/_shared/types";
import { cleanUrl, safeReadPath, sameBusiness } from "./net";

const cta =
  /cotiz|solicit|agend|reserv|compr[ae]|anadir al carrito|agregar al carrito|add to (?:cart|bag)|buy now|\bbook |request a quote|get a quote|contact|escrib|presupuesto|pedir|ordenar|shop now/i;
const purchase =
  /anadir al carrito|agregar al carrito|add to (?:cart|bag)|buy now|comprar ahora|checkout|finalizar compra|add[-_]to[-_]cart/i;
const quote =
  /cotiz|presupuesto|solicita.{0,12}(?:asesor|consulta)|agend.{0,12}(?:cita|reunion)|request a quote|book a call/i;
const socialHosts =
  /^(?:www\.|m\.)?(instagram\.com|facebook\.com|linkedin\.com|tiktok\.com|youtube\.com|x\.com)$/i;
const priority = (s: string) =>
  /contact|cotiz|presupuesto|quote/.test(s)
    ? 5
    : /servici|service|producto|product|colecci|collection|shop|tienda/.test(s)
      ? 4
      : /precio|tarifa|pricing|plan/.test(s)
        ? 3
        : /nosotros|about|faq|preguntas|envios|shipping|garantia/.test(s)
          ? 2
          : 0;
const phone =
  /(?:\+\d{1,3}[\s.-]*)?(?:\(?\d{2,4}\)?[\s.-])\d{3,4}[\s.-]\d{3,4}/;
const email = /[\w.+-]+@[\w.-]+\.[a-z]{2,15}\b/i;
export class SparsePage extends Error {
  constructor(
    public title: string,
    public description: string,
    public brand: string,
    public hasScripts: boolean,
  ) {
    super("El sitio no publicó suficiente contenido legible.");
  }
}
export function extractPage(html: string, address: string): Page {
  const doc = parseDocument(html),
    url = new URL(address);
  const all = DomUtils.findAll(() => true, doc.children);
  const text = (node: Element | undefined) =>
    node ? DomUtils.textContent(node) : "";
  const meta = (...names: string[]) =>
    all.find(
      (n) =>
        n.name === "meta" &&
        names.includes(
          (n.attribs.property || n.attribs.name || "").toLowerCase(),
        ),
    )?.attribs.content;
  const theme = meta("theme-color") || "";
  let review = "";
  const title = plain(
    text(all.find((n) => n.name === "title")) ||
      meta("og:title", "twitter:title"),
    180,
  );
  const brand = plain(meta("og:site_name"), 100);
  const description = plain(
    meta("description", "og:description", "twitter:description"),
    380,
  );
  const signals: Record<string, string> = {};
  const channels: Page["channels"] = [];
  const candidates: Page["next"] = [];
  const set = (k: string, v: string) => {
    if (v && !signals[k]) signals[k] = plain(v, 156);
  };
  const channel = (type: string, value: string) => {
    if (
      value &&
      !channels.some((c) => c.type === type && c.value === value) &&
      channels.length < 18
    )
      channels.push({ type, value: plain(value, 220) });
  };
  all
    .filter(
      (n) => n.name === "script" && n.attribs.type === "application/ld+json",
    )
    .slice(0, 8)
    .forEach((el) => {
      const raw = text(el).slice(0, 45000);
      try {
        const data = JSON.parse(raw);
        const items = (Array.isArray(data) ? data : [data])
          .flatMap((v) => v?.["@graph"] || [v])
          .slice(0, 45);
        for (const item of items) {
          const type = String(item?.["@type"] || "");
          if (/Product|Service/.test(type))
            set("product", plain(item?.name, 120));
          if (/LocalBusiness|Organization/.test(type) && item?.name)
            set("identity", plain(item.name, 130));
          const country = item?.address?.addressCountry;
          const addressCountry = typeof country === "string" ? country : country?.name;
          if(typeof addressCountry === "string") set("addressCountry",plain(addressCountry,50));
          const rating = ratingText(item?.aggregateRating);
          if (rating) set("rating", rating);
          const reviews = [item, ...[item?.review].flat()].slice(0, 8);
          for (const entry of reviews) {
            if (String(entry?.["@type"] || "").includes("Review")) {
              set("reviewDate", publishedDate(entry.datePublished));
              if (entry.replyFromBusiness?.text || entry.response?.text)
                set("reply", "Respuesta a una reseña publicada en el sitio");
            }
            if (!review && String(entry?.["@type"] || "").includes("Review"))
              review = plain(entry.reviewBody, 220);
          }
          if (type === "FAQPage") set("faq", "Sección de preguntas frecuentes");
          if (/AggregateRating|Review/.test(type) || item?.aggregateRating)
            set("testimony", "Reseñas publicadas en el sitio");
        }
      } catch {
        /* Ignore invalid publisher markup. */
      }
    });
  const hiddenTags = new Set([
    "script",
    "style",
    "noscript",
    "template",
    "svg",
    "iframe",
  ]);
  for (const node of all)
    if (
      hiddenTags.has(node.name) ||
      Object.hasOwn(node.attribs, "hidden") ||
      node.attribs["aria-hidden"] === "true"
    )
      DomUtils.removeElement(node);
  const visible = DomUtils.findAll(() => true, doc.children);
  const isHeading = (n: Element) => ["h1", "h2", "h3"].includes(n.name);
  const heading = plain(text(visible.find((n) => n.name === "h1")), 165);
  const headings = visible
    .filter(isHeading)
    .map((n) => plain(text(n), 125))
    .filter(Boolean)
    .slice(0, 18);
  const bodyNode = visible.find((n) => n.name === "body");
  const body = plain(DomUtils.textContent(bodyNode || doc), 65000);
  const main = [
    visible.find((n) => n.name === "main"),
    visible.find((n) => n.attribs.role === "main"),
    visible.find((n) => n.name === "article"),
    bodyNode,
  ].find((n) => n && plain(text(n), 200).length > 35);
  const paragraphs = DomUtils.findAll(
    (n) => ["p", "h1", "h2", "h3", "li"].includes(n.name),
    (main || doc).children,
  )
    .map((n) => plain(text(n), 300))
    .filter((t) => t.length > 20)
    .slice(0, 38);
  const excerpt = plain(paragraphs.join(" · ") || body, 1850);
  if (
    /checking your browser|just a moment\.\.\.|attention required!|access denied|verifying you are human/i.test(
      title + " " + heading + " " + body.slice(0, 180),
    )
  )
    throw Error("El sitio solicita una verificación de acceso.");
  if (body.length < 120)
    throw new SparsePage(
      title,
      description,
      brand,
      all.some(
        (n) => n.name === "script" && n.attribs.type !== "application/ld+json",
      ),
    );
  if (
    heading.length >= 10 &&
    !/^(inicio|home|bienvenid[oa]s?|welcome)[\s!.]*$/i.test(heading)
  )
    set("heading", heading);
  if (description.length >= 30) set("description", description);
  if (!signals.product) {
    const product = headings.find((h) =>
      /servicios de |productos de |colecci[oó]n|impresi[oó]n|asesor[ií]a|our services|our products/i.test(
        h,
      ),
    );
    if (product) set("product", product);
  }
  const phrase = (k: string, re: RegExp) => {
    const line =
      paragraphs.find((s) => re.test(fold(s))) ||
      headings.find((s) => re.test(fold(s)));
    if (line) set(k, line);
  };
  phrase(
    "audience",
    /\bpara (?:empresas|personas|equipos|familias|negocios|profesionales|emprendedores|quienes|ti|tu |los |las )|designed for|for businesses/,
  );
  phrase(
    "value",
    /especiali[sz]|personaliz|a medida|hecho a mano|artesanal|certificad|entrega|envio|garanti|experienc|custom |handmade|guarantee/,
  );
  phrase(
    "testimony",
    /testimon|casos de exito|opiniones de|resenas de|our clients|customer reviews|nos recomiendan/,
  );
  phrase("faq", /preguntas frecuentes|frequently asked|common questions/);
  phrase(
    "identity",
    /nuestra historia|quienes somos|sobre nosotros|our story|about us|nuestra empresa/,
  );
  phrase(
    "policy",
    /garantia|devoluci|cambios y |return policy|shipping policy|secure payment|pago seguro/,
  );
  phrase(
    "hours",
    /horario de atencion|lunes a viernes|opening hours|business hours/,
  );
  phrase(
    "location",
    /nuestra ubicacion|nuestra direccion|visitanos en|find us at|ubicados en/,
  );
  const price = body.match(
    /(?:[$€£]\s?\d[\d.,]*|\d[\d.,]*\s?(?:€|USD|MXN|EUR)\b|\d[\d.,]*\s?€)/i,
  );
  if (price) set("price", price[0]);
  const controls = visible
    .filter(
      (n) =>
        (n.name === "a" && n.attribs.href) ||
        n.name === "button" ||
        (n.name === "input" && n.attribs.type === "submit"),
    )
    .slice(0, 1300);
  controls.forEach((el) => {
    const href = el.attribs.href || "";
    const raw = plain(
      text(el).trim() ||
        el.attribs["aria-label"] ||
        el.attribs.title ||
        el.attribs.value ||
        DomUtils.findOne((n) => n.name === "img", el.children)?.attribs.alt,
      115,
    );
    const label = fold(raw);
    let target: URL | null = null;
    try {
      if (href) target = new URL(href, url);
    } catch {}
    const functional =
      !!target &&
      ["https:", "http:", "tel:", "mailto:", "whatsapp:"].includes(
        target.protocol,
      ) &&
      !href.startsWith("#");
    if (functional || el.name === "button" || el.name === "input") {
      if (cta.test(label)) set("cta", raw);
      if (quote.test(label)) set("quote", raw);
      if (purchase.test(label + " " + href))
        set("cart", raw || "Acceso al carrito de compra");
    }
    if (!target) return;
    if (
      [
        "wa.me",
        "api.whatsapp.com",
        "web.whatsapp.com",
        "whatsapp.com",
      ].includes(target.hostname) ||
      target.protocol === "whatsapp:"
    ) {
      set("whatsapp", "Enlace publicado a WhatsApp");
      channel("WhatsApp", target.hostname + target.pathname);
    }
    if (target.protocol === "mailto:") {
      const match = target.pathname.match(email);
      if (match) {
        set("email", "Correo comercial publicado");
        channel("Correo", match[0]);
      }
    }
    if (
      target.protocol === "tel:" &&
      /\d{4}/.test(target.pathname.replace(/\D/g, ""))
    ) {
      set("phone", "Teléfono comercial publicado");
      channel("Teléfono", target.pathname);
    }
    if (!["https:", "http:"].includes(target.protocol)) return;
    // These are public links only. Do not visit booking pages or save personal calendar identifiers.
    if (
      target.protocol === "https:" &&
      !target.username &&
      !target.password &&
      !target.port
    ) {
      const host = target.hostname.replace(/^www\./, "");
      const path = target.pathname;
      const calendar =
        ([
          "outlook.office.com",
          "outlook.office365.com",
          "outlook.live.com",
        ].includes(host) &&
          /^\/(?:bookwithme\/user|book|owa\/calendar)\/[^/]+/i.test(path)) ||
        ([
          "calendly.com",
          "cal.com",
          "meetings.hubspot.com",
          "calendar.app.google",
        ].includes(host) &&
          /^\/[a-zA-Z0-9_-]+/.test(path) &&
          /agend|demo|reserv|cita|cotiz|reunion|schedule|book|habla/.test(
            label,
          )) ||
        (host === "calendar.google.com" &&
          /\/appointments\/schedules\/[^/]+/.test(path));
      const messaging =
        (["m.me", "t.me"].includes(host) &&
          /^\/[a-zA-Z0-9_]{3,}\/?$/.test(path) &&
          !/^\/(share|joinchat|proxy)/i.test(path)) ||
        (host === "messenger.com" && /^\/t\/[^/]+/.test(path));
      if (calendar || messaging) {
        const name = calendar
          ? "Agenda de citas"
          : host === "t.me"
            ? "Telegram"
            : "Messenger";
        set("contact", name + " visible en el sitio");
        set("directLink", name + " con destino en " + host);
        set("cta", raw || name);
        if (calendar) set("booking", "Reserva de cita publicada");
        channel(name, host);
      }
    }
    if (socialHosts.test(target.hostname)) {
      channel("Red social", target.origin + target.pathname);
      set("social", "Enlace a " + target.hostname);
    }
    if (
      (/^(?:www\.)?google\.[a-z.]+$/.test(target.hostname) &&
        target.pathname.startsWith("/maps")) ||
      ["maps.app.goo.gl", "maps.google.com", "g.page"].includes(target.hostname)
    ) {
      channel("Google Maps", target.origin + target.pathname);
      set("maps", "Enlace a Google Maps");
    }
    if (!sameBusiness(url, target)) return;
    if (
      functional &&
      (/\/(?:cart|carrito|cesta|checkout)(?:\/|$)/i.test(target.pathname) ||
        target.searchParams.has("add-to-cart"))
    )
      set("cart", "Enlace al carrito de compra");
    if (/contact/.test(label + " " + target.pathname) && functional)
      set("contact", raw || "Página de contacto");
    if (/preguntas-frecuentes|\/faq\b/.test(target.pathname))
      set("faq", raw || "Preguntas frecuentes");
    if (/devoluci|garantia|return-policy/.test(fold(target.pathname)))
      set("policy", raw || "Política comercial");
    if (
      !functional ||
      !safeReadPath(target) ||
      target.search ||
      target.username ||
      target.password ||
      target.port
    )
      return;
    let clean: URL;
    try {
      clean = cleanUrl(target.href);
    } catch {
      return;
    }
    if (clean.pathname.replace(/\/$/, "") === url.pathname.replace(/\/$/, ""))
      return;
    const p = priority(fold(clean.pathname + " " + raw));
    if (p && !candidates.some((c) => c.url === clean.href))
      candidates.push({
        url: clean.href,
        label: raw || clean.pathname,
        priority: p,
      });
  });
  for (const form of visible.filter((n) => n.name === "form")) {
    if (/\/cart(?:\/add)?(?:\.js)?\/?$/i.test(form.attribs.action || ""))
      set("cart", "Formulario de carrito publicado");
    const fields = DomUtils.findAll(
      (n) => ["input", "select", "textarea"].includes(n.name),
      form.children,
    );
    const enquiry =
      fields.some((n) => n.name === "textarea") ||
      (fields.some((n) => ["email", "tel"].includes(n.attribs.type)) &&
        !/newsletter|suscri|subscribe|boletin|login|search/.test(
          fold((form.attribs.class || "") + " " + text(form)),
        ));
    if (enquiry) {
      set("form", "Formulario de contacto visible");
      set(
        "formFields",
        String(
          fields.filter((n) => !["hidden", "submit"].includes(n.attribs.type))
            .length,
        ),
      );
    }
  }
  if (!signals.email) {
    const m = body.match(email);
    if (m) {
      set("email", "Correo comercial publicado");
      channel("Correo", m[0]);
    }
  }
  if (!signals.phone) {
    const m = body.match(phone);
    if (m) {
      set("phone", "Número de contacto publicado");
      channel("Teléfono", m[0]);
    }
  }
  const drawerText = visible
    .filter(
      (n) =>
        isHeading(n) ||
        n.attribs.role === "dialog" ||
        (n.attribs.class || "").split(" ").includes("cart-empty"),
    )
    .map((n) => plain(text(n), 150))
    .find((x) =>
      /^(?:(?:mi|tu|el) )?carrito(?: de (?:la )?compra| est[áa] vac[ií]o)?[.!]?$/i.test(
        x,
      ),
    );
  if (
    !signals.cart &&
    (drawerText ||
      /shopping cart|(?:mi|tu) carrito|a[nñ]adir al carrito|agregar al carrito/i.test(
        body,
      ))
  )
    set("cart", drawerText || "Carrito visible en el sitio");
  if (!review) {
    review = plain(
      text(visible.find((el) => el.attribs.itemprop === "reviewBody")),
      220,
    );
  }
  if (!review) {
    const quote = visible.find((el) => {
      if (el.name !== "blockquote") return false;
      let parent: Element | null = el;
      for (let depth = 0; parent && depth < 5; depth++) {
        const label = [
          parent.attribs.id,
          parent.attribs.class,
          parent.attribs["aria-label"],
        ].join(" ");
        if (
          /testimonial|testimonio|reseña|resena|customer.review|client.review/i.test(
            label,
          )
        )
          return true;
        parent = parent.parent?.type === "tag" ? parent.parent : null;
      }
      return false;
    });
    review = plain(text(quote), 220);
  }
  let previewImage = "";
  const image =
    meta("og:image:secure_url", "og:image", "twitter:image") ||
    visible.find((el) => el.name === "img" && Number(el.attribs.width) >= 400)
      ?.attribs.src;
  if (image) {
    try {
      const asset = cleanUrl(new URL(image, url).href);
      if (
        sameBusiness(url, asset) &&
        asset.protocol === "https:" &&
        /^.*\.(?:png|jpe?g|webp)$/i.test(asset.pathname) &&
        !asset.search &&
        safeReadPath(new URL(asset.href.replace(/\.(?:png|jpe?g|webp)$/i, "")))
      )
        previewImage = asset.href;
    } catch {
      /* Some sites publish a CDN URL or omit a usable preview. */
    }
  }
  return {
    theme: /^#[a-f0-9]{6}$/i.test(theme) ? theme : undefined,
    previewImage: previewImage || undefined,
    review: review || undefined,
    url: url.href,
    title,
    brand,
    heading,
    headings,
    description,
    excerpt,
    signals,
    channels,
    next: candidates.sort((a, b) => b.priority - a.priority).slice(0, 12),
  };
}
