import { useState } from "react";
import { toast } from "sonner";
import { Minus, Plus, Trash2 } from "lucide-react";
import { rollDice } from "@/lib/rulesEngine";
import { Button } from "@/components/ui/button";

export function InventoryPanel({ character, rules, onUpdate }) {
  const [selected, setSelected] = useState("");
  const inventory = character.inventory || [];
  const catalog = rules?.content?.items || [];
  const weight = inventory.reduce((total, item) => total + Number(item.weight || 0) * Number(item.quantity || 1), 0);

  const update = (next) => onUpdate({ inventory: next });

  const add = () => {
    const template = catalog.find((item) => item.id === selected);
    if (!template) return;
    const existing = inventory.find((item) => item.id === template.id);
    if (existing) {
      update(inventory.map((item) => (item.id === template.id ? { ...item, quantity: (item.quantity || 1) + 1 } : item)));
    } else {
      update([...inventory, { ...template, quantity: 1, equipped: false }]);
    }
    setSelected("");
  };

  const consume = (item) => {
    const heal = item.heal ? rollDice(item.heal) : null;
    const next = inventory
      .map((entry) => (entry.id === item.id ? { ...entry, quantity: (entry.quantity || 1) - 1 } : entry))
      .filter((entry) => (entry.quantity || 0) > 0);
    const resources = { ...(character.resources || {}) };
    if (heal && resources.vida) {
      resources.vida = { ...resources.vida, current: Math.min(resources.vida.max, resources.vida.current + heal.total) };
    } else if (heal) {
      const firstKey = Object.keys(resources)[0];
      if (firstKey) {
        resources[firstKey] = {
          ...resources[firstKey],
          current: Math.min(resources[firstKey].max, resources[firstKey].current + heal.total),
        };
      }
    }
    onUpdate({ inventory: next, resources });
    toast.success(heal ? `Recuperou ${heal.total}.` : "Item consumido.");
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          Dinheiro: <span className="font-mono text-foreground">{character.money ?? 0}</span>
        </span>
        <span>
          Peso total: <span className="font-mono text-foreground">{weight.toFixed(1)}</span>
        </span>
      </div>

      <div className="space-y-1.5">
        {inventory.length === 0 && <p className="text-sm text-muted-foreground">Inventário vazio.</p>}
        {inventory.map((item) => (
          <div key={item.id} className="rounded-xl border border-border/70 px-3 py-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm text-foreground">
                  {item.name} <span className="font-mono text-[10px] text-muted-foreground">×{item.quantity || 1}</span>
                </p>
                <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  {item.category}
                  {item.damage ? ` · ${item.damage}` : ""}
                  {item.equipped ? " · equipado" : ""}
                </p>
              </div>
              <div className="flex shrink-0 gap-1">
                <Button
                  size="icon"
                  variant={item.equipped ? "default" : "outline"}
                  className="h-6 w-6"
                  title="Equipar"
                  onClick={() =>
                    update(inventory.map((entry) => (entry.id === item.id ? { ...entry, equipped: !entry.equipped } : entry)))
                  }
                >
                  <Plus className="h-3 w-3" />
                </Button>
                {item.category === "consumível" && (
                  <Button size="sm" variant="outline" className="h-6 px-2 text-[10px]" onClick={() => consume(item)}>
                    usar
                  </Button>
                )}
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-6 w-6"
                  onClick={() =>
                    update(
                      inventory
                        .map((entry) => (entry.id === item.id ? { ...entry, quantity: (entry.quantity || 1) - 1 } : entry))
                        .filter((entry) => (entry.quantity || 0) > 0),
                    )
                  }
                >
                  <Minus className="h-3 w-3" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-6 w-6 text-muted-foreground hover:text-destructive"
                  onClick={() => update(inventory.filter((entry) => entry.id !== item.id))}
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="flex gap-2">
        <select className="arcane-field flex-1 text-xs" value={selected} onChange={(event) => setSelected(event.target.value)}>
          <option value="">Adicionar item do sistema…</option>
          {catalog.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name} ({item.category})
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