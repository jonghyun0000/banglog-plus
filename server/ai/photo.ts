import type OpenAI from "openai";
import {
  requestRepairPhoto,
  validatePhotoDimensions,
} from "./photo-request.js";
import {
  describePhoto,
  missingPhotoViews,
  isPhotoHazardSign,
  photoDeviceSchema,
  photoReadingSchema,
  supportsPhotoDeviceDetails,
  type PhotoObservation,
  type PhotoResult,
  type PhotoView,
} from "../../shared/photo.js";
import type { Config } from "../config.js";
import { intakeIssueName, type Intake } from "../../shared/schema.js";

export const photoTokenBudget = 16000;
const outputTokens = 2200;

export type PhotoReader = (
  images: string[],
  input: Intake,
  signal: AbortSignal,
  covered?: PhotoView[],
) => Promise<PhotoResult & { inputTokens?: number; outputTokens?: number }>;

export function photoReader(config: Config, client?: OpenAI): PhotoReader {
  return async (images, input, signal, covered = []) => {
    for (const image of images) validatePhotoDimensions(image);
    const response = await requestRepairPhoto(
      config,
      {
        images,
        issue: intakeIssueName(input),
        signal,
        schema: photoReadingSchema,
        name: "repair_photo_observations",
        maxOutputTokens: outputTokens,
        instructions: [
          "Return one reading for each image in its original order.",
          "Only for a boiler or appliance clearly related to the issue: set displayIsError=true and return detectedErrorCode only for an explicitly recognizable fault indicator on the equipment display. An isolated number could be temperature, timer or a setting: if unsure return null. Do not interpret the code.",
          "Set labelIsManufactureDate=true and return detectedManufactureYear only when the year is clearly identified as manufacture date on the equipment label. Installation, certification, model, purchase and expiration dates do not qualify. Do not read other parts of the label. Set both fields null whenever evidence is ambiguous or illegible.",
          "Select the views actually shown: overview includes location and surroundings, closeup focuses on the affected material, display shows the equipment display, label shows the manufacture-date portion, drain shows the drain and surrounding surface. Do not assume a view is included.",
        ].join(" "),
      },
      client,
    );
    const { readings } = response.reading;
    if (readings.length !== images.length) throw Error("PHOTO_INCOMPLETE");
    const usable = new Set(covered);
    const canReadDevice = supportsPhotoDeviceDetails(input);
    const observations = readings.map((reading): PhotoObservation => {
      const signs = [...new Set(reading.signs)];
      const danger = signs.filter(isPhotoHazardSign);
      if (!reading.relevant || !reading.clear)
        return {
          status: reading.relevant ? "unclear" : "unrelated",
          signs: reading.relevant ? danger : [],
          visualSummary: reading.relevant
            ? "사진이 흐리거나 문제 부위가 가려져 있어 자세히 확인하기 어려워요."
            : "선택한 문제와 관련된 부위를 확인하기 어려워요.",
          detectedErrorCode: null,
          detectedManufactureYear: null,
        };
      const code = reading.detectedErrorCode?.trim().toUpperCase() ?? null;
      const year = reading.detectedManufactureYear;
      const detectedErrorCode =
        canReadDevice &&
        reading.displayIsError &&
        reading.views.includes("display") &&
        photoDeviceSchema.shape.detectedErrorCode.safeParse(code).success
          ? code
          : null;
      const detectedManufactureYear =
        canReadDevice &&
        reading.labelIsManufactureDate &&
        reading.views.includes("label") &&
        year !== null &&
        year <= new Date().getUTCFullYear() &&
        photoDeviceSchema.shape.detectedManufactureYear.safeParse(year).success
          ? year
          : null;
      for (const view of reading.views) {
        // A blurry number or unrelated date is not a usable code/label.
        if (view === "display" && !detectedErrorCode) continue;
        if (view === "label" && !detectedManufactureYear) continue;
        usable.add(view);
      }
      return {
        status: "observed",
        signs,
        visualSummary: describePhoto(signs, reading.locations, reading.views),
        detectedErrorCode,
        detectedManufactureYear,
      };
    });
    const signs = [
      ...new Set(observations.flatMap((reading) => reading.signs)),
    ];
    // Keep any safety signs if more than six distinct signs were seen.
    const danger = signs.filter(isPhotoHazardSign);
    return {
      status:
        observations.some((reading) => reading.status === "observed") ||
        danger.length
          ? "analyzed"
          : "unclear",
      source: "openai",
      signs: [...new Set([...danger, ...signs])].slice(0, 6),
      count: images.length,
      observations,
      coveredViews: [...usable],
      missingPhotoGuide: danger.length
        ? []
        : missingPhotoViews(input, [...usable]),
      inputTokens: response.usage?.input_tokens ?? 0,
      outputTokens: response.usage?.output_tokens ?? 0,
    };
  };
}
