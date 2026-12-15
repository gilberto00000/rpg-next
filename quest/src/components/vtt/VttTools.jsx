import {
  ArrowUpRight,
  Circle,
  Eraser,
  Eye,
  EyeOff,
  Hand,
  Lightbulb,
  MapPin,
  Minus,
  MousePointer2,
  Pencil,
  Ruler,
  Slash,
  Square,
  Type,
} from "lucide-react";
import { cn } from "@/lib/utils";

const TOOLS = [
  { value: "select", label: "Selecionar", icon: MousePointer2 },
  { value: "pan", label: "Mover câmera", icon: Hand },
  { value: "ruler", label: "Medir", icon: Ruler },
  { value: "draw-free", label: "Desenho livre", icon: Pencil },
  { value: "draw-line", label: "Linha", icon: Minus },
  { value: "draw-rect", label: "Retângulo", icon: Square },
  { value: "draw-circle", label: "Círculo", icon: Circle },
  { value: "draw-arrow", label: "Seta", icon: ArrowUpRight },
  { value: "draw-marker", label: "Marcador", icon: MapPin },
  { value: "draw-text", label: "Texto", icon: Type },
  { value: "wall", label: "Parede", icon: Slash },
  { value: "light", label: "Fonte de luz", icon: Lightbulb },
  { value: "erase", label: "Borracha", icon: Eraser },
];

const COLORS = ["#e9c877", "#e0715f", "#7cc7a1", "#8fb7ff", "#c98bff", "#f4efe6"];

const LAYERS = [
  { key: "background", label: "Fundo" },
  { key: "drawings", label: "Desenhos" },
  { key: "tokens", label: "Tokens" },
  { key: "fog", label: "Névoa" },
];

function ToolButton({ active, label, icon: Icon, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className={cn(
        "flex h-9 w-9 items-center justify-center rounded-lg border transition-colors",
        active
          ? "border-primary/60 bg-primary/15 text-primary"
          : "border-border/70 text-muted-foreground hover:border-primary/40 hover:text-foreground",
      )}
    >
      <Icon className="h-4 w-4" />
    </button>
  );
}

export default function VttTools({
  tool,
  setTool,
  style,
  setStyle,
  fogMode,
  setFogMode,
  fogShape,
  setFogShape,
  layers,
  onToggleLayer,
  isGm,
  fogEnabled,
  onToggleFog,
}) {
  const fogActive = tool.startsWith("fog-");

  return (
    <div className="panel space-y-4 p-4">
      <div>
        <p className="eyebrow">ferramentas</p>
        <div className="mt-2 grid grid-cols-6 gap-1.5">
          {TOOLS.filter((item) => isGm || (item.value !== "wall" && item.value !== "light")).map((item) => (
            <ToolButton
              key={item.value}
              active={tool === item.value}
              label={item.label}
              icon={item.icon}
              onClick={() => setTool(item.value)}
            />
          ))}
        </div>
      </div>

      {(tool === "draw-text" || tool === "draw-marker") && (
        <input
          className="arcane-field text-xs"
          value={style.text}
          onChange={(event) => setStyle({ ...style, text: event.target.value })}
          placeholder={tool === "draw-text" ? "Texto da anotação" : "Rótulo do marcador"}
        />
      )}

      <div>
        <p className="eyebrow">cor e espessura</p>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {COLORS.map((color) => (
            <button
              key={color}
              type="button"
              onClick={() => setStyle({ ...style, color })}
              aria-label={`Cor ${color}`}
              className={cn(
                "h-6 w-6 rounded-full border-2 transition-transform",
                style.color === color ? "scale-110 border-foreground" : "border-transparent",
              )}
              style={{ backgroundColor: color }}
            />
          ))}
        </div>
        <input
          type="range"
          min="1"
          max="12"
          value={style.width}
          onChange={(event) => setStyle({ ...style, width: Number(event.target.value) })}
          className="mt-2 w-full accent-[hsl(var(--primary))]"
        />
      </div>

      {isGm && (
        <div>
          <div className="flex items-center justify-between">
            <p className="eyebrow">névoa de guerra</p>
            <button
              type="button"
              onClick={onToggleFog}
              className={cn(
                "rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider",
                fogEnabled ? "border-primary/50 text-primary" : "border-border text-muted-foreground",
              )}
            >
              {fogEnabled ? "ativa" : "inativa"}
            </button>
          </div>
          <div className="mt-2 flex gap-1.5">
            {[
              { value: "reveal", label: "Revelar" },
              { value: "hide", label: "Ocultar" },
            ].map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => {
                  setFogMode(item.value);
                  setTool(`fog-${item.value}-${fogShape}`);
                }}
                className={cn(
                  "flex-1 rounded-lg border px-2 py-1 text-xs transition-colors",
                  fogActive && fogMode === item.value
                    ? "border-primary bg-primary/15 text-primary"
                    : "border-border text-muted-foreground hover:text-foreground",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="mt-1.5 flex gap-1.5">
            {[
              { value: "rect", label: "Retângulo" },
              { value: "circle", label: "Círculo" },
              { value: "brush", label: "Pincel" },
            ].map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => {
                  setFogShape(item.value);
                  setTool(`fog-${fogMode}-${item.value}`);
                }}
                className={cn(
                  "flex-1 rounded-lg border px-2 py-1 text-[11px] transition-colors",
                  fogActive && fogShape === item.value
                    ? "border-primary bg-primary/15 text-primary"
                    : "border-border text-muted-foreground hover:text-foreground",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div>
        <p className="eyebrow">camadas</p>
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          {LAYERS.map((layer) => {
            const visible = layers?.[layer.key] !== false;
            const disabled = !isGm && layer.key === "fog";
            return (
              <button
                key={layer.key}
                type="button"
                disabled={disabled}
                onClick={() => onToggleLayer(layer.key)}
                className={cn(
                  "flex items-center justify-between rounded-lg border px-2 py-1.5 text-[11px] transition-colors",
                  visible ? "border-border text-foreground" : "border-border/50 text-muted-foreground/60",
                  disabled && "cursor-not-allowed opacity-40",
                )}
              >
                {layer.label}
                {visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}