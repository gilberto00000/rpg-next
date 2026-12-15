import { useState } from "react";
import { Dices } from "lucide-react";
import { rollDice, DICE_TYPES } from "@/lib/rulesEngine";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/common/Primitives";

export function DicePad({ onRoll, disabled }) {
  const [sides, setSides] = useState(20);
  const [count, setCount] = useState(1);
  const [modifier, setModifier] = useState(0);
  const [mode, setMode] = useState("normal");
  const [visibility, setVisibility] = useState("public");
  const [label, setLabel] = useState("");
  const [result, setResult] = useState(null);

  const roll = async () => {
    const rollResult = rollDice(`${count}d${sides}`, {
      advantage: mode === "advantage",
      disadvantage: mode === "disadvantage",
    });
    if (!rollResult) return;
    const total = rollResult.total + Number(modifier || 0);
    const outcome = {
      formula: `${count}d${sides}${Number(modifier) ? (Number(modifier) > 0 ? `+${modifier}` : modifier) : ""}`,
      rolls: rollResult.rolls,
      modifier: Number(modifier || 0),
      total,
      difficulty: 0,
      outcome: "",
    };
    const official = await onRoll?.({...outcome,mode}, { label, visibility });
    if(official)setResult(official);
  };

  return (
    <div className="space-y-4">
      <div>
        <p className="eyebrow mb-2">dado</p>
        <div className="grid grid-cols-4 gap-1.5">
          {DICE_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setSides(type)}
              className={`rounded-lg border py-2 font-mono text-xs transition-colors ${
                sides === type ? "border-primary bg-primary/15 text-primary" : "border-border text-muted-foreground hover:border-primary/40"
              }`}
            >
              d{type}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Quantidade">
          <input
            type="number"
            min={1}
            max={20}
            className="arcane-field"
            value={count}
            onChange={(event) => setCount(Math.max(1, Math.min(20, Number(event.target.value))))}
          />
        </Field>
        <Field label="Modificador">
          <input
            type="number"
            className="arcane-field"
            value={modifier}
            onChange={(event) => setModifier(event.target.value)}
          />
        </Field>
      </div>

      <div>
        <p className="eyebrow mb-2">modo</p>
        <div className="flex gap-1.5">
          {[
            ["normal", "Normal"],
            ["advantage", "Vantagem"],
            ["disadvantage", "Desvantagem"],
          ].map(([value, text]) => (
            <button
              key={value}
              type="button"
              onClick={() => setMode(value)}
              className={`flex-1 rounded-lg border px-2 py-1.5 text-[11px] transition-colors ${
                mode === value ? "border-primary bg-primary/15 text-primary" : "border-border text-muted-foreground"
              }`}
            >
              {text}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Rótulo (opcional)">
          <input className="arcane-field" value={label} onChange={(event) => setLabel(event.target.value)} placeholder="Ataque" maxLength={40} />
        </Field>
        <Field label="Visibilidade">
          <select className="arcane-field" value={visibility} onChange={(event) => setVisibility(event.target.value)}>
            <option value="public">Pública</option>
            <option value="private">Privada</option>
            <option value="gm">Só o mestre</option>
          </select>
        </Field>
      </div>

      <Button className="w-full gap-2" onClick={roll} disabled={disabled}>
        <Dices className="h-4 w-4" /> Rolar {count}d{sides}
        {Number(modifier) ? (Number(modifier) > 0 ? `+${modifier}` : modifier) : ""}
      </Button>

      {result && (
        <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 text-center">
          <p className="font-display text-4xl text-foreground">{result.total}</p>
          <p className="mt-1 font-mono text-[11px] text-muted-foreground">
            {result.formula} · [{result.rolls?.join(", ")}]
          </p>
        </div>
      )}
    </div>
  );
}