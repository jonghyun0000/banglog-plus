import {
  Clipboard,
  Device,
  Environment,
  File as TossFile,
  graniteEvent,
  Screen,
} from "@apps-in-toss/web-framework";
import { browserPlatform, createTossPlatform } from "../platform";
import { tossSourceUrl } from "./source-url";

function insideToss() {
  try {
    return ["sandbox", "toss"].includes(Environment.environment);
  } catch {
    return false;
  }
}

export const nativeHost = insideToss();
export const browserNavigation =
  !nativeHost || (import.meta.env.DEV && "__ait" in window);

export function openEmergencyDialer() {
  if (nativeHost) return Device.openURL("tel:119");
  window.location.href = "tel:119";
}

export function interceptTossLinks(event: MouseEvent) {
  const link =
    event.target instanceof Element ? event.target.closest("a[href]") : null;
  if (!(link instanceof HTMLAnchorElement) || event.defaultPrevented) return;
  const url = new URL(link.href);
  if (
    url.origin === location.origin &&
    url.pathname === location.pathname &&
    url.search === location.search &&
    url.hash
  )
    return;
  if (
    url.protocol === "blob:" &&
    url.origin === location.origin &&
    link.hasAttribute("download")
  )
    return;

  event.preventDefault();
  event.stopPropagation();
  const open =
    url.href === "tel:119"
      ? () => openEmergencyDialer()
      : tossSourceUrl(url.href)
        ? () => guestPlatform.openSource(url.href)
        : null;
  if (!open) {
    window.alert("토스 안에서는 이 링크를 열 수 없어요.");
    return;
  }
  void Promise.resolve()
    .then(open)
    .catch(() =>
      window.alert("링크를 열지 못했어요. 잠시 후 다시 시도해 주세요."),
    );
}

async function saveEvidenceFile(file: Blob, fileName: string) {
  if (!TossFile.saveBase64.isSupported()) {
    throw new Error("이 버전의 토스에서는 첨부파일을 내보낼 수 없어요.");
  }
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(new Error("파일을 읽지 못했어요."));
        return;
      }
      resolve(reader.result.slice(reader.result.indexOf(",") + 1));
    };
    reader.onerror = () => reject(reader.error);
    reader.onabort = () => reject(new Error("파일 읽기를 중단했어요."));
    reader.readAsDataURL(file);
  });
  const extensions: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/webp": "webp",
    "image/png": "png",
    "video/mp4": "mp4",
    "video/quicktime": "mov",
    "video/webm": "webm",
    "application/pdf": "pdf",
  };
  const safeName = fileName.replace(/[/\\:]/g, "-").trim() || "첨부파일";
  const nameWithExtension = /\.[a-z0-9]{1,8}$/i.test(safeName)
    ? safeName
    : `${safeName}.${extensions[file.type] ?? "bin"}`;
  await TossFile.saveBase64({
    data,
    fileName: nameWithExtension,
    mimeType: file.type,
  });
}

export const guestPlatform = createTossPlatform({
  canOpenSource: (url) => Boolean(tossSourceUrl(url)),
  ...(nativeHost ? { saveFile: saveEvidenceFile } : {}),
  copy: (text) =>
    nativeHost ? Clipboard.setText(text) : browserPlatform.copy(text),
  async openSource(value) {
    const url = tossSourceUrl(value);
    if (!url) throw new Error("UNSUPPORTED_SOURCE");
    if (nativeHost) await Device.openURL(url);
    else browserPlatform.openSource(url);
  },
  back: () => window.history.back(),
});

export function onNativeBack(back: () => void) {
  if (!nativeHost) return () => {};
  return graniteEvent.addEventListener("backEvent", { onEvent: back });
}

export async function closeMiniApp() {
  if (nativeHost) await Screen.close();
  else browserPlatform.back();
}

/** Ask only after the user taps the picker. Strip metadata through the shared resize path. */
export async function pickProblemPhotos(
  source: "camera" | "album",
  limit: number,
) {
  const settings = { base64: true, maxWidth: 1024 };
  const selected =
    source === "camera"
      ? [await Device.openCamera(settings)]
      : await Device.getPhotos({ ...settings, maxCount: limit });
  return selected.slice(0, limit).map(({ dataUri }, index) => {
    const payload = dataUri.replace(
      /^data:image\/(jpeg|png|webp);base64,/i,
      "",
    );
    if (payload.length > 20 * 1024 * 1024) throw new Error("PHOTO_TOO_LARGE");
    const bytes = Uint8Array.from(atob(payload), (ch) => ch.charCodeAt(0));
    let mime: string;
    if (bytes[0] === 0xff && bytes[1] === 0xd8) mime = "image/jpeg";
    else if (bytes[0] === 0x89 && bytes[1] === 0x50) mime = "image/png";
    else if (String.fromCharCode(...bytes.subarray(8, 12)) === "WEBP")
      mime = "image/webp";
    else throw new Error("UNSUPPORTED_PHOTO");
    return new globalThis.File([bytes], `사진 ${index + 1}`, { type: mime });
  });
}
