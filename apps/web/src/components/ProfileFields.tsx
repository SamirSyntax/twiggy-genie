import { ALLERGENS, CITIES, DIETS, words } from "@/lib/food";
import type { Profile } from "@/lib/types";

type Props = { value: Profile; onChange: (p: Profile) => void };

export function DietFields({ value, onChange }: Props) {
  return (
    <>
      <fieldset><legend>I eat</legend><div className="chips">
        {DIETS.map(([id, text]) => <button type="button" key={id} className="chip" aria-pressed={value.diet === id} onClick={() => onChange({ ...value, diet: id })}>{text}</button>)}
      </div></fieldset>
      <fieldset><legend>Allergies to avoid</legend><div className="chips">
        {ALLERGENS.map((a) => {
          const on = value.allergens.includes(a);
          return <button type="button" key={a} className="chip danger" aria-pressed={on} onClick={() => onChange({ ...value, allergens: on ? value.allergens.filter((x) => x !== a) : [...value.allergens, a] })}>{words(a)}</button>;
        })}
      </div></fieldset>
    </>
  );
}

export function CitySelect({ value, onChange }: { value: string; onChange: (city: string) => void }) {
  return (
    <select aria-label="City" value={value} onChange={(e) => onChange(e.target.value)}>
      {(CITIES.includes(value) ? CITIES : [value, ...CITIES]).map((c) => <option key={c}>{c}</option>)}
    </select>
  );
}
