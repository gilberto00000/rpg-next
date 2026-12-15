import { Eye, EyeOff, Pencil, PencilRuler, Trash2 } from "lucide-react";
import { TERRAIN_TYPES, terrainByValue } from "@/lib/terrain";
import { Button } from "@/components/ui/button";

export default function TerrainPanel({
  regions,
  regionType,
  setRegionType,
  regionShape,
  setRegionShape,
  onDraw,
  onToggleVisible,
  onDelete,
  onEdit,
  drawing,
}) {
  return (
    <div className="panel space-y-2 p-4">
      <p className="eyebrow">terrenos e regiões</p>
      <div className="grid grid-cols-2 gap-1.5">
        <select
          className="arcane-field h-8 py-1 text-[11px]"
          value={regionType}
          onChange={(event) => setRegionType(event.target.value)}
        >
          {TERRAIN_TYPES.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
        <select
          className="arcane-field h-8 py-1 text-[11px]"
          value={regionShape}
          onChange={(event) => setRegionShape(event.target.value)}
        >
          <option value="rect">Retângulo</option>
          <option value="circle">Círculo</option>
        </select>
      </div>
      <Button size="sm" variant={drawing ? "default" : "outline"} className="w-full gap-1.5" onClick={onDraw}>
        <PencilRuler className="h-3.5 w-3.5" /> {drawing ? "Arraste no mapa" : "Desenhar região"}
      </Button>

      {regions.length === 0 ? (
        <p className="text-[10px] leading-relaxed text-muted-foreground">
          Nenhuma região ainda. O servidor aplica dano, cura e condições ao atravessar — mesmo quando o token só passa
          pela área.
        </p>
      ) : (
        <div className="space-y-1">
          {regions.map((region) => {
            const preset = terrainByValue(region.terrain);
            return (
              <div key={region.id} className="flex items-center gap-1.5 rounded-lg border border-border/70 px-2 py-1.5">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ background: region.color || preset.color }}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[11px] text-foreground">{region.name || preset.label}</p>
                  <p className="truncate font-mono text-[9px] text-muted-foreground">
                    ×{region.multiplier || preset.multiplier}
                    {region.damage ? ` · dano ${region.damage}` : ""}
                    {region.heal ? ` · cura ${region.heal}` : ""}
                    {region.condition ? ` · ${region.condition}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onEdit(region)}
                  className="text-muted-foreground transition-colors hover:text-primary"
                  title="Editar efeitos"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onToggleVisible(region.id)}
                  className="text-muted-foreground transition-colors hover:text-foreground"
                  title="Visível para os jogadores"
                >
                  {region.visible === false ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(region.id)}
                  className="text-muted-foreground transition-colors hover:text-destructive"
                  title="Remover região"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}