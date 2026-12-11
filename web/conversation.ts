import { conversationIntent } from "./conversationIntent";
import { requestsRepeat } from "./repeatQuestion";
import { endSilence } from "./turnTiming";
import { VoiceDetection } from "./voiceDetection";
const preferredMicrophone = "hualy.preferredMicrophone";

function rememberedInput() {
  try {
    return localStorage.getItem(preferredMicrophone) || "";
  } catch {
    return "";
  }
}

// One audio context per interview. Start it from the user's initial gesture so
// mobile browsers can also play subsequent questions without another tap.
export class ConversationAudio {
  readonly context = new AudioContext();
  deviceId = rememberedInput();
  noiseSuppression = true;
  presenceAudio?: AudioBuffer;
  private module?: Promise<void>;
  private mic?: MediaStream;
  constructor() {
    void this.context.resume().catch(() => {});
  }
  async openInput(deviceId: string, signal: AbortSignal) {
    signal.throwIfAborted();
    const microphone = await navigator.mediaDevices.getUserMedia({
      audio: {
        ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: this.noiseSuppression,
        autoGainControl: true,
      },
    });
    if (signal.aborted) {
      microphone.getTracks().forEach((track) => track.stop());
      signal.throwIfAborted();
    }
    return microphone;
  }
  adoptInput(microphone: MediaStream, deviceId: string) {
    this.release();
    this.mic = microphone;
    this.deviceId = deviceId;
  }
  rememberInput() {
    const deviceId =
      this.mic?.getAudioTracks()[0]?.getSettings().deviceId || this.deviceId;
    if (!deviceId || ["default", "communications"].includes(deviceId)) return;
    try {
      localStorage.setItem(preferredMicrophone, deviceId);
    } catch {
      /* Storage can be disabled. */
    }
  }
  async input(signal: AbortSignal) {
    signal.throwIfAborted();
    if (
      !this.mic?.getAudioTracks().some((track) => track.readyState === "live")
    ) {
      try {
        this.mic = await this.openInput(this.deviceId, signal);
      } catch (error) {
        if (
          !this.deviceId ||
          !(error instanceof DOMException) ||
          ![
            "NotFoundError",
            "OverconstrainedError",
            "NotReadableError",
          ].includes(error.name)
        )
          throw error;
        this.deviceId = "";
        this.mic = await this.openInput("", signal);
      }
    }
    if (!this.module)
      this.module = this.context.audioWorklet
        .addModule("/voice-capture.js")
        .catch((err) => {
          this.module = undefined;
          throw err;
        });
    await this.module;
    signal.throwIfAborted();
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

export class MicrophoneInterrupted extends Error {}

function capture(context: AudioContext, stream: MediaStream) {
  const source = context.createMediaStreamSource(stream);
  const node = new AudioWorkletNode(context, "hualy-capture", {
    channelCount: 1,
    channelCountMode: "explicit",
  });
  source.connect(node);
  node.connect(context.destination);
  return {
    node,
    stop() {
      node.onprocessorerror = null;
      node.port.onmessage = null;
      node.port.close();
      node.disconnect();
      source.disconnect();
    },
  };
}

function volume(frame: Float32Array) {
  let energy = 0;
  for (const sample of frame) energy += sample * sample;
  return Math.sqrt(energy / frame.length);
}

/** Wait for the capture graph to start. Silence is a valid microphone input. */
export async function prepareMicrophone(
  audio: ConversationAudio,
  signal: AbortSignal,
) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const stream = await audio.input(signal);
    signal.throwIfAborted();
    const track = stream.getAudioTracks()[0];
    const { node, stop } = capture(audio.context, stream);
    try {
      await new Promise<void>((resolve, reject) => {
        function complete(error?: unknown) {
          clearTimeout(timer);
          signal.removeEventListener("abort", abort);
          track.removeEventListener("ended", failed);
          stop();
          if (error) reject(error);
          else resolve();
        }
        const failed = () =>
          complete(
            new MicrophoneInterrupted("Se interrumpió la señal del micrófono."),
          );
        const abort = () => complete(signal.reason);
        const timer = window.setTimeout(failed, 1800);
        signal.addEventListener("abort", abort, { once: true });
        track.addEventListener("ended", failed, { once: true });
        node.onprocessorerror = failed;
        node.port.onmessage = () => {
          if (!track.muted && track.readyState === "live") complete();
        };
      });
      return;
    } catch (error) {
      if (!(error instanceof MicrophoneInterrupted) || attempt > 0) throw error;
      signal.throwIfAborted();
      audio.release();
      audio.noiseSuppression = false;
    }
  }
}

export async function listen(
  audio: ConversationAudio,
  signal: AbortSignal,
  activity: (
    speaking: boolean,
    level: number,
    thinking: boolean,
    waiting: boolean,
    playing: boolean,
    transcribing: boolean,
  ) => void,
  transcribe: (frames: Float32Array[]) => Promise<string>,
  mouth: (level: number) => void,
  prompt?: AudioBuffer,
  onSpeaking?: () => void,
  recoverSilentInput = false,
): Promise<{ text: string; preceding: string }> {
  const mic = await audio.input(signal);
  signal.throwIfAborted();
  const ctx = audio.context;
  let input = capture(ctx, mic);
  const rate = ctx.sampleRate;
  return new Promise((resolve, reject) => {
    let playback: AudioBufferSourceNode | undefined;
    // Let delayed speaker audio clear the capture graph before opening a turn.
    let listenAfter = 0;
    const reading = () => !!playback || ctx.currentTime < listenAfter;
    let cue: OscillatorNode | undefined;
    const voiceAnalyser = ctx.createAnalyser();
    voiceAnalyser.fftSize = 512;
    const voiceWave = new Float32Array(voiceAnalyser.fftSize);
    let acknowledged = false;
    let waiting = 0;
    let detection = new VoiceDetection();
    let alternative:
      { stream: MediaStream; graph: ReturnType<typeof capture> } | undefined;
    const alternateAbort = new AbortController();
    function stopOutput() {
      if (playback) {
        playback.onended = null;
        playback.stop();
        playback.disconnect();
        playback = undefined;
      }
      mouth(0);
      if (cue) {
        cue.stop();
        cue = undefined;
      }
    }
    function acknowledge() {
      const gain = ctx.createGain(),
        tone = ctx.createOscillator();
      const t = ctx.currentTime;
      tone.frequency.setValueAtTime(360, t);
      tone.frequency.exponentialRampToValueAtTime(440, t + 0.1);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.025, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      tone.connect(gain);
      gain.connect(voiceAnalyser);
      tone.onended = () => {
        tone.disconnect();
        gain.disconnect();
        if (cue === tone) cue = undefined;
      };
      cue = tone;
      tone.start(t);
      tone.stop(t + 0.15);
    }
    let frames: Float32Array[] = [];
    let segmentVoiced = false,
      longestPause = 0,
      pending = 0,
      closed = false;
    let text = "";
    let aside = "";
    let uploads = Promise.resolve();
    function queueSegment() {
      if (!segmentVoiced) return;
      const chunk = frames;
      frames = [];
      length = 0;
      segmentVoiced = false;
      pending++;
      uploads = uploads
        .then(async () => {
          if (closed) return;
          const piece = (await transcribe(chunk)).trim();
          if (!piece) return;
          if (conversationIntent(piece) || requestsRepeat(piece)) {
            aside = piece;
          } else {
            aside = "";
            text = [text, piece].filter(Boolean).join(" ");
          }
        })
        .catch((error) => {
          if (!closed)
            fail(
              error instanceof Error
                ? error.message
                : "Se interrumpió la transcripción.",
            );
        })
        .finally(() => {
          pending--;
        });
    }
    let length = 0,
      speech = false,
      quiet = 0;
    let track = mic.getAudioTracks()[0];
    function cleanup() {
      closed = true;
      stopOutput();
      voiceAnalyser.disconnect();
      clearTimeout(deadline);
      input.stop();
      closeAlternative();
      audio.mute();
      track.removeEventListener("ended", lost);
      signal.removeEventListener("abort", abort);
    }
    function finish() {
      cleanup();
      resolve({ text: aside || text, preceding: aside ? text : "" });
    }
    function fail(error: string | Error) {
      cleanup();
      reject(typeof error === "string" ? new Error(error) : error);
    }
    function abort() {
      cleanup();
      reject(signal.reason);
    }
    function lost() {
      const message =
        "El micrófono se desconectó. Conéctalo y reanuda la entrevista.";
      fail(speech ? message : new MicrophoneInterrupted(message));
    }
    // A suspended device may stop delivering frames. Never submit a partial answer on timeout.
    const stalled = () =>
      fail(
        "Se interrumpió la señal del micrófono. Reanuda cuando estés listo.",
      );
    let deadline = window.setTimeout(stalled, 25000);
    signal.addEventListener("abort", abort, { once: true });
    track.addEventListener("ended", lost, { once: true });
    function closeAlternative() {
      alternateAbort.abort();
      alternative?.graph.stop();
      alternative?.stream.getTracks().forEach((t) => t.stop());
      alternative = undefined;
    }
    function speakerLevel() {
      if (!playback && !cue) return 0;
      voiceAnalyser.getFloatTimeDomainData(voiceWave);
      return volume(voiceWave);
    }
    async function watchAlternative() {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const settings = track.getSettings();
      const defaultMic = devices.find(
        (d) => d.kind === "audioinput" && d.deviceId === "default",
      );
      const currentId = settings.deviceId || audio.deviceId;
      const group =
        settings.groupId ||
        (!currentId || currentId === "default"
          ? defaultMic?.groupId
          : undefined);
      const choice = devices
        .filter(
          (d) =>
            d.kind === "audioinput" &&
            d.label &&
            d.deviceId &&
            ![currentId, "default", "communications"].includes(d.deviceId) &&
            !(group && d.groupId === group) &&
            !/loopback|virtual|blackhole|soundflower|aggregate|multi.output|stereo mix/i.test(
              d.label,
            ),
        )
        .sort(
          (a, b) =>
            Number(/internal|built.in|integrado|macbook/i.test(b.label)) -
            Number(/internal|built.in|integrado|macbook/i.test(a.label)),
        )[0];
      if (!choice || closed || speech) return;
      const stream = await audio.openInput(
        choice.deviceId,
        alternateAbort.signal,
      );
      if (closed || speech) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      try {
        alternative = { stream, graph: capture(ctx, stream) };
      } catch {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const candidate = alternative;
      const candidateDetection = new VoiceDetection();
      const leadIn: Float32Array[] = [];
      candidate.graph.node.port.onmessage = ({
        data,
      }: {
        data: Float32Array;
      }) => {
        if (closed || speech || reading()) return;
        leadIn.push(data);
        if (leadIn.length * data.length > rate * 0.55) leadIn.shift();
        const level = candidateDetection.sample(
          volume(data),
          data.length / rate,
          speakerLevel(),
          !!playback,
        );
        if (!level.started) return;
        alternative = undefined;
        track.removeEventListener("ended", lost);
        input.stop();
        audio.adoptInput(candidate.stream, choice.deviceId);
        input = candidate.graph;
        track = candidate.stream.getAudioTracks()[0];
        track.addEventListener("ended", lost, { once: true });
        input.node.onprocessorerror = stalled;
        input.node.port.onmessage = onFrame;
        frames = [];
        length = 0;
        detection = candidateDetection;
        speech = true;
        segmentVoiced = true;
        stopOutput();
        for (const frame of leadIn) onFrame({ data: frame });
      };
    }
    function onFrame({ data: frame }: { data: Float32Array }) {
      if (closed) return;
      clearTimeout(deadline);
      deadline = window.setTimeout(stalled, 25000);
      const outputLevel = speakerLevel();
      if (reading()) {
        mouth(Math.min(1, outputLevel * 6));
        detection.sample(0, frame.length / rate, outputLevel, true);
        activity(false, 0, false, false, true, false);
        return;
      }
      const level = detection.sample(
        volume(frame),
        frame.length / rate,
        outputLevel,
        !!playback,
      );
      const detected = level.active;
      if (detected && cue) {
        cue.stop();
        cue = undefined;
      }
      if (!speech && level.started) {
        speech = true;
        closeAlternative();
        stopOutput();
      }
      if (!playback && !speech) waiting += frame.length;
      activity(
        speech,
        level.meter,
        speech && !detected && quiet >= rate * 0.9,
        waiting >= rate * 8 && !speech,
        !!playback,
        pending > 0 && !detected && quiet >= rate * 0.72,
      );
      if (
        !playback &&
        !speech &&
        waiting >= rate * 5 &&
        level.silentInput &&
        recoverSilentInput &&
        !alternative
      ) {
        fail(
          new MicrophoneInterrupted("El micrófono todavía no entrega señal."),
        );
        return;
      }
      frames.push(frame);
      length += frame.length;
      if (!segmentVoiced && !detected && length > rate * 0.55)
        length -= frames.shift()!.length;
      if (!speech) return;
      if (detected) {
        longestPause = Math.max(longestPause, quiet / rate);
        segmentVoiced = true;
      }
      quiet = detected ? 0 : quiet + frame.length;
      if (
        !acknowledged &&
        quiet >= rate * 0.68 &&
        length - quiet > rate * 2.5
      ) {
        acknowledged = true;
        acknowledge();
      }
      if (quiet >= rate * 0.72 || length >= rate * 29.4) queueSegment();
      if (
        !pending &&
        !segmentVoiced &&
        quiet / rate >= endSilence(aside || text, longestPause)
      )
        finish();
    }
    input.node.port.onmessage = onFrame;
    input.node.onprocessorerror = () =>
      fail(
        "Se interrumpió la entrada de audio. Reanuda para volver a conectar.",
      );
    voiceAnalyser.connect(ctx.destination);
    // Compare at most one other physical input locally. Only the selected voice is uploaded.
    if (
      recoverSilentInput &&
      !audio.deviceId &&
      typeof navigator.mediaDevices.enumerateDevices === "function"
    ) {
      void watchAlternative().catch(() => {});
    }
    if (prompt) {
      playback = ctx.createBufferSource();
      playback.buffer = prompt;
      playback.connect(voiceAnalyser);
      playback.onended = () => {
        playback?.disconnect();
        playback = undefined;
        listenAfter = ctx.currentTime + 0.42;
        mouth(0);
      };
      playback.start();
      onSpeaking?.();
    }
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
