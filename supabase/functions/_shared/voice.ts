// Text is selected from the stored interview. Audio is transient.
export async function interviewAudio(
  op: "speak" | "transcribe",
  key: string,
  question: string,
  audio?: string,
  mime?: string,
  voiceId = "JBFqnCBsd6RMkjVDRZzb",
) {
  const headers = new Headers({ "xi-api-key": key });
  let path: string;
  let body: FormData | string;
  if (op === "speak") {
    path = "/text-to-speech/" + encodeURIComponent(voiceId);
    headers.set("content-type", "application/json");
    body = JSON.stringify({
      text: question,
      model_id: "eleven_flash_v2_5",
      language_code: "es",
    });
  } else {
    const formats: Record<string, string> = {
      "audio/wav": "wav",
      "audio/webm": "webm",
      "audio/mp4": "mp4",
      "audio/ogg": "ogg",
    };
    if (
      !mime ||
      !Object.hasOwn(formats, mime) ||
      typeof audio !== "string" ||
      !audio.length ||
      audio.length > 1400000 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(audio)
    ) {
      return Response.json(
        {
          error:
            "La grabación es demasiado larga o tiene un formato incompatible.",
        },
        { status: 422 },
      );
    }
    let bytes: Uint8Array<ArrayBuffer>;
    try {
      bytes = Uint8Array.from(atob(audio), (c) => c.charCodeAt(0));
    } catch {
      return Response.json(
        { error: "No se pudo leer la grabación." },
        { status: 422 },
      );
    }
    const form = new FormData();
    form.set(
      "file",
      new Blob([bytes], { type: mime }),
      "respuesta." + formats[mime],
    );
    form.set("model_id", "scribe_v2");
    form.set("language_code", "spa");
    form.set("tag_audio_events", "false");
    body = form;
    path = "/speech-to-text";
  }
  const result = await fetch("https://api.elevenlabs.io/v1" + path, {
    method: "POST",
    headers,
    body,
    redirect: "error",
    signal: AbortSignal.timeout(35000),
  });
  if (!result.ok) {
    await result.body?.cancel();
    return Response.json(
      {
        error:
          "ElevenLabs no pudo procesar el audio. Puedes reintentar o escribir.",
      },
      { status: 503 },
    );
  }
  if (op === "speak")
    return new Response(result.body, {
      headers: { "content-type": "audio/mpeg", "cache-control": "no-store" },
    });
  const { text } = await result.json();
  return Response.json({
    text: typeof text === "string" ? text.trim().slice(0, 2500) : "",
  });
}
