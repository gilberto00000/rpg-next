import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CONNECTION_KINDS } from "@/lib/connections";

export default function ConnectionDialog({ connection, maps, currentMapId, open, onOpenChange, onSave }) {
  const [form, setForm] = useState(null);

  useEffect(() => {
    if (open && connection) setForm({ ...connection });
  }, [open, connection]);

  if (!form) return null;

  const patch = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const targets = maps.filter((map) => map.id !== currentMapId);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">Conexão entre mapas</DialogTitle>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label className="text-[11px] text-muted-foreground">Nome</Label>
            <Input className="h-8 text-xs" value={form.name || ""} onChange={(event) => patch("name", event.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px] text-muted-foreground">Tipo</Label>
            <select
              className="arcane-field h-8 py-1 text-xs"
              value={form.kind}
              onChange={(event) => patch("kind", event.target.value)}
            >
              {CONNECTION_KINDS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          <div className="col-span-2 space-y-1">
            <Label className="text-[11px] text-muted-foreground">Mapa de destino</Label>
            <select
              className="arcane-field h-8 py-1 text-xs"
              value={form.target_map_id || ""}
              onChange={(event) => patch("target_map_id", event.target.value)}
            >
              <option value="">Escolha um mapa</option>
              {targets.map((map) => (
                <option key={map.id} value={map.id}>
                  {map.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <Label className="text-[11px] text-muted-foreground">Coluna de chegada</Label>
            <Input
              className="h-8 text-xs"
              type="number"
              min="0"
              value={form.target_col ?? 1}
              onChange={(event) => patch("target_col", Number(event.target.value) || 0)}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px] text-muted-foreground">Linha de chegada</Label>
            <Input
              className="h-8 text-xs"
              type="number"
              min="0"
              value={form.target_row ?? 1}
              onChange={(event) => patch("target_row", Number(event.target.value) || 0)}
            />
          </div>

          <div className="space-y-1">
            <Label className="text-[11px] text-muted-foreground">Raio (células)</Label>
            <Input
              className="h-8 text-xs"
              type="number"
              step="0.5"
              min="0.5"
              value={form.radius ?? 1.5}
              onChange={(event) => patch("radius", Number(event.target.value) || 1.5)}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px] text-muted-foreground">Disparo</Label>
            <select
              className="arcane-field h-8 py-1 text-xs"
              value={form.auto === false ? "manual" : "auto"}
              onChange={(event) => patch("auto", event.target.value === "auto")}
            >
              <option value="auto">Automático ao entrar</option>
              <option value="manual">Somente manual</option>
            </select>
          </div>

          <label className="col-span-2 flex items-center gap-2 text-[11px] text-muted-foreground">
            <input
              type="checkbox"
              checked={form.visible !== false}
              onChange={(event) => patch("visible", event.target.checked)}
            />
            Visível para os jogadores
          </label>
          <label className="col-span-2 flex items-center gap-2 text-[11px] text-muted-foreground">
            <input
              type="checkbox"
              checked={form.player_usable !== false}
              onChange={(event) => patch("player_usable", event.target.checked)}
            />
            Jogadores podem atravessar
          </label>
        </div>

        <p className="text-[10px] leading-relaxed text-muted-foreground">
          O servidor confere mapa, distância do token e permissão antes de mover o token — e nunca duplica o token entre
          os mapas.
        </p>

        <div className="grid grid-cols-2 gap-2 text-xs">
        <label><input type="checkbox" checked={!!form.confirm} onChange={e=>patch("confirm",e.target.checked)}/> Confirmar antes</label>
        <label><input type="checkbox" checked={!!form.group} onChange={e=>patch("group",e.target.checked)}/> Grupo (manual)</label>
        <label>Custo em PV do token<input className="arcane-field" type="number" min={0} value={form.cost||0} onChange={e=>patch("cost",Number(e.target.value))}/></label>
        <label>Teste d20<input className="arcane-field" type="number" min={0} max={20} value={form.difficulty||0} onChange={e=>patch("difficulty",Number(e.target.value))}/></label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            disabled={!form.target_map_id}
            onClick={() => {
              onSave(form);
              onOpenChange(false);
            }}
          >
            Salvar conexão
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}