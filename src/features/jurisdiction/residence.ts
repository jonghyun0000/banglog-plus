import type { Language } from "../../app/language";
import { getUsState } from "../../../shared/us-states";
import type { UsGuideInput } from "../../../shared/us-guide";

export type UsState = UsGuideInput["state"];
export type Residence = {
  country: "KR" | "US";
  state: UsState | "";
  chosen: boolean;
};

const key = "banglog-plus-residence";

export function readResidence(language: Language): Residence {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null");
    if (
      saved &&
      ["US", "KR"].includes(saved.country) &&
      typeof saved.state === "string" &&
      (["", "unknown", "other"].includes(saved.state) ||
        getUsState(saved.state))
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
