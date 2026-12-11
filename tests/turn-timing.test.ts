import test from "node:test";
import assert from "node:assert/strict";
import { endSilence } from "../web/turnTiming";
test("distingue un cierre explícito de una vacilación y respeta el ritmo de la persona", () => {
  assert.equal(endSilence("Eso es todo.", 0), 1.8);
  assert.equal(endSilence("Déjame pensar un poco…", 0), Infinity);
  assert.equal(endSilence("Llegan por Instagram. Déjame pensar.", 0), Infinity);
  assert.ok(endSilence("Nos encuentran por Google y…", 0) > 10);
  assert.ok(endSilence("Nos encuentran por Google.", 5) > 5);
});
