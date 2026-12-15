import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function RegionDialog({ region, open, onOpenChange, onSave }) {
  const [form, setForm] = useState(null);

  useEffect(() => {
    if (open && region) setForm({ ...region });
  }, [open, region]);

  if (!form) return null;

  const patch = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">Editar região</DialogTitle>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2 space-y-1">
            <Label className="text-[11px] text-muted-foreground">Nome</Label>
            <Input className="h-8 text-xs" value={form.name || ""} onChange={(event) => patch("name", event.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px] text-muted-foreground">Dano</Label>
            <Input
              className="h-8 text-xs"
              placeholder="2d6"
              value={form.damage || ""}
              onChange={(event) => patch("damage", event.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px] text-muted-foreground">Cura</Label>
            <Input
              className="h-8 text-xs"
              placeholder="1d4"
              value={form.heal || ""}
              onChange={(event) => patch("heal", event.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px] text-muted-foreground">Condição</Label>
            <Input
              className="h-8 text-xs"
              placeholder="Queimando"
              value={form.condition || ""}
              onChange={(event) => patch("condition", event.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px] text-muted-foreground">Custo de deslocamento</Label>
            <Input
              className="h-8 text-xs"
              type="number"
              step="0.5"
              min="0.5"
              value={form.multiplier ?? 1}
              onChange={(event) => patch("multiplier", Number(event.target.value) || 1)}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px] text-muted-foreground">Opacidade</Label>
            <Input
              className="h-8 text-xs"
              type="number"
              step="0.05"
              min="0"
              max="1"
              value={form.opacity ?? 0.22}
              onChange={(event) => patch("opacity", Number(event.target.value))}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px] text-muted-foreground">Prioridade</Label>
            <Input
              className="h-8 text-xs"
              type="number"
              value={form.priority ?? 0}
              onChange={(event) => patch("priority", Number(event.target.value) || 0)}
            />
          </div>
        </div>

        <p className="text-[10px] leading-relaxed text-muted-foreground">
          O servidor aplica o dano, a cura e a condição quando um token entra ou atravessa a região; permanecer dentro
          não repete o efeito. O custo de deslocamento aparece na régua de distância.
        </p>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={() => {
              onSave(form);
              onOpenChange(false);
            }}
          >
            Salvar região
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}