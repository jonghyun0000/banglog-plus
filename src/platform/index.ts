export interface PlatformAdapter {
  name: "browser" | "toss";
  copy(text: string): Promise<void>;
  canOpenSource?(url: string): boolean;
  openSource(url: string): void | Promise<void>;
  saveFile?(file: Blob, name: string): Promise<void>;
  back(): void;
}
export const browserPlatform: PlatformAdapter = {
  name: "browser",
  async copy(text) {
    if (!navigator.clipboard?.writeText) throw new Error("COPY_UNAVAILABLE");
    await navigator.clipboard.writeText(text);
  },
  openSource(url) {
    const u = new URL(url);
    if (u.protocol !== "https:") throw new Error("UNSAFE_URL");
    window.open(u.href, "_blank", "noopener,noreferrer");
  },
  back() {
    window.history.back();
  },
};
// Supply the native bridge from the Toss entry so the web bundle stays independent.
export function createTossPlatform(
  verifiedBridge: Omit<PlatformAdapter, "name">,
): PlatformAdapter {
  return { name: "toss", ...verifiedBridge };
}
export const platform = browserPlatform;
