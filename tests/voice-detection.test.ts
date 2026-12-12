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

test("un ventilador continuo permite iniciar y terminar un turno de voz", () => {
  const detector = new VoiceDetection();
  for (let i = 0; i < 40; i++)
    assert.equal(detector.sample(0.008 + (i % 2) * 0.001, 0.045, 0).started, false);
  detector.sample(0.026, 0.045, 0);
  assert.equal(detector.sample(0.05, 0.045, 0).started, true);
  assert.equal(detector.sample(0.009, 0.045, 0).active, false);
});

test("un ruido aislado tras una pausa no abre otro fragmento, pero la voz sí", () => {
  const detector = new VoiceDetection();
  for (let i = 0; i < 20; i++) detector.sample(0.003, 0.045, 0);
  detector.sample(0.04, 0.045, 0);
  detector.sample(0.08, 0.045, 0);
  detector.resetOnset();
  assert.equal(detector.sample(0.04, 0.045, 0).started, false);
  assert.equal(detector.sample(0.09, 0.045, 0).started, false);
  for (let i = 0; i < 10; i++)
    assert.equal(detector.sample(0.003, 0.045, 0).started, false);
  detector.sample(0.04, 0.045, 0);
  detector.sample(0.02, 0.045, 0);
  assert.equal(detector.sample(0.08, 0.045, 0).started, true);
});
