import { useState } from "react";
import { toast } from "sonner";
import { Flame } from "lucide-react";
import { evaluateFormula, rollDice } from "@/lib/rulesEngine";
import { logRoll } from "@/lib/diceTests";
import { Button } from "@/components/ui/button";

export function AbilityPanel({ character, rules, table, user, onUpdate, onRolled }) {
  const [openId, setOpenId] = useState(null);

  const applyAbility = async (ability) => {
    const resources = { ...(character.resources || {}) };
    const resourceKey = ability.resource;
    if (ability.cost > 0 && resourceKey) {
      const pool = resources[resourceKey];
      if (!pool) {
        toast.error("Recurso não configurado nesta ficha.");
        return;
      }
      if (pool.current < ability.cost) {
        toast.error(`${resourceKey} insuficiente.`);
        return;
      }
      resources[resourceKey] = { ...pool, current: pool.current - ability.cost };
    }

    let conditions = character.conditions || [];
    (ability.conditions || []).forEach((name) => {
      const template = (rules?.content?.conditions || []).find((item) => item.name === name);
      if (template && !conditions.some((item) => item.name === name)) {
        conditions = [...conditions, { ...template, remaining: template.duration ?? 3 }];
      }
    });

    const effect = ability.effect && ability.effect !== "0" ? rollDice(ability.effect) : null;
    const patch = { resources, conditions };
    onUpdate(patch);

    if (effect) {
      const recorded=await logRoll({
        table,
        character,
        user,
        label: ability.name,
        result: {
          formula: effect.formula,
          rolls: effect.rolls,
          modifier: effect.modifier,
          total: effect.total,
          difficulty: 0,
          outcome: "",
        },
      });
      onRolled?.();
      toast.success(`${ability.name}: ${recorded?.total??effect.total}`);
    } else {
      toast.success(`${ability.name} utilizada.`);
    }
    setOpenId(null);
  };

  return (
    <div className="space-y-2">
      {(character.abilities || []).length === 0 && (
        <p className="text-sm text-muted-foreground">Nenhuma habilidade selecionada.</p>
      )}
      {(character.abilities || []).map((ability) => {
        const pool = character.resources?.[ability.resource];
        const disabled = ability.cost > 0 && pool && pool.current < ability.cost;
        const open = openId === ability.id;
        return (
          <div key={ability.id} className="rounded-xl border border-border/70">
            <button
              type="button"
              onClick={() => setOpenId(open ? null : ability.id)}
              className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left"
            >
              <span>
                <span className="block text-sm text-foreground">{ability.name}</span>
                <span className="block font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  {ability.type} · {ability.cost > 0 ? `${ability.cost} ${ability.resource}` : "sem custo"} · {ability.duration}
                </span>
              </span>
              <Flame className="h-4 w-4 shrink-0 text-primary/70" />
            </button>
            {open && (
              <div className="space-y-2 border-t border-border/60 px-3 py-2.5">
                <p className="text-xs leading-relaxed text-muted-foreground">{ability.description}</p>
                <p className="font-mono text-[10px] text-primary/80">
                  efeito: {ability.effect || "0"}
                  {ability.mods && Object.keys(ability.mods).length ? ` · ${JSON.stringify(ability.mods)}` : ""}
                </p>
                <Button size="sm" className="w-full" disabled={disabled} onClick={() => applyAbility(ability)}>
                  {disabled ? "Recurso insuficiente" : "Usar habilidade"}
                </Button>
              </div>
            )}
          </div>
        );
      })}
      {character.abilities?.length > 0 && (
        <p className="text-[11px] text-muted-foreground">
          Efeitos numéricos são rolados automaticamente; efeitos narrativos ficam com o mestre.
        </p>
      )}
    </div>
  );
}