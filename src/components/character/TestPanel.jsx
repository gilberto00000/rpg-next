import { useState } from "react";
import { toast } from "sonner";
import { Dices } from "lucide-react";
import { performTest, logRoll } from "@/lib/diceTests";
import { formatModifier } from "@/lib/rulesEngine";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/common/Primitives";

export function TestPanel({ character, rules, table, user, bonus = 0, onRolled }) {
  const [difficulty, setDifficulty] = useState(rules?.dice?.difficulty ?? 10);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  const roll = async (label, options) => {
    setBusy(true);
    try {
      const outcome = performTest({
        rules,
        attributes: character.attributes,
        level: character.level,
        difficulty: Number(difficulty),
        bonus,
        ...options,
      });
      if (!outcome) {
        toast.error("Fórmula de teste inválida para este sistema.");
        return;
      }
      const recorded=await logRoll({ table, character, user, result: outcome, label });
      setResult({...outcome,...recorded,rolls:recorded?.results||outcome.rolls,label});
      onRolled?.();
    } finally {
      setBusy(false);
    }
  };

  const difficulties = rules?.dice?.difficulties || [8, 12, 15, 18];

  return (
    <div className="space-y-3">
      <div className="flex items-end justify-between gap-3">
        <Field label="Dificuldade">
          <select className="arcane-field w-32" value={difficulty} onChange={(event) => setDifficulty(event.target.value)}>
            {difficulties.map((value) => (
              <option key={value} value={value}>
                {rules?.dice?.mode === "percentile" ? `${value}%` : value}
              </option>
            ))}
          </select>
        </Field>
        <span className="pb-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
          {rules?.dice?.test} · {rules?.dice?.mode === "pool" ? "sucessos" : rules?.dice?.mode === "percentile" ? "percentual" : "alvo"}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        {(rules?.attributes || []).map((attribute) => (
          <button
            key={attribute.key}
            type="button"
            disabled={busy}
            onClick={() => roll(`Teste de ${attribute.label}`, { attributeKey: attribute.key })}
            className="flex items-center justify-between rounded-lg border border-border px-2.5 py-1.5 text-left text-xs transition-colors hover:border-primary/50 hover:bg-primary/5"
          >
            <span className="text-foreground">{attribute.label}</span>
            <span className="font-mono text-primary">
              {formatModifier(character.attributes?.[attribute.key] ?? 0)}
            </span>
          </button>
        ))}
      </div>

      {(character.skills || []).length > 0 && (
        <div className="space-y-1.5">
          <p className="eyebrow">perícias</p>
          {character.skills.map((skill) => (
            <button
              key={skill.id}
              type="button"
              disabled={busy}
              onClick={() => roll(skill.name, { skill })}
              className="flex w-full items-center justify-between rounded-lg border border-border/70 px-2.5 py-1.5 text-left text-xs transition-colors hover:border-primary/50 hover:bg-primary/5"
            >
              <span className="text-foreground">{skill.name}</span>
              <span className="font-mono text-[10px] text-muted-foreground">
                {skill.attribute} {skill.training ? `+${skill.training * 2}` : ""}
              </span>
            </button>
          ))}
        </div>
      )}

      {result && (
        <div className="rounded-xl border border-primary/30 bg-primary/5 p-3">
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">{result.label}</p>
            <span
              className={`font-mono text-[10px] uppercase tracking-wider ${
                result.outcome === "sucesso" ? "text-emerald-500" : "text-destructive"
              }`}
            >
              {result.outcome}
            </span>
          </div>
          <p className="mt-1 font-display text-2xl text-foreground">
            {result.total}
            <span className="ml-2 font-mono text-[11px] text-muted-foreground">
              {result.formula} [{result.rolls?.join(", ")}]
              {result.successes !== undefined ? ` · ${result.successes} sucessos` : ""}
            </span>
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">Alvo: {result.difficulty}</p>
        </div>
      )}

      <Button variant="outline" size="sm" className="w-full gap-2" disabled={busy} onClick={() => roll("Rolagem livre", {})}>
        <Dices className="h-3.5 w-3.5" /> Rolar sem perícia
      </Button>
    </div>
  );
}