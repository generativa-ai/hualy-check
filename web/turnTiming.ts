import { requestsRepeat } from "./repeatQuestion";

import { conversationIntent } from "./conversationIntent";

// Timing is measured from the last voiced frame, including transcription time.
export function endSilence(text: string, longestPause: number) {
  if (requestsRepeat(text)) return 1.5;
  if (conversationIntent(text)) return 0.8;
  const words = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
  if (
    /^(?:eh|mmm|a ver|este|pues|un momento|dejame pensar(?: un poco)?|dame un (?:momento|segundo)|estoy pensando)$/.test(
      words,
    )
  )
    return Infinity;
  if (
    /\b(?:dejame pensar(?:lo)?(?: un poco)?|deja que piense|dame un (?:momento|segundo)|estoy pensando)$/.test(
      words,
    )
  )
    return Infinity;
  if (/\b(?:eso es todo|he terminado|eso seria todo|ya termine)$/.test(words))
    return 1.8;
  if (
    /\b(?:dejame pensar|deja que piense|dame un (?:momento|segundo)|un momento|estoy pensando|a ver|pues|este|eh|mmm|como se dice|por ejemplo|es decir|yo diria que|depende de|creo que|porque|pero|entonces|y|o|con|de|que)$/.test(
      words,
    )
  )
    return 14;
  return Math.max(1.65, Math.min(12, longestPause + 1.8));
}
