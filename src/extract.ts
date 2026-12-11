import {load} from 'cheerio/slim';
import {plain,fold,type Page} from '../supabase/functions/_shared/types';
import {cleanUrl,safeReadPath,sameBusiness} from './net';

const cta=/cotiz|solicit|agend|reserv|compr[ae]|anadir al carrito|agregar al carrito|add to (?:cart|bag)|buy now|book |request a quote|get a quote|contact|escrib|presupuesto|pedir|ordenar|shop now/i;
const purchase=/anadir al carrito|agregar al carrito|add to (?:cart|bag)|buy now|comprar ahora|checkout|finalizar compra|add[-_]to[-_]cart/i;
const quote=/cotiz|presupuesto|solicita.{0,12}(?:asesor|consulta)|agend.{0,12}(?:cita|reunion)|request a quote|book a call/i;
const socialHosts=/^(?:www\.|m\.)?(instagram\.com|facebook\.com|linkedin\.com|tiktok\.com|youtube\.com|x\.com)$/i;
const priority=(s:string)=>/contact|cotiz|presupuesto|quote/.test(s)?5:/servici|service|producto|product|colecci|collection|shop|tienda/.test(s)?4:/precio|tarifa|pricing|plan/.test(s)?3:/nosotros|about|faq|preguntas|envios|shipping|garantia/.test(s)?2:0;
const phone=/(?:\+\d{1,3}[\s.-]*)?(?:\(?\d{2,4}\)?[\s.-])\d{3,4}[\s.-]\d{3,4}/;
const email=/[\w.+-]+@[\w.-]+\.[a-z]{2,15}\b/i;
export function extractPage(html:string,address:string):Page{
  const $=load(html), url=new URL(address);
  const title=plain($('title').first().text(),180);
  const brand=plain($('meta[property="og:site_name"]').first().attr('content')||'',100);
  const description=plain($('meta[name="description"],meta[property="og:description"]').first().attr('content'),380);
  const signals:Record<string,string>={};const channels:Page['channels']=[];const candidates:Page['next']=[];
  const set=(k:string,v:string)=>{if(v&&!signals[k])signals[k]=plain(v,156)};
  const channel=(type:string,value:string)=>{if(value&&!channels.some(c=>c.type===type&&c.value===value)&&channels.length<18)channels.push({type,value:plain(value,220)})};
  $('script[type="application/ld+json"]').slice(0,8).each((_,el)=>{
    const raw=$(el).text().slice(0,45000);
    try{const data=JSON.parse(raw);const items=(Array.isArray(data)?data:[data]).flatMap(v=>v?.['@graph']||[v]).slice(0,45);
      for(const item of items){const type=String(item?.['@type']||'');if(/Product|Service/.test(type))set('product',plain(item?.name,120));if(/LocalBusiness|Organization/.test(type)&&item?.name)set('identity',plain(item.name,130));if(type==='FAQPage')set('faq','Sección de preguntas frecuentes');if(/AggregateRating|Review/.test(type)||item?.aggregateRating)set('testimony','Reseñas publicadas en el sitio');}
    }catch{/* Ignore invalid publisher markup. */}
  });
  $('script,style,noscript,template,svg,iframe,[hidden],[aria-hidden="true"]').remove();
  const heading=plain($('h1').first().text(),165);
  const headings=$('h1,h2,h3').map((_,e)=>plain($(e).text(),125)).get().filter(Boolean).slice(0,18);
  const body=plain($('body').length?$('body').text():$.root().text(),65000);
  const semantic=[$('main').first(),$('[role="main"]').first(),$('article').first(),$('body').first()].find(el=>el.length&&plain(el.text(),200).length>35);
  const paragraphs=(semantic?semantic.find('p,h1,h2,h3,li'):$('p,h1,h2,h3,li')).map((_,e)=>plain($(e).text(),300)).get().filter(x=>x.length>20).slice(0,38);
  const excerpt=plain(paragraphs.join(' · ')||body,1850);
  if(body.length<120||/checking your browser|just a moment\.\.\.|attention required!|access denied|verifying you are human/i.test(title+' '+heading))throw Error('El sitio no publicó suficiente contenido legible.');
  if(heading.length>=10&&!/^(inicio|home|bienvenid[oa]s?|welcome)[\s!.]*$/i.test(heading))set('heading',heading);
  if(description.length>=30)set('description',description);
  if(!signals.product){const product=headings.find(h=>/servicios de |productos de |colecci[oó]n|impresi[oó]n|asesor[ií]a|our services|our products/i.test(h));if(product)set('product',product)}
  const phrase=(k:string,re:RegExp)=>{const line=paragraphs.find(s=>re.test(fold(s)))||headings.find(s=>re.test(fold(s)));if(line)set(k,line)};
  phrase('audience',/\bpara (?:empresas|personas|equipos|familias|negocios|profesionales|emprendedores|quienes|ti|tu |los |las )|designed for|for businesses/);
  phrase('value',/especiali[sz]|personaliz|a medida|hecho a mano|artesanal|certificad|entrega|envio|garanti|experienc|custom |handmade|guarantee/);
  phrase('testimony',/testimon|casos de exito|opiniones de|resenas de|our clients|customer reviews|nos recomiendan/);
  phrase('faq',/preguntas frecuentes|frequently asked|common questions/);
  phrase('identity',/nuestra historia|quienes somos|sobre nosotros|our story|about us|nuestra empresa/);
  phrase('policy',/garantia|devoluci|cambios y |return policy|shipping policy|secure payment|pago seguro/);
  phrase('hours',/horario de atencion|lunes a viernes|opening hours|business hours/);
  phrase('location',/nuestra ubicacion|nuestra direccion|visitanos en|find us at|ubicados en/);
  const price=body.match(/(?:[$€£]\s?\d[\d.,]*|\d[\d.,]*\s?(?:€|USD|MXN|EUR)\b|\d[\d.,]*\s?€)/i);if(price)set('price',price[0]);
  $('a[href], button, input[type=submit]').slice(0,1300).each((_,el)=>{
    const e=$(el),href=e.attr('href')||'',raw=plain(e.text()||e.attr('aria-label')||e.attr('title')||e.attr('value')||e.find('img').attr('alt'),115);
    const label=fold(raw);let target:URL|null=null;try{if(href)target=new URL(href,url)}catch{}
    const functional=!!target&&['https:','http:','tel:','mailto:','whatsapp:'].includes(target.protocol)&&!href.startsWith('#');
    if(functional||e.is('button,input')){if(cta.test(label))set('cta',raw);if(quote.test(label))set('quote',raw);if(purchase.test(label+' '+href))set('cart',raw||'Acceso al carrito de compra')}
    if(!target)return;
    if(['wa.me','api.whatsapp.com','web.whatsapp.com','whatsapp.com'].includes(target.hostname)||target.protocol==='whatsapp:'){set('whatsapp','Enlace publicado a WhatsApp');channel('WhatsApp',target.hostname+target.pathname)}
    if(target.protocol==='mailto:'){const match=target.pathname.match(email);if(match){set('email','Correo comercial publicado');channel('Correo',match[0])}}
    if(target.protocol==='tel:'&&/\d{4}/.test(target.pathname.replace(/\D/g,''))){set('phone','Teléfono comercial publicado');channel('Teléfono',target.pathname)}
    if(!['https:','http:'].includes(target.protocol))return;
    if(socialHosts.test(target.hostname)){channel('Red social',target.origin+target.pathname);set('social','Enlace a '+target.hostname)}
    if((/^(?:www\.)?google\.[a-z.]+$/.test(target.hostname)&&target.pathname.startsWith('/maps'))||['maps.app.goo.gl','maps.google.com','g.page'].includes(target.hostname)){channel('Google Maps',target.origin+target.pathname);set('maps','Enlace a Google Maps')}
    if(!sameBusiness(url,target))return;
    if(functional&&(/\/(?:cart|carrito|cesta|checkout)(?:\/|$)/i.test(target.pathname)||target.searchParams.has('add-to-cart')))set('cart','Enlace al carrito de compra');
    if(/contact/.test(label+' '+target.pathname)&&functional)set('contact',raw||'Página de contacto');
    if(/preguntas-frecuentes|\/faq\b/.test(target.pathname))set('faq',raw||'Preguntas frecuentes');
    if(/devoluci|garantia|return-policy/.test(fold(target.pathname)))set('policy',raw||'Política comercial');
    if(!functional||!safeReadPath(target)||target.search||target.username||target.password||target.port)return;
    let clean:URL;try{clean=cleanUrl(target.href)}catch{return}
    if(clean.pathname.replace(/\/$/,'')===url.pathname.replace(/\/$/,''))return;
    const p=priority(fold(clean.pathname+' '+raw));
    if(p&&!candidates.some(c=>c.url===clean.href))candidates.push({url:clean.href,label:raw||clean.pathname,priority:p});
  });
  $('form').each((_,el)=>{const e=$(el);if(/\/cart(?:\/add)?(?:\.js)?\/?$/i.test(e.attr('action')||''))set('cart','Formulario de carrito publicado');if(e.find('textarea').length||e.find('input[type=email],input[type=tel]').length&&!/newsletter|suscri|subscribe|boletin|login|search/.test(fold((e.attr('class')||'')+' '+e.text()))){set('form','Formulario de contacto visible');const fields=e.find('input:not([type=hidden]):not([type=submit]),select,textarea').length;if(fields)set('formFields',String(fields))}});
  if(!signals.email){const m=body.match(email);if(m){set('email','Correo comercial publicado');channel('Correo',m[0])}}
  if(!signals.phone){const m=body.match(phone);if(m){set('phone','Número de contacto publicado');channel('Teléfono',m[0])}}
  const drawerText=$('h1,h2,h3,[role=dialog],.cart-empty').map((_,n)=>plain($(n).text(),150)).get().find(x=>/^(?:(?:mi|tu|el) )?carrito(?: de (?:la )?compra| est[áa] vac[ií]o)?[.!]?$/i.test(x));
  if(!signals.cart&&(drawerText||/shopping cart|(?:mi|tu) carrito|a[nñ]adir al carrito|agregar al carrito/i.test(body)))set('cart',drawerText||'Carrito visible en el sitio');
  return {url:url.href,title,brand,heading,headings,description,excerpt,signals,channels,next:candidates.sort((a,b)=>b.priority-a.priority).slice(0,12)};
}
