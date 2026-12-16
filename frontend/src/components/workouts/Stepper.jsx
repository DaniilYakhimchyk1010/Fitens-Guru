import { INT_INPUT_PROPS, digitsOnly } from "../../utils/intInput";

/** «72,5» → «72.5»: одна точка, не больше двух знаков после неё. */
function decimalOnly(value) {
  const match = /^(\d{0,4})(\.\d{0,2})?/.exec(String(value ?? "").replace(/,/g, ".").replace(/[^\d.]/g, ""));
  return match ? match[0] : "";
}

/** Число с кнопками «−» и «+». decimal — разрешить дробные значения (вес в килограммах). */
export default function Stepper({ label, value, step = 1, min, max, decimal = false, onChange }) {
  const n = Number(value) || 0;
  const move = (delta) => onChange(String(Math.min(max, Math.max(min, n + delta))));
  return (
    <div className="uw-stepper">
      <span className="uw-stepper__label">{label}</span>
      <div className="uw-stepper__control">
        <button type="button" className="ui-raw" aria-label={`${label}: меньше`} disabled={n <= min} onClick={() => move(-step)}>
          −
        </button>
        <input
          {...INT_INPUT_PROPS}
          {...(decimal ? { inputMode: "decimal", pattern: undefined } : null)}
          aria-label={label}
          value={value}
          placeholder={min === 0 ? "0" : undefined}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            const next = decimal ? decimalOnly(e.target.value) : digitsOnly(e.target.value);
            if (next === "" || next === ".") onChange("");
            else if (Number(next) > max) onChange(String(max));
            else onChange(decimal ? next : String(Number(next)));
          }}
          onBlur={() => {
            if (value !== "" && n < min) onChange(String(min));
            else if (value === "" && min > 0) onChange(String(min));
            else if (decimal && value !== "") onChange(String(n));
          }}
        />
        <button type="button" className="ui-raw" aria-label={`${label}: больше`} disabled={n >= max} onClick={() => move(step)}>
          +
        </button>
      </div>
    </div>
  );
}
