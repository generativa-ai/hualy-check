import { useEffect, useRef, useState } from "react";
import { Pause, Volume2, Square } from "lucide-react";

const labels = {
  idle: "Escuchar resumen de Hualy",
  loading: "Cancelar audio del resumen",
  playing: "Pausar resumen",
  paused: "Continuar resumen",
  ended: "Volver a escuchar",
  error: "Reintentar audio",
};

export default function ReportAudio({
  token,
  autoPlay,
  digital,
  onSpeaking,
}: {
  token: string;
  autoPlay: boolean;
  digital?: boolean;
  onSpeaking?: (v: boolean) => void;
}) {
  const [state, setState] = useState<keyof typeof labels>("idle");
  useEffect(() => {
    onSpeaking?.(state === "playing");
  }, [state, onSpeaking]);
  const startOnMount = useRef(autoPlay);
  const control = useRef<() => void>(() => {});

  useEffect(() => {
    const player = new Audio();
    let request: AbortController | undefined;
    let url = "";
    let active = true;
    function play() {
      void player.play().catch((error) => {
        if (active && error.name !== "AbortError")
          setState(error.name === "NotAllowedError" ? "idle" : "error");
      });
    }
    player.onplaying = () => setState("playing");
    player.onpause = () => setState(player.ended ? "ended" : "paused");
    player.onended = () => setState("ended");
    player.onerror = () => {
      URL.revokeObjectURL(url);
      url = "";
      setState("error");
    };
    control.current = async () => {
      if (request) {
        request.abort();
        request = undefined;
        setState("idle");
        return;
      }
      if (!player.paused) return player.pause();
      if (url) return play();
      const pending = new AbortController();
      request = pending;
      setState("loading");
      try {
        const response = await fetch("/api/speak", {
          method: "POST",
          headers: {
            authorization: "Bearer " + token,
            "content-type": "application/json",
          },
          body: JSON.stringify({ reply: digital ? "digital" : "report" }),
          signal: pending.signal,
        });
        if (
          !response.ok ||
          !response.headers.get("content-type")?.startsWith("audio/")
        )
          throw Error("Audio no disponible");
        const blob = await response.blob();
        if (pending.signal.aborted) return;
        url = URL.createObjectURL(blob);
        player.src = url;
        play();
      } catch {
        if (!pending.signal.aborted) setState("error");
      } finally {
        if (request === pending) request = undefined;
      }
    };
    if (startOnMount.current) control.current();
    return () => {
      active = false;
      request?.abort();
      player.onplaying =
        player.onpause =
        player.onended =
        player.onerror =
          null;
      player.pause();
      if (url) URL.revokeObjectURL(url);
    };
  }, [token, digital]);

  const Icon =
    state === "playing" ? Pause : state === "loading" ? Square : Volume2;
  return (
    <div className="hdb-buttons hdb-audio">
      <button
        type="button"
        className="hdb-btn hdb-btn-outline"
        aria-label={labels[state]}
        onClick={() => control.current()}
      >
        <Icon size={16} /> <span>{labels[state]}</span>
      </button>
      <span role="status">
        {state === "loading"
          ? "Hualy está preparando tu resumen…"
          : state === "error"
            ? "No pudimos reproducir el resumen. El informe está disponible."
            : state === "playing"
              ? "Hualy te cuenta lo más importante"
              : ""}
      </span>
    </div>
  );
}
