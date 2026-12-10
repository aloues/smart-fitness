import { useEffect, useState, type FormEvent } from "react";
import { db, exportAll, goalFor, type Goal } from "../data/db";
import { localDate } from "../lib/dates";
import { parseNum } from "../lib/parseNum";
import { download } from "../lib/download";
import { ACTIVITY, estimateTdee } from "../domain/nutrition";

const FIELDS = [
  ["kcal", "Energía (kcal)"],
  ["protein_g", "Proteína (g)"],
  ["carbs_g", "Carbohidratos (g)"],
  ["fat_g", "Grasas (g)"],
  ["water_ml", "Agua (ml)"],
] as const;
type Key = (typeof FIELDS)[number][0];

export function Settings() {
  const today = localDate();
  const [vals, setVals] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    goalFor(today).then(
      (g) =>
        g &&
        setVals(
          Object.fromEntries(FIELDS.map(([k]) => [k, g[k]?.toString() ?? ""])),
        ),
    );
  }, [today]);

  const nums = Object.fromEntries(
    FIELDS.map(([k]) => [k, parseNum(vals[k] ?? "")]),
  ) as Record<Key, number | null>;
  const invalid = Object.values(nums).some((n) => Number.isNaN(n));

  async function save(e: FormEvent) {
    e.preventDefault();
    if (invalid) return;
    const goal: Goal = { validFrom: today, ...nums };
    await db.goals.put(goal); // desde hoy; los días anteriores conservan su meta
    setSaved(true);
  }

  const exportJson = async () =>
    download(
      `smart-fitness-${today}.json`,
      JSON.stringify(await exportAll(), null, 2),
      "application/json",
    );

  return (
    <>
      <header className="page-head">
        <h1>Ajustes</h1>
      </header>

      <form className="card" onSubmit={save}>
        <h2>Metas diarias</h2>
        <p className="muted small">
          Se aplican desde hoy. Los días anteriores conservan la meta que
          tenían. Deja en blanco lo que no quieras medir.
        </p>
        <div className="grid2">
          {FIELDS.map(([k, label]) => (
            <label key={k} className="field">
              {label}
              <input
                inputMode="decimal"
                value={vals[k] ?? ""}
                onChange={(e) => (
                  setVals({ ...vals, [k]: e.target.value }),
                  setSaved(false)
                )}
                aria-invalid={Number.isNaN(nums[k])}
              />
            </label>
          ))}
        </div>
        {invalid && (
          <p className="error">Revisa los números: deben ser 0 o mayores.</p>
        )}
        <div className="actions">
          <button className="btn primary" disabled={invalid}>
            Guardar metas
          </button>
        </div>
        {saved && (
          <p role="status" className="muted">
            Metas guardadas.
          </p>
        )}
      </form>

      <Estimate
        onUse={(kcal, protein) => (
          setVals({ ...vals, kcal: String(kcal), protein_g: String(protein) }),
          setSaved(false)
        )}
      />

      <section className="card">
        <h2>Tus datos</h2>
        <p className="muted small">
          Por ahora todo se guarda solo en este dispositivo. Descarga una copia
          para no perderla.
        </p>
        <button className="btn" onClick={exportJson}>
          Exportar (JSON)
        </button>
      </section>
    </>
  );
}

/** N-02: estimación inicial opcional. Solo propone números; el usuario decide si los usa. */
function Estimate({
  onUse,
}: {
  onUse: (kcal: number, protein: number) => void;
}) {
  const [f, setF] = useState({
    kg: "",
    cm: "",
    age: "",
    c: "5",
    activity: "1.375",
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) =>
    setF({ ...f, [k]: e.target.value });
  const [kg, cm, age] = [parseNum(f.kg), parseNum(f.cm), parseNum(f.age)];
  const r =
    kg && cm && age
      ? estimateTdee({
          kg,
          cm,
          age,
          c: f.c === "5" ? 5 : -161,
          activity: Number(f.activity),
        })
      : null;
  const filled = f.kg && f.cm && f.age;

  return (
    <details className="card">
      <summary>
        <h2>¿No sabes qué meta poner?</h2>
      </summary>
      <div className="details-body">
        <p className="muted small">
          Estimación con la fórmula de Mifflin–St Jeor. Es un punto de partida,
          no una medición: ajústala según cómo cambie tu peso en 2–3 semanas. No
          aplica a menores de 18, embarazo ni condiciones médicas.
        </p>
        <div className="grid2">
          <label className="field">
            Peso (kg)
            <input inputMode="decimal" value={f.kg} onChange={set("kg")} />
          </label>
          <label className="field">
            Estatura (cm)
            <input inputMode="decimal" value={f.cm} onChange={set("cm")} />
          </label>
          <label className="field">
            Edad (años)
            <input inputMode="numeric" value={f.age} onChange={set("age")} />
          </label>
          <label className="field">
            Variante de la fórmula
            <select value={f.c} onChange={set("c")}>
              <option value="5">Masculina (+5)</option>
              <option value="-161">Femenina (−161)</option>
            </select>
          </label>
        </div>
        <label className="field">
          Actividad
          <select value={f.activity} onChange={set("activity")}>
            {ACTIVITY.map((a) => (
              <option key={a.factor} value={a.factor}>
                {a.label}
              </option>
            ))}
          </select>
        </label>
        {filled && !r && (
          <p className="error">
            Revisa los datos: adulto de 18 a 100 años, 30–300 kg y 120–230 cm.
          </p>
        )}
        {r && (
          <>
            <p>
              Mantenimiento estimado:{" "}
              <strong className="num">
                {Math.round(r.tdee).toLocaleString("es-PE")} kcal
              </strong>{" "}
              · proteína sugerida{" "}
              <strong className="num">
                {Math.round(r.proteinRange[0])}–{Math.round(r.proteinRange[1])}{" "}
                g
              </strong>
            </p>
            <button
              type="button"
              className="btn"
              onClick={() =>
                onUse(Math.round(r.tdee), Math.round(r.proteinRange[0]))
              }
            >
              Usar en mis metas
            </button>
            <p className="muted small">
              Se copia al formulario de arriba; revisa y pulsa «Guardar metas».
            </p>
          </>
        )}
      </div>
    </details>
  );
}
