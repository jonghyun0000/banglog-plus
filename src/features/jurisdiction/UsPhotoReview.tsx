import { useEffect, useRef, useState } from "react";
import { useLanguage } from "../../app/language";
import { resizePhoto } from "../photos/resize-photo";
import "./us-photo.css";

type Props = {
  image?: string;
  consent: boolean;
  onImage: (image?: string) => void;
  onConsent: (consent: boolean) => void;
};

export function UsPhotoReview({ image, consent, onImage, onConsent }: Props) {
  const { language, t } = useLanguage();
  const en = language === "en";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const selection = useRef(0);
  const fileField = useRef<HTMLInputElement>(null);
  useEffect(
    () => () => {
      selection.current++;
    },
    [],
  );

  async function prepare(file: File) {
    const id = ++selection.current;
    onImage(undefined);
    setBusy(true);
    setError("");
    try {
      const resized = await resizePhoto(file);
      if (id === selection.current) onImage(resized);
    } catch (cause) {
      if (id === selection.current)
        setError(
          cause instanceof Error
            ? cause.message
            : "사진을 읽지 못했어요. 다른 사진을 선택해 주세요.",
        );
    } finally {
      if (id === selection.current) setBusy(false);
    }
  }

  return (
    <section className="us-photo-review" aria-labelledby="us-photo-title">
      <h2 id="us-photo-title">
        {en ? "Problem photo (optional)" : "문제 부위 사진 (선택)"}
      </h2>
      <p className="small" id="us-photo-limits">
        {en
          ? "Choose one JPG, PNG or WebP up to 15 MB. Crop out faces, addresses and identifying labels first."
          : "JPG·PNG·WebP 한 장을 선택하세요(15MB 이하). 얼굴, 주소, 개인을 식별할 수 있는 라벨은 먼저 가려 주세요."}
      </p>
      {image && (
        <img
          className="us-photo-preview"
          src={image}
          alt={en ? "Selected repair photo" : "선택한 문제 부위 사진"}
        />
      )}
      <div className="us-photo-controls">
        <label className="photo-file-label">
          {image
            ? en
              ? "Replace photo"
              : "사진 교체"
            : en
              ? "Choose photo"
              : "사진 선택"}
          <input
            ref={fileField}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-describedby="us-photo-limits"
            disabled={busy}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void prepare(file);
            }}
          />
        </label>
        {image && (
          <button
            type="button"
            className="text-button"
            onClick={() => {
              onImage(undefined);
              fileField.current?.focus();
            }}
          >
            {en ? "Remove photo" : "사진 삭제"}
          </button>
        )}
      </div>
      {busy && (
        <p role="status" className="small">
          {en
            ? "Preparing your photo on this device…"
            : "이 기기에서 사진을 준비하고 있어요…"}
        </p>
      )}
      {error && (
        <p role="alert" className="error">
          {t(error)}
        </p>
      )}
      {image && (
        <label className="us-option us-photo-consent">
          <input
            type="checkbox"
            checked={consent}
            onChange={(event) => onConsent(event.target.checked)}
          />
          <span>
            <strong>
              {en
                ? "Send this photo for AI observation"
                : "이 사진을 AI 관찰용으로 보내기"}
            </strong>
            <small>
              {en
                ? "When I get my guide, Banglog may send the resized photo and issue type to OpenAI to describe visible details. Banglog removes the original file metadata and does not store the photo. Leave unchecked to continue without sending it."
                : "가이드를 요청할 때 크기를 줄인 사진과 문제 유형을 OpenAI에 보내 눈에 보이는 특징을 살펴봐요. 방로그는 원본 파일의 메타데이터를 제거하고 사진을 저장하지 않아요. 체크하지 않으면 사진을 보내지 않고 계속해요."}
            </small>
          </span>
        </label>
      )}
    </section>
  );
}
