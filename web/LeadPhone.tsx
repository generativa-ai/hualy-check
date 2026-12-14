import { useState } from "react";
import { getTimezone } from "countries-and-timezones";
import {
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
  type CountryCode,
} from "libphonenumber-js";

const regions = new Intl.DisplayNames(["es"], { type: "region" });
const countries = getCountries().map((code) => ({
  code,
  label: regions.of(code) || code,
  prefix: getCountryCallingCode(code),
})).sort((a, b) => a.label.localeCompare(b.label, "es"));

function initialCountry(country?: string) {
  const knownRegion = countries.find((item) => item.code === country);
  if (knownRegion) return knownRegion.code;
  const locale = new Intl.Locale(navigator.language || "es-SV").region;
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const localCountries = getTimezone(timeZone)?.countries ?? [];
  const zoneCountry = localCountries.length === 1 ? localCountries[0] :
    localCountries.find((code) => code === locale);
  return countries.find((item) => item.code === zoneCountry)?.code ??
    countries.find((item) => item.code === locale)?.code ?? "SV";
}

export function leadPhone(form: FormData) {
  const value = String(form.get("phone") || "").trim();
  if (!value) return "";
  const country = String(form.get("phoneCountry")) as CountryCode;
  const phone = parsePhoneNumberFromString(value, { defaultCountry: country, extract: false });
  return phone?.isPossible() ? phone.number : null;
}

export function LeadPhone({ country, required }: { country?: string; required: boolean }) {
  const [selected, setSelected] = useState<CountryCode>(() => initialCountry(country));
  return (
    <fieldset className="hs-phone">
      <legend>Teléfono {!required && <small>(opcional)</small>}</legend>
      <div className="hs-phone-row">
        <select name="phoneCountry" autoComplete="tel-country-code"
          value={selected} onChange={(e) => {
            setSelected(e.currentTarget.value as CountryCode);
            const number = e.currentTarget.form?.elements.namedItem("phone");
            if (number instanceof HTMLInputElement) number.setCustomValidity("");
          }}
          aria-label="País y prefijo telefónico">
          {countries.map(({ code, label, prefix }) => (
            <option key={code} value={code}>+{prefix} · {label}</option>
          ))}
        </select>
        <input name="phone" type="tel" inputMode="tel" autoComplete="tel-national"
          aria-label="Número de teléfono" maxLength={32} required={required}
          placeholder="Número de teléfono"
          onInput={(e) => e.currentTarget.setCustomValidity("")} />
      </div>
    </fieldset>
  );
}
