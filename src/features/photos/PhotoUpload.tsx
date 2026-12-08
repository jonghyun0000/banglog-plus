import { useLanguage } from "../../app/language";
import { useEffect, useRef, useState } from "react";

import { resizePhoto } from "./resize-photo";

export function PhotoUpload({
  images,
  onChange,
  onBusy,
  pickPhotos,
}: {
  images: string[];
  onChange: (images: string[]) => void;
  onBusy: (busy: boolean) => void;
  pickPhotos?: (source: "camera" | "album", limit: number) => Promise<File[]>;
}) {
  const [errors, setErrors] = useState<{ name: string; reason: string }[]>([]);
  const [overLimit, setOverLimit] = useState(0);
  const { t, language } = useLanguage();
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  async function select(selection: File[] | (() => Promise<File[]>)) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    onBusy(true);
    setErrors([]);
    setOverLimit(0);
    const accepted = [...images];
    const rejected: typeof errors = [];
    let skipped = 0;
    try {
      const files =
        typeof selection === "function" ? await selection() : selection;
      // Decode one at a time to limit peak memory on phones. A failed file does
      // not use a slot or discard a previously prepared photo.
      for (const [index, file] of files.entries()) {
        if (!mounted.current) return;
        if (accepted.length === 3) {
          skipped = files.length - index;
          break;
        }
        try {
          accepted.push(await resizePhoto(file));
        } catch (error) {
          rejected.push({
            name: file.name,
            reason:
              error instanceof Error
                ? error.message
                : "사진을 읽지 못했어요. 다른 사진을 선택해 주세요.",
          });
        }
      }
      if (mounted.current) {
        if (accepted.length !== images.length) onChange(accepted);
        setErrors(rejected);
        setOverLimit(skipped);
      }
    } catch {
      if (mounted.current)
        setErrors([
          {
            name: "",
            reason:
              "사진을 가져오지 못했어요. 권한을 확인하거나 사진 없이 계속해 주세요.",
          },
        ]);
    } finally {
      inFlight.current = false;
      if (mounted.current) {
        setBusy(false);
        onBusy(false);
      }
    }
  }
  return (
    <section className="photo-upload result-card" aria-labelledby="photo-title">
      <h2 id="photo-title">
        {t("문제 부위 사진")}
        <small>{t("선택 · 최대 3장")}</small>
      </h2>
      <p className="small">
        {t(
          "전체 모습과 가까이 찍은 사진을 넣어 주세요. 위험한 곳에 접근하거나 기기를 분해해 촬영하지 마세요.",
        )}
      </p>
      <p id="photo-limits" className="small">
        {t("JPG·PNG·WebP, 한 장당 15MB 이하")}
      </p>
      {pickPhotos ? (
        <div className="native-photo-actions">
          <button
            type="button"
            disabled={busy || images.length >= 3}
            onClick={() =>
              void select(() => pickPhotos("album", 3 - images.length))
            }
          >
            앨범에서 선택
          </button>
          <button
            type="button"
            disabled={busy || images.length >= 3}
            onClick={() => void select(() => pickPhotos("camera", 1))}
          >
            카메라로 촬영
          </button>
        </div>
      ) : (
        <>
          <label className="photo-file-label">
            {t("앨범에서 선택")}
            <input
              aria-label={t("문제 사진 선택")}
              aria-describedby="photo-limits"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              disabled={busy || images.length >= 3}
              onChange={(e) => {
                void select(Array.from(e.target.files ?? []));
                e.target.value = "";
              }}
            />
          </label>
          <label className="photo-file-label">
            {t("카메라로 촬영")}
            <input
              aria-label={t("문제 사진 촬영")}
              aria-describedby="photo-limits"
              type="file"
              accept="image/*"
              capture="environment"
              disabled={busy || images.length >= 3}
              onChange={(e) => {
                void select(Array.from(e.target.files ?? []));
                e.target.value = "";
              }}
            />
          </label>
        </>
      )}
      {busy && <p role="status">{t("사진 크기를 줄이고 있어요…")}</p>}
      {(errors.length > 0 || overLimit > 0) && (
        <div role="alert" className="error">
          {errors.map(({ name, reason }, index) => (
            <p key={index}>
              {name && (
                <>
                  <strong>{name}</strong> ·{" "}
                </>
              )}
              {t(reason)}
            </p>
          ))}
          {overLimit > 0 && (
            <p>
              {language === "en"
                ? `Limit of 3 photos reached. Skipped ${overLimit} more.`
                : `최대 3장이 첨부되어 나머지 ${overLimit}장은 건너뛰었어요.`}
            </p>
          )}
        </div>
      )}
      {images.length > 0 && !busy && (
        <p role="status">
          {language === "en"
            ? `${images.length} photo(s) attached`
            : `사진 ${images.length}장 첨부 완료`}
        </p>
      )}
      <div className="photo-previews">
        {images.map((src, index) => (
          <div key={index}>
            <img
              src={src}
              alt={
                language === "en"
                  ? `Attached photo ${index + 1}`
                  : `첨부한 문제 사진 ${index + 1}`
              }
            />
            <button
              type="button"
              className="text-button"
              disabled={busy}
              onClick={() => onChange(images.filter((_, n) => n !== index))}
            >
              {language === "en"
                ? `Remove photo ${index + 1}`
                : `사진 ${index + 1} 삭제`}
            </button>
          </div>
        ))}
      </div>
      <p className="small">
        {t(
          "사진을 선택하기 전에 얼굴·이름·주소·연락처·제품번호·QR을 가리거나 잘라내세요. 기기 라벨은 제조연월만 보이게 찍어 주세요.",
        )}
      </p>
    </section>
  );
}
