import test from "node:test";
import assert from "node:assert/strict";
import { endSilence } from "../web/turnTiming";
test("distingue un cierre explícito de una vacilación y respeta el ritmo de la persona", () => {
  assert.ok(endSilence("Eso es todo.", 0) <= 0.6);
  assert.equal(endSilence("Déjame pensar un poco…", 0), Infinity);
  assert.equal(endSilence("Llegan por Instagram. Déjame pensar.", 0), Infinity);
  const unfinished = endSilence("Nos encuentran por Google y…", 0);
  assert.ok(unfinished >= 2 && unfinished <= 3);
  const simple = endSilence("Nos encuentran por Google.", 0);
  const resumed = endSilence("Nos encuentran por Google.", 5);
  assert.ok(simple >= 0.7 && simple < 1);
  assert.ok(resumed > simple && resumed <= 1.2);
});

test("contesta el saludo rápidamente y conserva las respuestas comerciales", async () => {
  const { conversationIntent } = await import("../web/conversationIntent");
  for (const phrase of ["Hola, hola, ¿me escuchas?", "¿Me oyes bien?", "Aló", "¿Sigues ahí?"]) {
    assert.equal(conversationIntent(phrase), "presence", phrase);
    assert.ok(endSilence(phrase, 0) < 1);
  }
  assert.equal(conversationIntent("¿A qué te refieres con consultas?"), "inquiry");
  assert.equal(conversationIntent("Hola, casi todos llegan por Instagram."), undefined);
  assert.ok(endSilence("Casi todos llegan por Instagram.", 0) < 2);
});
