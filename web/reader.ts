import {
  fetchReader,
  trustedScreenshot,
} from "../supabase/functions/_shared/reader";
import type { View } from "../supabase/functions/_shared/types";

export async function readInBrowser(
  view: View,
  screenshot: boolean,
): Promise<string | undefined> {
  const source = view.sources[0];
  if (!source?.reading) return;
  try {
    const page = new URL(source.url);
    const original = new URL(view.url);
    if (page.search || original.search) return;
    const input = original.protocol === "https:" && original.hostname === page.hostname
      ? original.href
      : page.href;
    const result = await fetchReader(input, screenshot);
    if (!result.finalUrl || result.status !== 200) return;
    const final = new URL(result.finalUrl);
    if (
      final.origin !== page.origin ||
      final.search ||
      final.username ||
      final.password
    )
      return;
    return screenshot
      ? trustedScreenshot(result.screenshotUrl)
      : result.content;
  } catch {
    return;
  }
}
