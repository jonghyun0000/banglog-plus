import {
  usPhotoResultSchema,
  type UsPhotoInput,
  type UsPhotoResult,
} from "../../../shared/us-photo";

export async function readUsPhoto(
  input: UsPhotoInput,
  signal: AbortSignal,
): Promise<UsPhotoResult> {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (signal.aborted) return { status: "skipped" };
  signal.addEventListener("abort", cancel, { once: true });
  const timer = window.setTimeout(cancel, 20_000);
  try {
    const response = await fetch(
      (import.meta.env.VITE_API_BASE_URL ?? "") + "/api/us/repair-photo",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "omit",
        cache: "no-store",
        body: JSON.stringify(input),
        signal: controller.signal,
      },
    );
    if (response.ok) return usPhotoResultSchema.parse(await response.json());
  } catch {
    // Source lookup can still run after a photo timeout or an invalid response.
  } finally {
    window.clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
  }
  return { status: "unavailable" };
}
