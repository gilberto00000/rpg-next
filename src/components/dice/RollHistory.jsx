import { Eye, EyeOff, Lock } from "lucide-react";

const VISIBILITY = {
  public: { label: "pública", icon: Eye, className: "text-emerald-500" },
  private: { label: "privada", icon: Lock, className: "text-muted-foreground" },
  gm: { label: "mestre", icon: EyeOff, className: "text-purple-400" },
};

export function RollHistory({ rolls = [] }) {
  if (rolls.length === 0) {
    return <p className="text-sm text-muted-foreground">Nenhuma rolagem registrada nesta mesa.</p>;
  }

  return (
    <div className="space-y-2">
      {rolls.map((roll) => {
        const visibility = VISIBILITY[roll.visibility] || VISIBILITY.public;
        const Icon = visibility.icon;
        return (
          <div key={roll.id} className="rounded-xl border border-border/70 px-3 py-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm text-foreground">
                  {roll.character_name || roll.roller_name}
                  {roll.label ? <span className="text-muted-foreground"> · {roll.label}</span> : null}
                </p>
                <p className="font-mono text-[10px] text-muted-foreground">
                  {roll.formula} [{roll.results?.join(", ")}]
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="font-display text-xl text-foreground">{roll.total}</span>
                <Icon className={`h-3.5 w-3.5 ${visibility.className}`} />
              </div>
            </div>
            {roll.outcome && (
              <p className={`mt-1 font-mono text-[10px] uppercase tracking-wider ${roll.outcome === "sucesso" ? "text-emerald-500" : "text-destructive"}`}>
                {roll.outcome} · alvo {roll.difficulty}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}