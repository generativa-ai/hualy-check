# Hualy Score

Evaluador de preparación comercial en español. Lee hasta cinco páginas del sitio, entrega el cuadrante digital y ofrece una entrevista opcional para profundizar en la capacidad comercial. Ambos pasos funcionan sin registro. El formulario de captación aparece después del resultado. El ejemplo de Estudio Nopal es ficticio y se identifica en la interfaz.

## Ejecución

Requiere Node 22 y un proyecto Supabase con la migración y la Edge Function instaladas. El checkout de la presentación utiliza el proyecto Hualy-check-my-business. Las credenciales locales están en .env.local, fuera de Git.

~~~sh
npm ci
npm run dev
~~~

La vista local se sirve en http://127.0.0.1:4173. PORT y HUALY_LISTEN permiten cambiar el puerto y la interfaz.

~~~sh
npm run check
npm test
npm run build
~~~

El build genera el frontend React, el servidor local y el Worker ESM de Sites. La configuración de hosting vive en .openai/hosting.json. Los pesos y tipos compartidos están en supabase/functions/_shared/types.ts. El catálogo inicial de idioma está en supabase/functions/_shared/locales/es.ts. Cada informe nuevo conserva el idioma y la versión de rúbrica. Los identificadores de dimensiones, preguntas y modelos de venta son independientes de sus etiquetas.

## Supabase y OpenAI

1. Aplica supabase/migrations al proyecto de destino y despliega supabase/functions/diagnostico. La función autentica al servidor mediante una credencial privada antes de ejecutar operaciones. La verificación JWT de la pasarela de Supabase se configura en supabase/config.toml.
2. Genera un valor aleatorio de 32 bytes codificado en hexadecimal para HUALY_GATEWAY_TOKEN. Guarda su resumen SHA-256 hexadecimal en la fila id=1 de public.hualy_gateway. El original pertenece al entorno privado del servidor web.
3. Configura SUPABASE_URL y HUALY_GATEWAY_TOKEN en el servidor. Configura OPENAI_API_KEY como secreto nativo de la Edge Function. OPENAI_MODEL permite cambiar el modelo compatible con Responses y salidas estructuradas. La función usa gpt-4.1-mini por defecto.
4. El despliegue de la presentación usa la alternativa HUALY_AI_ENVELOPE. El script scripts/seal-config.mjs cifra la clave local con AES‑GCM. El valor cifrado y el secreto de la pasarela se inyectan desde el entorno de hosting. La función abre el valor después de autenticar la solicitud. Rotar el secreto de la pasarela requiere regenerar el valor cifrado.
5. La conexión a Postgres usa los secretos de servicio del runtime de Supabase. La aplicación de navegador solo llama a rutas de su propio origen. Las tablas tienen RLS y se restringen al rol de servicio.

## Criterios del diagnóstico

Las cuatro dimensiones de evidencia web tienen cuatro criterios cada una, definidos en scoring.ts. Cada criterio observado aporta 25 puntos a su dimensión. Los criterios se adaptan a venta asistida o compra directa. Cuando las páginas leídas no aportan señales verificables para una dimensión se registra como pendiente. Las dimensiones de respuesta y seguimiento usan tramos fijos derivados de las respuestas declaradas. Las respuestas desconocidas o no interpretables mantienen el valor ausente.

El resultado es la suma de cada puntaje por su peso dividida por el peso total evaluado. Se exige un mínimo de tres dimensiones y 50% de cobertura. Con evidencia menor se muestran hallazgos y acciones sin score global. La evaluación describe la muestra visitada. La IA personaliza el contexto, las preguntas y el plan. Si falla el proveedor, la pantalla identifica el uso de la rúbrica de respaldo.

Hualy Match se calcula aparte, con señales del modelo de venta, WhatsApp, consultas, atención, publicidad y seguimiento. El sistema no infiere tasas de conversión ni mide tiempos de respuesta mediante contactos de prueba.

## Captación y configuración comercial

Las evaluaciones, evidencia de páginas, respuestas, contexto y recomendaciones se guardan en hualy_assessments. Los contactos se guardan en hualy_leads. La casilla comercial comienza desmarcada y se guarda por separado. El formulario entrega un enlace privado y el plan descargable en texto. El resumen que decide compartir el usuario contiene únicamente el dominio, la clasificación, los puntajes y la cobertura.

Las empresas de seguros, bienes raíces y autos, y las que venden por leads, pueden solicitar el 50% de descuento del primer mes. El formulario solicita empresa, contacto, correo y teléfono internacional. Al guardar y descargar, el teléfono es opcional. La aplicación usa el país de la conexión cuando está disponible. Si falta, estima el prefijo con la zona horaria y el idioma del navegador. El prefijo se puede cambiar.

Configura `BREVO_API_KEY` como secreto y `BREVO_FROM_EMAIL` con un remitente verificado en Brevo. Tras guardar cada formulario, la aplicación envía los datos de contacto a `hey@hualy.ai`. Si el proveedor no acepta el envío, el contacto permanece en `hualy_leads` y se registra el error de entrega sin incluir datos personales.

| Variable | Uso |
| --- | --- |
| HUALY_INFO_URL | Destino para conocer la solución comercial |
| HUALY_OFFER_TERMS | Condiciones que se muestran antes de solicitar la oferta |
| HUALY_LEAD_WEBHOOK_URL | Destino HTTPS opcional para avisar del guardado, con el consentimiento declarado. Supabase conserva el registro principal si falla el envío |

## Verificación

npm test comprueba ponderación, ausencia de evidencia, entrevistas por modelo, señales de compra y validación de destinos con transporte simulado. Para repetir la prueba con dos negocios reales y respuestas operativas de prueba:

~~~sh
node --env-file=.env.local --import tsx scripts/check-live.mjs
~~~

Se puede pasar la URL de un despliegue como argumento. La prueba crea dos evaluaciones privadas en el proyecto conectado, usa OpenAI y comprueba la recuperación y la proyección compartible. El rastreador realiza únicamente lecturas de páginas. En el servidor local fija la conexión a una IP pública validada y verifica el nombre TLS. En Sites combina comprobación DNS y el acceso de Workers a Internet público. Cada redirección se valida y se excluyen rutas de cuenta, pago y mutaciones de carrito.

## Cuadrante y comparación

La migración de la base de datos digital y la función diagnostico preceden a la publicación del servidor. No hacen falta secretos adicionales. En el primer paso, claridad y confianza forman el eje vertical. Conversión y contacto forman el horizontal. Cada eje promedia sus dos áreas. El umbral alto es de 65 puntos. El indicador digital es la media de las cuatro áreas con el mismo peso. Una dimensión sin datos deja el resultado parcial y sin posición. El diagnóstico final conserva su ponderación original y compara el indicador digital con la media declarada de respuesta y seguimiento cuando ambas se pueden puntuar.

Los sitios comparables son dominios únicos del mismo sector y modelo comercial. Se excluye el dominio evaluado. Se consideran hasta 1.000 sitios de los últimos 180 días de la misma versión de rúbrica y el gráfico muestra hasta 300 posiciones. Se requieren 30 sitios, primero en el país inferido por el dominio territorial y luego en la muestra internacional. El porcentaje solo cuenta sitios con menor puntuación. La muestra no se ajusta por tamaño ni representa a todo el mercado. El cálculo queda guardado con la evaluación para que la tarjeta siga siendo estable.

La base inicial se obtuvo mediante lecturas públicas con el mismo extractor y revisión de sector. Para ampliar la muestra se puede ejecutar `node --import tsx scripts/benchmark.mjs dominios.txt` con un dominio comercial por línea. Revisar sector, identidad y modelo, eliminar registros con áreas pendientes y usar `coordinates` sobre el arreglo `web` antes de importar los valores agregados. Las nuevas evaluaciones de portadas verificables desde servidor actualizan la referencia del dominio. No se guardan contactos ni respuestas en esa tabla.

Las reseñas, fechas y respuestas estructuradas del sitio, la ficha pública por dominio de Trustpilot y hasta tres perfiles sociales enlazados son contexto complementario. Se ignoran accesos restringidos, respuestas sin evidencia interpretable o lecturas que exceden el plazo. No se utiliza una API de Google Business Profile ni se infiere actividad por la sola existencia de un enlace.

La descarga privada de PNG y PDF no publica datos. Solo crear enlace público habilita `/q/<uuid>` y su imagen social. La tarjeta proyecta únicamente el dominio, fecha, perfil, áreas agregadas, muestra y comparación. Las redes abren el editor del usuario. La consulta `scripts/funnel.sql` agrupa por día descargas, intención de compartir, inicios referidos, entrevistas, diagnósticos y leads. Las aperturas del editor no prueban que se haya publicado. Las acciones se deduplican por evaluación.

## Entrevista por voz

Configura `ELEVENLABS_API_KEY` en los secretos de la función de Supabase con permisos de Text to Speech y Speech to Text. Puedes elegir una voz de tu cuenta con `ELEVENLABS_VOICE_ID`. Ambos despliegues usan la misma función. Cuando la voz está disponible, el botón de inicio abre la entrevista hablada y permite interrumpir la pregunta hablando. Hualy transcribe por fragmentos y conserva el turno durante pausas para pensar. La boca del personaje sigue el audio reproducido. La persona puede pausar, volver a la pregunta anterior o corregir sus respuestas desde el diagnóstico. La alternativa escrita está disponible durante toda la entrevista.

## Recorrido visual y conversación

El recorrido muestra una vista estática del HTML de cada página consultada. La ruta privada `/api/preview` recibe el índice de la fuente y comprueba la evaluación antes de volver a leerla. Incorpora una selección limitada de estilos, imágenes y fuentes HTTPS del mismo sitio. No ejecuta scripts ni envía formularios. Si el diseño depende de JavaScript o recursos externos, la vista puede variar. Si no se consigue una vista utilizable, se identifica la imagen o el texto publicado. Las escenas de redes señalan los enlaces de la empresa en la página consultada. El resultado distingue los enlaces de las publicaciones públicas verificadas.

La entrevista escrita admite respuestas libres, sugerencias, repetición y aclaraciones sin avanzar al siguiente tema. Las aclaraciones se muestran durante el chat y no se incluyen en el diagnóstico. La voz y el texto comparten la lógica de preguntas y seguimiento. Para habilitar las aclaraciones personalizadas por escrito y las nuevas transiciones hay que desplegar la función `diagnostico` junto con el servidor y el cliente. El cuadrante requiere la migración digital.
