import { useLanguage } from "../../app/language";
import type { Residence } from "./residence";
import "./jurisdiction.css";

export function CountryPicker({
  country,
  onChange,
}: {
  country: Residence["country"];
  onChange: (country: Residence["country"]) => void;
}) {
  const { language } = useLanguage();
  const english = language === "en";
  return (
    <fieldset className="country-picker">
      <legend>{english ? "Country of residence" : "거주 국가"}</legend>
      <div>
        <button
          type="button"
          aria-pressed={country === "KR"}
          onClick={() => onChange("KR")}
        >
          {english ? "South Korea" : "한국"}
        </button>
        <button
          type="button"
          aria-pressed={country === "US"}
          onClick={() => onChange("US")}
        >
          {english ? "United States" : "미국"}
        </button>
      </div>
    </fieldset>
  );
}
