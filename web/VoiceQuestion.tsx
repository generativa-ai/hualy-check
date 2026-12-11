import { useEffect, useRef, useState } from "react";
import { Mic, Pause, Play } from "lucide-react";
import type { Question } from "../supabase/functions/_shared/types";
import { ConversationAudio, listen, wavBase64 } from "./conversation";
import { Character } from "./Character";

type Props = {
  session: ConversationAudio;
  question: Question;
  token: string;
  saved: string;
  lastAnswer?: string;
  index: number;
  total: number;
  busy: boolean;
  error: string;
  submit: (answer: string) => void;
  write: () => void;
  previous?: () => void;
};
type State =
  | "loading"
  | "speaking"
  | "permission"
  | "listening"
  | "thinking"
  | "hearing"
  | "transcribing"
  | "saving"
  | "review"
  | "paused";
const labels: Record<State, string> = {
  loading: "Preparando la pregunta…",
  speaking: "Hualy está hablando",
  permission: "Conectando el micrófono…",
  listening: "Te escucho. Puedes hablar.",
  thinking: "Tómate tu tiempo. Sigo escuchando.",
  hearing: "Te estoy escuchando…",
  transcribing: "Entendiendo tu respuesta…",
  saving: "Guardando tu respuesta…",
  review: "Revisa tu respuesta",
  paused: "Conversación en pausa",
};

export default function VoiceQuestion({
  session,
  question,
  token,
  saved,
  lastAnswer,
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
    [draft, setDraft] = useState(saved),
    [attempt, setAttempt] = useState(0);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  useEffect(() => {
    if (state !== "paused") return;
    let active = true;
    void navigator.mediaDevices
      .enumerateDevices()
      .then((list) => {
        if (active)
          setDevices(
            list.filter(
              (d) =>
                d.kind === "audioinput" &&
                d.deviceId &&
                d.deviceId !== "default" &&
                d.deviceId !== "communications",
            ),
          );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [state]);
  const mouth = useRef<SVGGElement>(null);
  const controller = useRef<AbortController | null>(null),
    clip = useRef<ArrayBuffer | null>(null),
    meter = useRef<HTMLDivElement>(null);
  const onSubmit = useRef(submit);
  onSubmit.current = submit;
  function pause() {
    controller.current?.abort();
    session.release();
    setNotice("");
    setState("paused");
  }
  function resume() {
    void session.context.resume().catch(() => {});
    setAttempt((v) => v + 1);
  }
  useEffect(() => {
    const run = new AbortController();
    controller.current = run;
    const signal = run.signal;
    const headers = {
      "content-type": "application/json",
      authorization: "Bearer " + token,
    };
    async function post(op: string, data: Record<string, string>) {
      const res = await fetch("/api/" + op, {
        method: "POST",
        headers,
        signal,
        body: JSON.stringify({ question: question.id, ...data }),
      });
      if (!res.ok)
        throw Error(
          (await res.json().catch(() => ({}))).error ||
            "Se interrumpió la conexión. Puedes reanudar la entrevista.",
        );
      return res;
    }
    async function turn() {
      setNotice("");
      setState("loading");
      if (!clip.current)
        clip.current = await (await post("speak", {})).arrayBuffer();
      signal.throwIfAborted();
      const decoded = await session.context.decodeAudioData(
        clip.current.slice(0),
      );
      signal.throwIfAborted();
      if (session.context.state !== "running")
        throw Error("Pulsa Reanudar para activar el audio.");
      setState("permission");
      for (let tries = 0; tries < 2; tries++) {
        const text = await listen(
          session,
          signal,
          (heard, level, thinking) => {
            setState(thinking ? "thinking" : heard ? "hearing" : "listening");
            meter.current?.style.setProperty("--level", String(level));
          },
          async (frames) => {
            const audio = await wavBase64(frames, session.context.sampleRate);
            signal.throwIfAborted();
            const response = await post("transcribe", {
              audio,
              mime: "audio/wav",
            });
            return (await response.json()).text || "";
          },
          (level) => mouth.current?.style.setProperty("--open", String(level)),
          tries === 0 ? decoded : undefined,
          () => setState("speaking"),
        );
        signal.throwIfAborted();
        if (text) {
          setNotice("");
          setDraft(text);
          if (text.length > 350) {
            setState("review");
            return;
          }
          setState("saving");
          onSubmit.current(text);
          return;
        }
        setNotice(
          "Llegó sonido, pero no se reconocieron palabras. Repite tu respuesta cuando veas «Te escucho».",
        );
      }
      throw Error(
        "Llegó sonido sin palabras reconocibles. Comprueba el micrófono seleccionado o responde por escrito.",
      );
    }
    void turn().catch((e) => {
      if (signal.aborted) return;
      session.release();
      setState("paused");
      setNotice(
        e?.name === "NotAllowedError"
          ? "Permite el acceso al micrófono en tu navegador para conversar con Hualy."
          : e?.name === "NotFoundError"
            ? "Conecta un micrófono para continuar."
            : e.message || "Se interrumpió la entrevista.",
      );
    });
    function hidden() {
      if (document.hidden && !run.signal.aborted) {
        pause();
      }
    }
    document.addEventListener("visibilitychange", hidden);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      run.abort();
      session.mute();
    };
  }, [attempt, session, question.id, token]);

  const review = state === "review" || (state === "saving" && !!error);
  return (
    <section className="hx-scene hx-intro hx-voice">
      <div className="hx-stage">
        <Character state={state} mouth={mouth} />
        <div className="hx-caption">
          Entrevista · Pregunta {index + 1} de {total}
        </div>
        <h1>{question.title}</h1>
        <div className="hv-status" role="status">
          <Mic size={17} />
          {labels[state]}
        </div>
        <div
          className="hv-meter"
          ref={meter}
          data-active={state === "hearing" || state === "listening"}
          aria-hidden="true"
        >
          <i />
        </div>
        {notice && (
          <p className="hv-notice" role="status">
            {notice}
          </p>
        )}
        {lastAnswer && !review && (
          <details className="hv-last">
            <summary>Tu respuesta anterior</summary>
            <p>{lastAnswer}</p>
          </details>
        )}
        {review && (
          <div className="hv-review">
            <label htmlFor="hv-answer">
              Tu respuesta · Máximo 350 caracteres
            </label>
            <textarea
              id="hv-answer"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={3}
            />
            <button
              className="hx-primary"
              disabled={busy || !draft.trim() || draft.trim().length > 350}
              onClick={() => onSubmit.current(draft.trim())}
            >
              Guardar y continuar
            </button>
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        {state === "paused" && devices.length > 0 && (
          <label className="hv-input">
            Micrófono
            <select
              defaultValue={session.deviceId}
              onChange={(e) => {
                session.deviceId = e.target.value;
              }}
            >
              <option value="">Predeterminado del dispositivo</option>
              {devices.map((d, i) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || "Micrófono " + (i + 1)}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="hv-links">
          {state === "paused" ? (
            <button className="hx-primary" onClick={resume}>
              <Play size={15} />
              Reanudar
            </button>
          ) : (
            !review &&
            state !== "saving" && (
              <button className="hx-quiet" onClick={pause}>
                <Pause size={15} /> Pausar
              </button>
            )
          )}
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
