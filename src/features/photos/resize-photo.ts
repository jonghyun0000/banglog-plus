export async function resizePhoto(file: File): Promise<string> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    throw Error(
      "JPG·PNG·WebP 파일을 선택해 주세요. HEIC는 JPG로 변환해 주세요.",
    );
  if (file.size > 15 * 1024 * 1024)
    throw Error("사진 한 장의 용량은 15MB 이하여야 해요.");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      throw Error("사진을 읽지 못했어요. 다른 사진을 선택해 주세요.");
    }
    if (image.width * image.height > 60000000)
      throw Error("사진 크기가 너무 커요. 작은 사진으로 다시 선택해 주세요.");
    const scale = Math.min(1, 1024 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx)
      throw Error("사진을 준비하지 못했어요. 사진 없이 계속할 수 있어요.");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    // Re-encode to remove EXIF/location metadata and bound upload size.
    for (const quality of [0.8, 0.6, 0.4]) {
      const data = canvas.toDataURL("image/jpeg", quality);
      if (data.length <= 400000) return data;
    }
    throw Error(
      "사진 용량을 줄이지 못했어요. 더 작은 사진으로 다시 선택해 주세요.",
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
