import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function ResourceTracker({ rules, resources, onChange, compact = false }) {
  return (
    <div className={cn("grid gap-3", compact ? "grid-cols-1" : "sm:grid-cols-2 lg:grid-cols-3")}>
      {(rules?.resources || []).map((resource) => {
        const value = resources?.[resource.key] || { current: 0, max: 0 };
        const ratio = Math.max(0, Math.min(1, value.current / Math.max(1, value.max)));
        return (
          <div key={resource.key} className="rounded-xl border border-border/70 bg-background/40 p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">{resource.label}</span>
              <span className="font-mono text-foreground">
                {value.current}/{value.max}
              </span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-border/60">
              <div
                className={cn("h-full rounded-full transition-all", ratio < 0.3 ? "bg-destructive/80" : "bg-primary/80")}
                style={{ width: `${ratio * 100}%` }}
              />
            </div>
            <div className="mt-2 flex items-center gap-1.5">
              <Button
                size="icon"
                variant="outline"
                className="h-6 w-6"
                onClick={() =>
                  onChange(resource.key, { ...value, current: Math.max(0, value.current - 1) })
                }
              >
                −
              </Button>
              <Button
                size="icon"
                variant="outline"
                className="h-6 w-6"
                onClick={() =>
                  onChange(resource.key, { ...value, current: Math.min(value.max, value.current + 1) })
                }
              >
                +
              </Button>
              <input
                type="number"
                className="arcane-field h-7 flex-1 py-0 text-center font-mono text-xs"
                value={value.current}
                onChange={(event) =>
                  onChange(resource.key, {
                    ...value,
                    current: Math.max(0, Math.min(value.max, Number(event.target.value))),
                  })
                }
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}