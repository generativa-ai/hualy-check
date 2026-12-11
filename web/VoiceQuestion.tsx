import { useEffect, useRef, useState } from "react";
import { AudioLines, Mic, Square, Volume2, ArrowRight } from "lucide-react";
import type { Question } from "../supabase/functions/_shared/types";

type State =
  | "loading"
  | "speaking"
  | "ready"
  | "permission"
  | "recording"
  | "transcribing";
type Props = {
  question: Question;
  token: string;
  saved: string;
  index: number;
  total: number;
  busy: boolean;
  error: string;
  submit: (answer: string) => void;
  write: () => void;
  previous?: () => void;
};
async function encoded(blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 16384)
    binary += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return btoa(binary);
}
export default function VoiceQuestion({
  question,
  token,
  saved,
  index,
  total,
  busy,
  error,
  submit,
  write,
  previous,
}: Props) {
  const [state, setState] = useState<State>("loading"),
    [notice, setNotice] = useState(""),
    [answer, setAnswer] = useState(saved);
  const audio = useRef<HTMLAudioElement>(null),
    recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null),
    timer = useRef(0),
    request = useRef<AbortController | null>(null);
  const playingUrl = useRef("");
  const active = () => !!request.current && !request.current.signal.aborted;
  const headers = {
    "content-type": "application/json",
    authorization: "Bearer " + token,
  };
  async function speak() {
    setState("loading");
    setNotice("");
    try {
      if (!playingUrl.current) {
        const r = await fetch("/api/speak", {
          method: "POST",
          headers,
          body: JSON.stringify({ question: question.id }),
          signal: request.current?.signal,
        });
        if (!r.ok)
          throw Error(
            "ElevenLabs no pudo leer la pregunta. Puedes responderla en pantalla.",
          );
        const blob = await r.blob();
        if (!active()) return;
        playingUrl.current = URL.createObjectURL(blob);
      }
      const player = audio.current;
      if (!player || !active()) return;
      player.src = playingUrl.current;
      await player.play();
      if (active()) setState("speaking");
    } catch (e) {
      if (!active()) return;
      setState("ready");
      setNotice(
        e instanceof DOMException && e.name === "NotAllowedError"
          ? "Pulsa Escuchar pregunta para activar el audio."
          : "Puedes leer la pregunta o volver a escucharla.",
      );
    }
  }
  function release() {
    clearTimeout(timer.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }
  useEffect(() => {
    request.current = new AbortController();
    void speak();
    const player = audio.current;
    return () => {
      request.current?.abort();
      request.current = null;
      const rec = recorder.current;
      if (rec) {
        rec.onstop = null;
        rec.ondataavailable = null;
        rec.onerror = null;
        if (rec.state !== "inactive") rec.stop();
      }
      release();
      player?.pause();
      if (playingUrl.current) URL.revokeObjectURL(playingUrl.current);
    };
  }, []);
  async function record() {
    audio.current?.pause();
    setNotice("");
    setState("permission");
    try {
      const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!active()) {
        mic.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = mic;
      const mime = [
        "audio/webm;codecs=opus",
        "audio/mp4",
        "audio/ogg;codecs=opus",
        "audio/webm",
      ].find((m) => MediaRecorder.isTypeSupported(m));
      if (!mime)
        throw Error(
          "Este navegador no admite un formato de grabación compatible.",
        );
      const rec = new MediaRecorder(mic, {
        mimeType: mime,
        audioBitsPerSecond: 48000,
      });
      recorder.current = rec;
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      rec.onerror = () => {
        rec.onstop = null;
        release();
        setState("ready");
        setNotice("Se interrumpió la grabación. Puedes intentarlo de nuevo.");
      };
      rec.onstop = async () => {
        release();
        if (!active()) return;
        setState("transcribing");
        try {
          const blob = new Blob(chunks, { type: mime.split(";")[0] });
          if (!blob.size || blob.size > 1050000)
            throw Error("Repite la respuesta en una grabación más breve.");
          const audio = await encoded(blob);
          if (!active()) return;
          const r = await fetch("/api/transcribe", {
            method: "POST",
            headers,
            body: JSON.stringify({
              question: question.id,
              mime: blob.type,
              audio,
            }),
            signal: request.current?.signal,
          });
          const result = await r.json();
          if (!r.ok || !result.text)
            throw Error(
              result.error ||
                "No distinguí la respuesta. Puedes volver a grabarla.",
            );
          if (active()) {
            setAnswer(result.text);
            setNotice("Revisa tu respuesta antes de continuar.");
          }
        } catch (e) {
          if (active())
            setNotice(
              e instanceof Error
                ? e.message
                : "No pudimos transcribir el audio.",
            );
        } finally {
          if (active()) setState("ready");
        }
      };
      rec.start();
      setState("recording");
      timer.current = window.setTimeout(() => {
        if (rec.state === "recording") rec.stop();
      }, 45000);
    } catch (e) {
      release();
      if (active()) {
        setState("ready");
        setNotice(
          e instanceof DOMException && e.name === "NotAllowedError"
            ? "El micrófono está bloqueado. Puedes autorizarlo en tu navegador o escribir la respuesta."
            : "No pudimos iniciar el micrófono. Puedes responder por escrito.",
        );
      }
    }
  }
  const locked =
    busy ||
    state === "permission" ||
    state === "transcribing" ||
    state === "recording";
  return (
    <section className="hx-scene hx-intro hx-voice">
      <div className="hx-stage">
        <audio
          ref={audio}
          onEnded={() => setState("ready")}
          onError={() => {
            setState("ready");
            setNotice("Puedes leer la pregunta en pantalla.");
          }}
        />
        <div
          className="hx-orb"
          data-listening={state === "recording" || undefined}
          aria-hidden="true"
        >
          <AudioLines size={44} />
        </div>
        <div className="hx-caption">
          Entrevista · Pregunta {index + 1} de {total}
        </div>
        <h1>{question.title}</h1>
        <div className="hv-control">
          <button
            className="hx-quiet"
            disabled={locked || state === "loading"}
            onClick={() => void speak()}
          >
            <Volume2 size={16} /> Escuchar pregunta
          </button>
        </div>
        <button
          type="button"
          className="hx-primary"
          disabled={
            busy || ["loading", "permission", "transcribing"].includes(state)
          }
          onClick={() => {
            if (state === "recording") {
              recorder.current?.stop();
            } else void record();
          }}
        >
          {state === "recording" ? <Square size={17} /> : <Mic size={17} />}
          {state === "recording"
            ? "Terminar grabación"
            : state === "transcribing"
              ? "Transcribiendo…"
              : state === "permission"
                ? "Esperando el micrófono…"
                : answer
                  ? "Volver a grabar"
                  : "Hablar para responder"}
        </button>
        <small role="status">
          {notice ||
            (state === "recording"
              ? "Grabando · Hasta 45 segundos"
              : state === "speaking"
                ? "Hualy está haciendo la pregunta."
                : "El micrófono se activa al pulsar Hablar.")}
        </small>
        {answer && (
          <div className="hv-review">
            <label htmlFor="hv-answer">Tu respuesta</label>
            <textarea
              id="hv-answer"
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              disabled={locked}
              rows={3}
            />
            {answer.length > 350 && (
              <small>
                Resume tu respuesta a 350 caracteres para guardarla (
                {answer.length}/350).
              </small>
            )}
            <button
              className="hx-primary"
              disabled={locked || !answer.trim() || answer.length > 350}
              onClick={() => submit(answer.trim())}
            >
              {index === total - 1
                ? "Ver mi diagnóstico"
                : "Guardar y continuar"}{" "}
              <ArrowRight size={16} />
            </button>
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="hv-links">
          {previous && (
            <button className="hx-quiet" disabled={busy} onClick={previous}>
              Anterior
            </button>
          )}
          <button className="hx-quiet" disabled={busy} onClick={write}>
            Responder por escrito
          </button>
        </div>
      </div>
    </section>
  );
}
