import { z } from "zod";
import {
  describePhoto,
  isPhotoHazardSign,
  photoInputSchema,
  photoLocationSchema,
  photoSignSchema,
} from "./photo.js";
import { usGuideInputSchema, type UsGuideInput } from "./us-guide.js";

export const usPhotoInputSchema = usGuideInputSchema
  .pick({
    country: true,
    issue: true,
    danger: true,
  })
  .extend({
    consent: z.literal(true),
    images: z.array(photoInputSchema).length(1),
  })
  .strict();
export type UsPhotoInput = z.infer<typeof usPhotoInputSchema>;

const observationSchema = z
  .object({
    status: z.enum(["observed", "unclear", "unrelated"]),
    signs: z.array(photoSignSchema).max(6),
    locations: z.array(photoLocationSchema).max(3),
  })
  .strict();
export type UsPhotoObservation = z.infer<typeof observationSchema>;
type Sign = UsPhotoObservation["signs"][number];
export function usPhotoStatus(observation: UsPhotoObservation) {
  if (observation.signs.some(isPhotoHazardSign)) return "safety";
  return observation.status === "observed" ? "observed" : "unclear";
}

export const usPhotoResultSchema = z
  .discriminatedUnion("status", [
    z.object({ status: z.enum(["unavailable", "skipped"]) }).strict(),
    z
      .object({
        status: z.enum(["observed", "safety", "unclear"]),
        observations: z.array(observationSchema).length(1),
      })
      .strict(),
  ])
  .refine((result) => {
    if (!("observations" in result)) return true;
    const observation = result.observations[0];
    if (!observation || usPhotoStatus(observation) !== result.status)
      return false;
    if (observation.status === "observed")
      return (
        observation.signs.length > 0 ||
        observation.locations.some((place) => place !== "unknown")
      );
    return (
      !observation.locations.length &&
      observation.signs.every(isPhotoHazardSign)
    );
  });
export type UsPhotoResult = z.infer<typeof usPhotoResultSchema>;

const englishSigns: Record<Sign, string> = {
  discoloration: "discoloration or staining",
  dark_spots: "dark spots",
  standing_water: "standing water",
  visible_debris: "visible debris",
  tear: "torn or lifting material",
  dent_crack: "a dent or crack",
  water_trace: "a water mark or damp-looking patch",
  appliance_damage: "damage to the outside of an appliance",
  fire_smoke: "possible flames or smoke",
  exposed_wiring: "possibly exposed or damaged wiring",
};
const englishPlaces: Record<UsPhotoObservation["locations"][number], string> = {
  window_edge: "at the edge of a window",
  window_seal: "around a window seal",
  wall_corner: "in a wall corner",
  wall_surface: "on a wall",
  ceiling: "on the ceiling",
  floor_edge: "at the edge of the floor",
  floor_surface: "on the floor",
  around_drain: "around a drain",
  basin: "inside a sink or basin",
  visible_pipe: "near a visible pipe",
  cabinet: "around a cabinet",
  appliance: "on the outside of an appliance",
  display: "on the equipment display",
  label: "on an equipment label",
  unknown: "",
};
const englishList = new Intl.ListFormat("en", { type: "conjunction" });

export function describeUsPhoto(
  observation: UsPhotoObservation,
  language: UsGuideInput["language"],
) {
  const ko = language === "ko";
  const { status, signs, locations } = observation;
  if (status !== "observed" && !signs.some(isPhotoHazardSign)) {
    if (status === "unrelated")
      return ko
        ? "사진에서 선택한 문제와 관련된 부위를 찾기 어려워요."
        : "The affected area could not be identified in this photo.";
    return ko
      ? "이 사진에서는 문제 부위의 상태를 구분하기 어려워요."
      : "The affected area is too unclear to describe.";
  }
  if (ko) return describePhoto(signs, locations, []);
  const places = englishList.format(
    locations.map((key) => englishPlaces[key]).filter(Boolean),
  );
  if (!signs.length)
    return `The affected area is visible${places ? ` ${places}` : ""}, but no distinct sign of damage can be identified in the photo.`;
  return `The photo shows ${englishList.format(signs.map((key) => englishSigns[key]))}${places ? ` ${places}` : ""}.`;
}
