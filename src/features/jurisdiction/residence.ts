import type { Language } from "../../app/language";
import { getUsState } from "../../../shared/us-states";
import type { UsGuideInput } from "../../../shared/us-guide";

export type UsState = UsGuideInput["state"];
export type Residence = {
  country: "KR" | "US";
  state: UsState | "";
  chosen: boolean;
};

export type GuideRegion = Pick<Residence, "country" | "state">;

const key = "banglog-plus-residence";

function validState(state: string) {
  return state === "unknown" || state === "other" || Boolean(getUsState(state));
}

export function guideLink(language: Language, region: GuideRegion): string {
  // Start at home, even when opened from an account callback or a private case.
  const url = new URL("/", window.location.origin);
  url.searchParams.set("lang", language);
  url.searchParams.set("country", region.country);
  if (region.country === "US" && validState(region.state))
    url.searchParams.set("state", region.state);
  return url.href;
}

export function syncGuideAddress(language: Language, region: GuideRegion) {
  const current = new URL(window.location.href);
  // Account / authentication returns and source anchors retain their own URL.
  if (
    current.pathname !== "/" ||
    current.hash ||
    [...current.searchParams.keys()].some(
      (key) => !["lang", "country", "state"].includes(key),
    )
  )
    return;
  const canonical = guideLink(language, region);
  if (current.href !== canonical)
    window.history.replaceState(window.history.state, "", canonical);
}

export function readResidence(language: Language): Residence {
  const params = new URLSearchParams(window.location.search);
  const country = params.get("country");
  if (country === "KR") return { country, state: "", chosen: true };
  if (country === "US") {
    const state = params.get("state") ?? "";
    return { country, state: validState(state) ? state : "", chosen: true };
  }
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null");
    if (
      saved &&
      ["US", "KR"].includes(saved.country) &&
      typeof saved.state === "string" &&
      (saved.state === "" || validState(saved.state))
    )
      return { country: saved.country, state: saved.state, chosen: true };
  } catch {
    // The guide also runs when browser storage is unavailable.
  }
  return language === "en"
    ? { country: "US", state: "CA", chosen: false }
    : { country: "KR", state: "", chosen: false };
}

export function saveResidence(residence: Residence) {
  try {
    localStorage.setItem(
      key,
      JSON.stringify({ country: residence.country, state: residence.state }),
    );
  } catch {
    // In-memory preferences remain usable.
  }
}
