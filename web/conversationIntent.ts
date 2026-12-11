// Only treat a whole utterance as a microphone check. A greeting followed by
// business information is still a valid interview answer.
export function conversationIntent(
  text: string,
): "presence" | "inquiry" | undefined {
  const words = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .trim()
    .replace(/\s+/g, " ");
  if (!words) return;
  const greeting =
    /^(?:(?:hola|alo|oye|hey|buenas|hualy|perdon|disculpa)\s*)+$/;
  const check =
    /^(?:(?:hola|alo|oye|hey|hualy|perdon|disculpa|si) )*(?:(?:me (?:escuchas?|oyes?)|(?:puedes|puede) (?:escucharme|oirme)|se (?:escucha|oye)|estas ahi|sigues ahi|hay alguien)(?: bien)?(?: |$))+(?:hualy)?$/;
  if (greeting.test(words) || check.test(words)) return "presence";
  if (
    /^(?:(?:hola|oye|hualy|perdon|disculpa) )*(?:no (?:te )?entiendo(?: la pregunta)?$|no entendi (?:eso|a que te refieres)|a que te refieres|que (?:significa|quieres decir|quieres saber|es un|es una|cuenta como)|(?:me )?(?:puedes|podrias) (?:explicar|aclarar|darme|dar un ejemplo|decirme)|dame un ejemplo|me das un ejemplo|me explicas|puedo incluir|cuentan? (?:los|las|tambien)|como (?:se calcula|lo calculo|puedo saber)|por que (?:me preguntas|necesitas)|cuantas preguntas (?:son|faltan))\b/.test(
      words,
    ) ||
    /^(?:¿|como |cómo |cu[aá]l |qu[eé] |puedo |eso cuenta|a qu[eé] |y si |hay que |incluyo )[^?]+\?$/i.test(
      text.trim(),
    )
  )
    return "inquiry";
}
