import { useEffect, useRef, useState } from "react";
import { LoaderCircle, Mic } from "lucide-react";
import { ConversationAudio, prepareMicrophone } from "./conversation";

type Props = {
  label: string;
  className: string;
  disabled?: boolean;
  onReady: (session: ConversationAudio) => void;
};

export default function MicrophoneButton({
  label,
  className,
  disabled,
  onReady,
}: Props) {
  const pending = useRef<{
    abort: AbortController;
    audio: ConversationAudio;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(
    () => () => {
      pending.current?.abort.abort();
      pending.current?.audio.close();
    },
    [],
  );
  async function enable() {
    if (pending.current) return;
    setBusy(true);
    setError("");
    const abort = new AbortController();
    let audio: ConversationAudio | undefined;
    try {
      audio = new ConversationAudio();
      pending.current = { abort, audio };
      await prepareMicrophone(audio, abort.signal);
      abort.signal.throwIfAborted();
      pending.current = null;
      onReady(audio);
      setBusy(false);
    } catch (reason) {
      if (abort.signal.aborted) return;
      audio?.close();
      pending.current = null;
      setBusy(false);
      const name = reason instanceof Error ? reason.name : "";
      setError(
        name === "NotAllowedError"
          ? "Permite el micrófono en tu navegador para iniciar la entrevista por voz."
          : name === "NotFoundError"
            ? "Conecta un micrófono y vuelve a intentarlo."
            : "No pudimos conectar el micrófono. Vuelve a intentarlo o responde por escrito.",
      );
    }
  }
  return (
    <>
      <button
        type="button"
        className={className}
        onClick={() => void enable()}
        disabled={disabled || busy}
      >
        {busy ? (
          <LoaderCircle className="hs-spin" size={18} />
        ) : (
          <Mic size={18} />
        )}
        {busy ? "Conectando micrófono…" : error ? "Volver a intentar" : label}
      </button>
      {error && (
        <div className="hv-mic-error" role="alert">
          {error}
        </div>
      )}
    </>
  );
}
