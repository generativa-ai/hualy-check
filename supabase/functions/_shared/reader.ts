export async function fetchReader(input: string, screenshot: boolean) {
  const url = new URL(input);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.port
  )
    return { status: 400 };
  const response = await fetch("https://r.jina.ai/" + url.href, {
    redirect: "error",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(22000),
    headers: {
      accept: "application/json",
      "X-Timeout": "14",
      ...(screenshot
        ? { "X-Return-Format": "screenshot" }
        : { "X-Wait-For-Selector": "body a[href], body main, body h1" }),
    },
  });
  if (!response.ok) {
    await response.body?.cancel();
    return { status: response.status };
  }
  const bytes = await limitedBytes(response, 1200000);
  if (!bytes) return { status: 413 };
  const data = JSON.parse(new TextDecoder().decode(bytes)).data;
  if (data?.httpStatus !== 200 || data.url !== url.href)
    return { status: data?.httpStatus || 502 };
  return {
    status: 200,
    finalUrl: data.finalUrl || data.url,
    content:
      typeof data.content === "string"
        ? data.content.slice(0, 65000)
        : undefined,
    screenshotUrl: data.screenshotUrl,
  };
}

export async function limitedBytes(response: Response, limit: number) {
  const reader = response.body?.getReader();
  if (!reader) return;
  const bytes = new Uint8Array(limit);
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) return bytes.subarray(0, size);
    if (size + value.length > limit) {
      await reader.cancel();
      return;
    }
    bytes.set(value, size);
    size += value.length;
  }
}

export function trustedScreenshot(url: string) {
  const image = new URL(url);
  if (image.origin !== "https://storage.googleapis.com" || image.username || image.password ||
    !/^\/reader-6b7dc\.appspot\.com\/(?:instant-)?screenshots\//.test(image.pathname)) return;
  return image.href;
}
