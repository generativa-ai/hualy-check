function words(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function isQuestionEcho(text: string, question: string) {
  const heard = words(text),
    expected = words(question);
  return (
    !!heard &&
    heard.split(" ").length >= 5 &&
    (" " + expected + " ").includes(" " + heard + " ")
  );
}

export function requestsRepeat(text: string) {
  const phrase = words(text)
    .replace(/^(?:perdon|disculpa|hualy) /, "")
    .replace(/ (?:por favor|hualy)$/, "");
  return /^(?:que (?:dijiste|dijo|dices|preguntaste|pregunto)|cual (?:era|es|fue) la pregunta|como (?:dijiste|dijo)|(?:no (?:te |le )?(?:escuche|oi|entendi))(?: la pregunta)?|(?:(?:me )?puedes |podrias |puede |podria )?(?:repetir|repite|repita|repiteme|repitame|repetirme)(?: (?:la pregunta|lo que dijiste|eso|otra vez))?|(?:una vez mas|otra vez))$/.test(
    phrase,
  );
}
