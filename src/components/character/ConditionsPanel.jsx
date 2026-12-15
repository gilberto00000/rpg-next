import { useState } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ConditionsPanel({ character, rules, onUpdate }) {
  const [selected, setSelected] = useState("");
  const conditions = character.conditions || [];
  const catalog = rules?.content?.conditions || [];

  const add = () => {
    const template = catalog.find((item) => item.id === selected);
    if (!template || conditions.some((item) => item.id === template.id)) return;
    onUpdate({ conditions: [...conditions, { ...template, remaining: template.duration ?? 3 }] });
    setSelected("");
  };

  const remove = (id) => onUpdate({ conditions: conditions.filter((item) => item.id !== id) });

  const tick = (id) => {
    onUpdate({
      conditions: conditions
        .map((item) => (item.id === id ? { ...item, remaining: (item.remaining ?? 1) - 1 } : item))
        .filter((item) => (item.remaining ?? 1) > 0),
    });
  };

  return (
    <div className="space-y-2.5">
      {conditions.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma condição ativa.</p>}
      {conditions.map((condition) => (
        <div
          key={condition.id}
          className="flex items-start justify-between gap-2 rounded-xl border border-yellow-500/30 bg-yellow-500/5 px-3 py-2"
        >
          <div>
            <p className="text-sm text-foreground">{condition.name}</p>
            <p className="text-[11px] text-muted-foreground">
              {condition.remaining ?? condition.duration} turno(s) ·{" "}
              {Object.entries(condition.modifiers || {}).map(([key, value]) => `${key} ${value > 0 ? "+" : ""}${value}`).join(", ") || "sem modificadores"}
            </p>
          </div>
          <div className="flex shrink-0 gap-1">
            <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => tick(condition.id)} title="Avançar turno">
              −
            </Button>
            <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => remove(condition.id)} title="Remover">
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      ))}

      <div className="flex gap-2">
        <select className="arcane-field flex-1 text-xs" value={selected} onChange={(event) => setSelected(event.target.value)}>
          <option value="">Aplicar condição…</option>
          {catalog.map((condition) => (
            <option key={condition.id} value={condition.id}>
              {condition.name}
            </option>
          ))}
        </select>
        <Button size="icon" variant="outline" onClick={add} disabled={!selected}>
          <Plus className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}