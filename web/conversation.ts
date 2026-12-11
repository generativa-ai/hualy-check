// One audio context per interview. Start it from the user's initial gesture so
// mobile browsers can also play subsequent questions without another tap.
export class ConversationAudio {
  readonly context = new AudioContext();
  deviceId = "";
  private module?: Promise<void>;
  private mic?: MediaStream;
  constructor() {
    void this.context.resume().catch(() => {});
  }
  async input(signal: AbortSignal) {
    if (!this.module)
      this.module = this.context.audioWorklet
        .addModule("/voice-capture.js")
        .catch((err) => {
          this.module = undefined;
          throw err;
        });
    await this.module;
    signal.throwIfAborted();
    if (
      !this.mic?.getAudioTracks().some((track) => track.readyState === "live")
    ) {
      const mic = await navigator.mediaDevices.getUserMedia({
        audio: {
          ...(this.deviceId ? { deviceId: { exact: this.deviceId } } : {}),
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (signal.aborted) {
        mic.getTracks().forEach((t) => t.stop());
        signal.throwIfAborted();
      }
      this.mic = mic;
    }
    this.mic.getAudioTracks().forEach((t) => (t.enabled = true));
    return this.mic;
  }
  mute() {
    this.mic?.getAudioTracks().forEach((t) => (t.enabled = false));
  }
  release() {
    this.mic?.getTracks().forEach((t) => t.stop());
    this.mic = undefined;
  }
  close() {
    this.release();
    if (this.context.state !== "closed")
      void this.context.close().catch(() => {});
  }
}

export async function listen(
  audio: ConversationAudio,
  signal: AbortSignal,
  activity: (speaking: boolean, level: number) => void,
): Promise<Float32Array[]> {
  const mic = await audio.input(signal);
  signal.throwIfAborted();
  const ctx = audio.context;
  const source = ctx.createMediaStreamSource(mic);
  const node = new AudioWorkletNode(ctx, "hualy-capture", {
    channelCount: 1,
    channelCountMode: "explicit",
  });
  const rate = ctx.sampleRate;
  return new Promise((resolve, reject) => {
    const frames: Float32Array[] = [];
    let length = 0,
      speech = 0,
      quiet = 0,
      voiced = 0,
      floor = 0.0008;
    const track = mic.getAudioTracks()[0];
    function cleanup() {
      clearTimeout(initialSilence);
      clearTimeout(deadline);
      node.onprocessorerror = null;
      node.port.onmessage = null;
      node.port.close();
      node.disconnect();
      source.disconnect();
      audio.mute();
      track.removeEventListener("ended", lost);
      signal.removeEventListener("abort", abort);
    }
    function finish() {
      cleanup();
      resolve(frames);
    }
    function fail(message: string) {
      cleanup();
      reject(new Error(message));
    }
    function abort() {
      cleanup();
      reject(signal.reason);
    }
    function lost() {
      fail("El micrófono se desconectó. Conéctalo y reanuda la entrevista.");
    }
    const initialSilence = window.setTimeout(() => {
      if (!speech)
        fail(
          "No detecté voz. Comprueba el micrófono seleccionado y pulsa Reanudar.",
        );
    }, 18000);
    const deadline = window.setTimeout(() => {
      if (speech) finish();
      else
        fail(
          "No llega voz del micrófono. Comprueba la entrada seleccionada y reanuda cuando estés listo.",
        );
    }, 45000);
    signal.addEventListener("abort", abort, { once: true });
    track.addEventListener("ended", lost, { once: true });
    node.port.onmessage = ({ data: frame }: { data: Float32Array }) => {
      let energy = 0;
      for (const sample of frame) energy += sample * sample;
      const rms = Math.sqrt(energy / frame.length);
      const detected = rms > Math.max(0.002, Math.min(0.028, floor * 3));
      if (!detected) floor = 0.94 * floor + 0.06 * rms;
      voiced = detected ? voiced + frame.length : 0;
      if (!speech && voiced >= rate * 0.09) {
        speech = 1;
        clearTimeout(initialSilence);
      }
      activity(!!speech, Math.min(1, rms * 16));
      frames.push(frame);
      length += frame.length;
      if (!speech && length > rate * 0.55) length -= frames.shift()!.length;
      if (!speech) return;
      quiet = detected ? 0 : quiet + frame.length;
      if (quiet >= rate * 1.65 || length >= rate * 29.5) finish();
    };
    node.onprocessorerror = () =>
      fail(
        "Se interrumpió la entrada de audio. Reanuda para volver a conectar.",
      );
    source.connect(node);
    node.connect(ctx.destination);
  });
}

// Resample and lightly boost quiet speech into a universally decodable PCM WAV.
export async function wavBase64(frames: Float32Array[], rate: number) {
  const count = frames.reduce((n, f) => n + f.length, 0);
  const renderer = new OfflineAudioContext(
    1,
    Math.ceil((count * 16000) / rate),
    16000,
  );
  const input = renderer.createBuffer(1, count, rate);
  let at = 0;
  for (const f of frames) {
    input.getChannelData(0).set(f, at);
    at += f.length;
  }
  const player = renderer.createBufferSource();
  player.buffer = input;
  player.connect(renderer.destination);
  player.start();
  const samples = (await renderer.startRendering()).getChannelData(0);
  const raw = new ArrayBuffer(44 + samples.length * 2),
    view = new DataView(raw);
  const text = (i: number, s: string) => {
    for (let c = 0; c < s.length; c++) view.setUint8(i + c, s.charCodeAt(c));
  };
  text(0, "RIFF");
  view.setUint32(4, raw.byteLength - 8, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 16000, true);
  view.setUint32(28, 32000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, samples.length * 2, true);
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  const gain = Math.min(8, 0.95 / Math.max(0.001, peak));
  for (let i = 0; i < samples.length; i++)
    view.setInt16(44 + 2 * i, Math.round(32767 * gain * samples[i]), true);
  const bytes = new Uint8Array(raw);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 16384)
    binary += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return btoa(binary);
}

export async function playQuestion(
  context: AudioContext,
  bytes: ArrayBuffer,
  signal: AbortSignal,
) {
  const buffer = await context.decodeAudioData(bytes);
  signal.throwIfAborted();
  if (context.state !== "running")
    throw Error("El audio está en pausa. Pulsa Reanudar para activarlo.");
  return new Promise<void>((resolve, reject) => {
    const player = context.createBufferSource();
    player.buffer = buffer;
    player.connect(context.destination);
    const abort = () => {
      player.stop();
      reject(signal.reason);
    };
    player.onended = () => {
      signal.removeEventListener("abort", abort);
      player.disconnect();
      resolve();
    };
    signal.addEventListener("abort", abort, { once: true });
    player.start();
  });
}
