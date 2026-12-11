import test from "node:test";
import assert from "node:assert/strict";
import { VoiceDetection } from "../web/voiceDetection";

test("detecta una voz baja con pausas entre sílabas", () => {
  const detector = new VoiceDetection();
  detector.sample(0.0009, 0.045, 0);
  const gap = detector.sample(0.0001, 0.03, 0);
  assert.equal(gap.active, false);
  assert.equal(detector.sample(0.0009, 0.05, 0).started, true);
});

test("distingue señal nula, ambiente tenue y fuga de audio del altavoz", () => {
  const detector = new VoiceDetection();
  assert.equal(detector.sample(0, 5.1, 0).silentInput, true);
  assert.equal(detector.sample(0.00008, 0.04, 0).silentInput, false);
  assert.equal(detector.sample(0.002, 0.12, 0.16).started, false);
  assert.equal(detector.sample(0.03, 0.09, 0.16).started, false);
  assert.equal(detector.sample(0.03, 0.08, 0, true).started, false);
  assert.equal(detector.sample(0.08, 0.19, 0.16).started, true);
});
