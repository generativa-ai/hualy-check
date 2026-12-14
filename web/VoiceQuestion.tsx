import { useEffect, useRef, useState } from "react";
import { Mic, Pause, Play, RotateCcw } from "lucide-react";
import { anticipatedPrompt, conversationalPrompt } from "../supabase/functions/_shared/interview";
import type { Question } from "../supabase/functions/_shared/types";
import {
  ConversationAudio,
  MicrophoneInterrupted,
  listen,
  wavBase64,
} from "./conversation";
import { conversationIntent } from "./conversationIntent";
import { QuestionText } from "./QuestionText";
import { Character } from "./Character";
import { isQuestionEcho, requestsRepeat } from "./repeatQuestion";

type Props = {
  session: ConversationAudio;
  question: Question;
  nextQuestion?: Question;
  store: boolean;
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
  | "replying"
  | "saving"
  | "review"
  | "paused";
const labels: Record<State, string> = {
  loading: "Preparando la pregunta…",
  speaking: "Hualy está hablando",
  permission: "Conectando el micrófono…",
  listening: "Te escucho. Puedes hablar.",
  thinking: "Tómate tu tiempo. Sigo escuchando.",
  hearing: "Te sigo…",
  transcribing: "Te escucho…",
  replying: "Hualy está preparando su respuesta…",
  saving: "Un momento…",
  review: "Revisa tu respuesta",
  paused: "Conversación en pausa",
};

export default function VoiceQuestion({
  session,
  question,
  nextQuestion,
  store,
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
  const [readingTime, setReadingTime] = useState<number>();
  const [waitingForVoice, setWaitingForVoice] = useState(false);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  useEffect(() => {
    if (state !== "paused" && !waitingForVoice) return;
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
  }, [state, waitingForVoice]);
  const mouth = useRef<SVGGElement>(null);
  const controller = useRef<AbortController | null>(null),
    clip = useRef<AudioBuffer | null>(null),
    stage = useRef<HTMLDivElement>(null);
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
    async function post(
      op: string,
      data: Record<string, string>,
      requestSignal = signal,
    ) {
      const res = await fetch("/api/" + op, {
        method: "POST",
        headers,
        signal: requestSignal,
        body: JSON.stringify({ question: question.id, ...data }),
      });
      if (!res.ok)
        throw Error(
          (await res.json().catch(() => ({}))).error ||
            "Se interrumpió la conexión. Puedes reanudar la entrevista.",
        );
      return res;
    }
    function prepareNext(previous = "") {
      if (!nextQuestion || (!previous && session.prepared?.id === nextQuestion.id)) return;
      const id = nextQuestion.id;
      const clip = post("speak", { question: id, reply: "next", previous }, session.playbackRequests.signal)
        .then(async res => {
          const title = decodeURIComponent(res.headers.get("x-hualy-reply") || "");
          const audio = await session.context.decodeAudioData(await res.arrayBuffer());
          return { title, audio };
        })
        .catch(() => undefined);
      session.prepared = { id, clip };
    }
    async function turn() {
      setNotice("");
      setState("loading");
      setWaitingForVoice(false);
      const questionAudio = (async () => {
        // Use only the exact prompt confirmed after saving this turn. A
        // personalized follow-up can supersede the anticipated question.
        const prepared = session.prepared;
        if (prepared?.id === question.id) {
          session.prepared = undefined;
          const loaded = await prepared.clip;
          signal.throwIfAborted();
          if (loaded?.title === question.title) clip.current = loaded.audio;
        }
        if (!clip.current) {
          const res = await post("speak", {});
          const audio = await session.context.decodeAudioData(await res.arrayBuffer());
          signal.throwIfAborted();
          clip.current = audio;
        }
        return clip.current;
      })().catch((error) => {
        if (signal.aborted) throw error;
        setNotice("Puedes leer la pregunta y responder en voz alta.");
        return undefined;
      });
      // Ask for the mic while fetching the question so it is ready before playback.
      setState("permission");
      const [decoded] = await Promise.all([
        questionAudio,
        session.input(signal),
      ]);
      signal.throwIfAborted();
      if (session.context.state !== "running")
        throw Error("Pulsa Reanudar para activar el audio.");
      let presenceRequest: Promise<AudioBuffer | undefined> | undefined;
      const presence = () => {
        if (session.presenceAudio) return Promise.resolve(session.presenceAudio);
        return presenceRequest ??= post("speak", { reply: "presence" })
          .then((r) => r.arrayBuffer())
          .then((bytes) => session.context.decodeAudioData(bytes))
          .then((buffer) => session.presenceAudio = buffer)
          .catch(() => { presenceRequest = undefined; return undefined; });
      };
      // The channel and follow-up method often change the next question.
      // Wait for those two answers to avoid synthesizing two competing clips.
      const personalize = nextQuestion?.id === "volume" || nextQuestion?.id === "challenge";
      if (decoded && !personalize) prepareNext();
      let held = "";
      let spoken = question.title;
      let prompt = decoded,
        recovered = false,
        protectReplay = false;
      while (!signal.aborted) {
        let turn;
        try {
          turn = await listen(
            session,
            signal,
            (heard, level, thinking, waiting, playing, transcribing) => {
              setState(
                playing
                  ? "speaking"
                  : transcribing
                    ? "transcribing"
                    : thinking
                      ? "thinking"
                      : heard
                        ? "hearing"
                        : "listening",
              );
              setWaitingForVoice(waiting);
              if (heard) setNotice("");
              stage.current?.style.setProperty("--level", String(level));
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
            (level) =>
              mouth.current?.style.setProperty("--open", String(level)),
            prompt,
            () => {
              if (prompt === decoded) setReadingTime((prompt?.duration ?? 1.4) * 1000);
              void presence();
              setState("speaking");
            },
            !recovered,
          );
        } catch (error) {
          if (!(error instanceof MicrophoneInterrupted) || recovered)
            throw error;
          signal.throwIfAborted();
          recovered = true;
          prompt = undefined;
          session.release();
          session.noiseSuppression = false;
          setState("permission");
          setNotice("Reconectando el micrófono automáticamente…");
          continue;
        }
        prompt = undefined;
        signal.throwIfAborted();
        let { text } = turn;
        if (turn.preceding) held = [held, turn.preceding].filter(Boolean).join(" ");
        if (text && (isQuestionEcho(text, question.title) || isQuestionEcho(text, spoken))) {
          spoken = question.title;
          prompt = protectReplay ? undefined : decoded;
          protectReplay = true;
          if (!prompt)
            setNotice(
              "Te escucho. Puedes responder a la pregunta en pantalla.",
            );
          continue;
        }
        const intent = requestsRepeat(text) ? undefined : conversationIntent(text);
        if (intent) {
          setState("replying");
          if (intent === "presence") {
            spoken = "Sí, te escucho. Cuéntame, te sigo.";
            setNotice(spoken);
            prompt = await presence();
          } else {
            const reply = await post("speak", { reply: "inquiry", inquiry: text });
            spoken = decodeURIComponent(reply.headers.get("x-hualy-reply") || "");
            setNotice(spoken);
            prompt = await session.context.decodeAudioData(await reply.arrayBuffer());
          }
          signal.throwIfAborted();
          continue;
        }
        if (text && requestsRepeat(text)) {
          spoken = question.title;
          protectReplay = true;
          prompt = decoded;
          if (prompt) {
            setNotice("");
            continue;
          }
          setNotice(
            "Puedes leer la pregunta en pantalla y responder en voz alta.",
          );
          continue;
        }
        if (text) {
          text = [held, text].filter(Boolean).join(" ");
          session.rememberInput();
          setNotice("");
          setDraft(text);
          if (text.length > 350) {
            setState("review");
            return;
          }
          setState("saving");
          // Only replace a warmed clip when this answer changes the transition.
          // Synthesis runs in parallel with saving. Check the final title before playing.
          if (nextQuestion && (personalize ||
            conversationalPrompt(nextQuestion, text, store) !== anticipatedPrompt(nextQuestion, store)))
            prepareNext(text);
          onSubmit.current(text);
          return;
        }
        setNotice(
          "Llegó sonido, pero no se reconocieron palabras. Repite tu respuesta cuando veas «Te escucho».",
        );
      }
    }
    void turn().catch((e) => {
      if (signal.aborted) return;
      run.abort();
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
  }, [attempt, session, question.id, token, index, nextQuestion?.id, store]);

  const review = state === "review" || (state === "saving" && !!error);
  return (
    <section className="hx-scene hx-intro hx-voice">
      <div className="hx-stage" ref={stage}>
        <Character state={state} mouth={mouth} />
        <div className="hx-caption">
          Pregunta {index + 1} de {total}
        </div>
        <h1 aria-label={question.title}>
          <QuestionText
            text={question.title}
            duration={readingTime}
            waiting={state === "loading" || state === "permission"}
          />
        </h1>
        <div className="hv-status" role="status">
          <Mic size={17} />
          {labels[state]}
        </div>
        <div
          className="hv-meter"
          data-active={[
            "speaking",
            "listening",
            "hearing",
            "thinking",
          ].includes(state)}
          aria-hidden="true"
        >
          <i />
        </div>
        {waitingForVoice && state === "listening" && (
          <p className="hv-notice">
            Sigo aquí. Si al hablar no se mueve la barra, elige otro micrófono.
          </p>
        )}
        {notice && !waitingForVoice && (
          <p className="hv-notice" role="status">
            {notice}
          </p>
        )}
        {state === "saving" && !review && <p className="hv-notice">{draft}</p>}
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
        {(state === "paused" || (state === "listening" && waitingForVoice)) &&
          devices.length > 0 && (
            <label className="hv-input">
              Micrófono
              <select
                defaultValue={session.deviceId}
                onChange={(e) => {
                  controller.current?.abort();
                  session.release();
                  session.deviceId = e.target.value;
                  session.noiseSuppression = true;
                  resume();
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
          {["listening", "thinking", "hearing", "transcribing"].includes(
            state,
          ) && (
            <button
              className="hx-quiet"
              type="button"
              onClick={() => {
                controller.current?.abort();
                resume();
              }}
            >
              <RotateCcw size={15} /> Repetir pregunta
            </button>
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
