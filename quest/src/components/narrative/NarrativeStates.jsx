import { useState } from "react";
import { Clock, Flag, Minus, Pencil, Plus, Trash2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";

function segmentsOf(state) {
  return Math.max(1, Math.min(12, Number(state.segments) || 6));
}

export default function NarrativeStates({ states, isGm, onEdit, onCreate, onRefresh }) {
  const [busy, setBusy] = useState(false);

  const changeProgress = async (state, delta) => {
    if (busy) return;
    setBusy(true);
    const segments = segmentsOf(state);
    const next = Math.max(0, Math.min(segments, (Number(state.progress) || 0) + delta));
    try {
      await base44.entities.NarrativeState.update(state.id, {
        progress: next,
        history: [
          ...(state.history || []),
          { at: new Date().toISOString(), text: `Ajuste manual para ${next}/${segments}` },
        ].slice(-20),
      });
      onRefresh?.();
    } finally {
      setBusy(false);
    }
  };

  const remove = async (state) => {
    await base44.entities.NarrativeState.delete(state.id);
    onRefresh?.();
  };

  if (states.length === 0) {
    return (
      <div className="panel flex flex-col items-start gap-3 p-5">
        <p className="text-sm text-muted-foreground">
          {isGm
            ? "Crie relógios de ameaça e estados do mundo para que as automações tenham o que observar."
            : "O mestre ainda não publicou relógios ou estados do mundo."}
        </p>
        {isGm && (
          <Button size="sm" className="gap-1.5" onClick={onCreate}>
            <Plus className="h-3.5 w-3.5" /> Criar indicador
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {states.map((state) => {
        const isClock = state.kind === "clock";
        const segments = segmentsOf(state);
        const progress = Math.max(0, Math.min(segments, Number(state.progress) || 0));
        const complete = isClock && progress >= segments;
        return (
          <div
            key={state.id}
            className={`panel space-y-2 p-4 ${complete ? "border-primary/60 bg-primary/5" : ""}`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  {isClock ? <Clock className="h-3 w-3" /> : <Flag className="h-3 w-3" />}
                  {isClock ? "relógio" : "estado"}
                  {state.category ? ` · ${state.category}` : ""}
                  {state.visibility === "gm" ? " · só mestre" : ""}
                </p>
                <p className="mt-1 truncate font-display text-lg text-foreground">{state.name}</p>
              </div>
              {isGm && (
                <div className="flex shrink-0 gap-1">
                  <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => onEdit(state)}>
                    <Pencil className="h-3 w-3" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-6 w-6 text-muted-foreground hover:text-destructive"
                    onClick={() => remove(state)}
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              )}
            </div>

            {state.description && (
              <p className="line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">{state.description}</p>
            )}

            {isClock ? (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5">
                  {Array.from({ length: segments }).map((_, index) => (
                    <span
                      key={index}
                      className={`h-2.5 flex-1 rounded-full ${index < progress ? "bg-primary" : "bg-border/70"}`}
                    />
                  ))}
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {progress}/{segments}
                    {complete ? " · concluído" : ""}
                  </span>
                  {isGm && (
                    <div className="flex gap-1">
                      <Button
                        size="icon"
                        variant="outline"
                        className="h-6 w-6"
                        disabled={busy || progress === 0}
                        onClick={() => changeProgress(state, -1)}
                      >
                        <Minus className="h-3 w-3" />
                      </Button>
                      <Button
                        size="icon"
                        variant="outline"
                        className="h-6 w-6"
                        disabled={busy || complete}
                        onClick={() => changeProgress(state, 1)}
                      >
                        <Plus className="h-3 w-3" />
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between rounded-lg border border-border/70 px-2.5 py-1.5">
                <span className="text-[11px] text-muted-foreground">valor</span>
                <span className="font-mono text-xs text-foreground">{state.value || "—"}</span>
              </div>
            )}
          </div>
        );
      })}

      {isGm && (
        <button
          type="button"
          onClick={onCreate}
          className="flex min-h-[120px] flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-border/70 text-xs text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
        >
          <Plus className="h-4 w-4" /> novo indicador
        </button>
      )}
    </div>
  );
}