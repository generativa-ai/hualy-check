import { useEffect, useRef, useState } from "react";
import { LoaderCircle, Mic } from "lucide-react";
import { Character } from "./Character";
import { ConversationAudio } from "./conversation";

type Props = {
  onReady: (session: ConversationAudio) => void;
  onWritten: () => void;
};

export default function MicrophoneSetup({ onReady, onWritten }: Props) {
  const pending = useRef<{
    abort: AbortController;
    audio: ConversationAudio;
  } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    heading.current?.focus();
    return () => {
      pending.current?.abort.abort();
      pending.current?.audio.close();
    };
  }, []);
  async function enable() {
    if (pending.current) return;
    setBusy(true);
    setError("");
    const abort = new AbortController();
    let audio: ConversationAudio | undefined;
    try {
      audio = new ConversationAudio();
      pending.current = { abort, audio };
      await audio.input(abort.signal);
      abort.signal.throwIfAborted();
      pending.current = null;
      onReady(audio);
    } catch (reason) {
      if (abort.signal.aborted) return;
      audio?.close();
      pending.current = null;
      setBusy(false);
      const name = reason instanceof Error ? reason.name : "";
      setError(
        name === "NotAllowedError"
          ? "Activa el permiso de micrófono en tu navegador y vuelve a intentarlo."
          : name === "NotFoundError"
            ? "Conecta un micrófono y vuelve a intentarlo."
            : "No pudimos preparar el micrófono. Intenta de nuevo o continúa por escrito.",
      );
    }
  }
  return (
    <section className="hx-scene hx-intro" aria-labelledby="microphone-title">
      <div className="hx-stage">
        <Character />
        <h1 id="microphone-title" ref={heading} tabIndex={-1}>
          Activa tu micrófono
        </h1>
        <p>
          Hualy usará el micrófono para escuchar tus respuestas en esta
          entrevista. Cuando el navegador te lo pida, elige{" "}
          <strong>Permitir</strong>.
        </p>
        <button
          type="button"
          className="hx-primary"
          onClick={() => void enable()}
          disabled={busy}
        >
          {busy ? (
            <LoaderCircle className="hs-spin" size={18} />
          ) : (
            <Mic size={18} />
          )}
          {busy
            ? "Preparando micrófono…"
            : error
              ? "Volver a intentar"
              : "Permitir micrófono"}
        </button>
        {busy && (
          <small role="status">
            Esperando acceso al micrófono. La primera pregunta empezará en
            cuanto esté listo.
          </small>
        )}
        {error && <small role="alert">{error}</small>}
        <button type="button" className="hx-quiet" onClick={onWritten}>
          Responder por escrito
        </button>
      </div>
    </section>
  );
}
