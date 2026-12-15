import { Eye, EyeOff, Lightbulb, Moon, Slash, Sun, Trash2 } from "lucide-react";
import { LIGHT_PRESETS, WALL_TYPES, VISION_TYPES } from "@/lib/vttLight";
import { Button } from "@/components/ui/button";

export default function LightingPanel({
  map,
  wallType,
  setWallType,
  lightPreset,
  setLightPreset,
  onPatchVision,
  onUpdateLight,
  onDeleteLight,
  onClearWalls,
  onClearExplored,
}) {
  const vision = map?.vision || {};
  const walls = map?.walls || [];
  const lights = map?.lights || [];
  const visionOn = !!vision.enabled;

  return (
    <div className="panel space-y-4 p-4">
      <div>
        <div className="flex items-center justify-between">
          <p className="eyebrow flex items-center gap-1.5">
            {visionOn ? <Sun className="h-3 w-3" /> : <Moon className="h-3 w-3" />} iluminação e visão
          </p>
          <button
            type="button"
            onClick={() => onPatchVision({ enabled: !visionOn })}
            className={`rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${
              visionOn ? "border-primary/50 text-primary" : "border-border text-muted-foreground"
            }`}
          >
            {visionOn ? "ativa" : "inativa"}
          </button>
        </div>

        <div className="mt-2 flex items-end gap-2">
          <label className="flex-1 space-y-1">
            <span className="block text-[10px] text-muted-foreground">Alcance padrão (células)</span>
            <input
              type="number"
              min="1"
              max="60"
              className="arcane-field h-8 py-0 text-xs"
              value={vision.range ?? 8}
              onChange={(event) => onPatchVision({ range: Number(event.target.value) || 8 })}
            />
          </label>
          <Button
            size="sm"
            variant="outline"
            className="h-8 text-[10px]"
            onClick={onClearExplored}
            title="Apagar as áreas exploradas"
          >
            limpar explorado
          </Button>
        </div>

        <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">
          Cada token vê até o próprio alcance (ajustável no token) e as fontes de luz iluminam além da visão. Paredes
          bloqueiam visão e luz conforme o tipo.
        </p>
        <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground/80">
          Tipos de visão: {VISION_TYPES.map((item) => item.label).join(", ")}. Jogadores recebem do servidor apenas
          tokens, paredes e luzes visíveis — portas secretas não saem do servidor.
        </p>
      </div>

      <div className="border-t border-border/60 pt-3">
        <p className="eyebrow flex items-center gap-1.5">
          <Slash className="h-3 w-3" /> paredes
        </p>
        <select
          className="arcane-field mt-2 h-8 py-0 text-xs"
          value={wallType}
          onChange={(event) => setWallType(event.target.value)}
        >
          {WALL_TYPES.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
        <div className="mt-1.5 flex items-center justify-between">
          <p className="text-[10px] text-muted-foreground">
            Arraste na mesa com a ferramenta parede · {walls.length} {walls.length === 1 ? "parede" : "paredes"}
          </p>
          {walls.length > 0 && (
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-2 text-[10px] text-muted-foreground hover:text-destructive"
              onClick={onClearWalls}
            >
              apagar todas
            </Button>
          )}
        </div>
      </div>

      <div className="border-t border-border/60 pt-3">
        <p className="eyebrow flex items-center gap-1.5">
          <Lightbulb className="h-3 w-3" /> fontes de luz
        </p>
        <select
          className="arcane-field mt-2 h-8 py-0 text-xs"
          value={lightPreset}
          onChange={(event) => setLightPreset(event.target.value)}
        >
          {LIGHT_PRESETS.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
        <p className="mt-1.5 text-[10px] text-muted-foreground">
          Clique na mesa com a ferramenta luz para posicionar.
        </p>

        <div className="mt-2 space-y-1.5">
          {lights.length === 0 && <p className="text-[10px] text-muted-foreground/70">Nenhuma fonte posicionada.</p>}
          {lights.map((light) => (
            <div key={light.id} className="flex items-center gap-1.5 rounded-lg border border-border/70 px-2 py-1.5">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: light.color || "#ffb257" }}
              />
              <span className="min-w-0 flex-1 truncate text-[11px] text-foreground">{light.name || "Luz"}</span>
              <input
                type="number"
                min="1"
                max="40"
                className="arcane-field h-6 w-12 py-0 text-center text-[10px]"
                value={light.radius ?? 5}
                onChange={(event) => onUpdateLight(light.id, { radius: Number(event.target.value) || 1 })}
                title="Raio em células"
              />
              <button
                type="button"
                className="text-muted-foreground hover:text-foreground"
                onClick={() => onUpdateLight(light.id, { visible: light.visible === false })}
                title={light.visible === false ? "Mostrar aos jogadores" : "Ocultar dos jogadores"}
              >
                {light.visible === false ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                className="text-muted-foreground hover:text-destructive"
                onClick={() => onDeleteLight(light.id)}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {visionOn && (
        <p className="text-[10px] leading-relaxed text-muted-foreground/80">
          Use “ver como jogador” para conferir exatamente o que a mesa enxerga.
        </p>
      )}
    </div>
  );
}