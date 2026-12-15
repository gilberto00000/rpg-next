import { cn } from "@/lib/utils";

export function StatTile({ label, value, hint, icon: Icon, accent = "text-primary" }) {
  return (
    <div className="panel group relative overflow-hidden p-4 transition-colors hover:border-primary/40">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="eyebrow">{label}</p>
          <p className="mt-2 font-display text-3xl leading-none text-foreground">{value}</p>
          {hint && <p className="mt-2 text-xs text-muted-foreground">{hint}</p>}
        </div>
        {Icon && (
          <span
            className={cn(
              "flex h-9 w-9 items-center justify-center rounded-lg border border-border/70 bg-background/50",
              accent,
            )}
          >
            <Icon className="h-4 w-4" />
          </span>
        )}
      </div>
    </div>
  );
}