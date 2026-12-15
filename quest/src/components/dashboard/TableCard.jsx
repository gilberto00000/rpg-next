import { Link } from "@tanstack/react-router";
import { ChevronRight, Users } from "lucide-react";
import { genreByKey } from "@/lib/genres";
import { cn } from "@/lib/utils";

export function TableCard({ table, to, params }) {
  const genre = genreByKey(table.genre);
  const Icon = genre.icon;

  return (
    <Link
      to={to}
      params={params}
      className="panel group relative flex flex-col overflow-hidden p-4 transition-all hover:border-primary/45 hover:shadow-[0_0_40px_-18px_hsl(var(--primary)/0.6)]"
    >
      <div className="flex items-start justify-between gap-3">
        <span className={cn("flex h-9 w-9 items-center justify-center rounded-lg border border-border/70 bg-background/60", genre.tint)}>
          <Icon className="h-4 w-4" />
        </span>
        <span className="rounded-full border border-border/70 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
          {genre.label}
        </span>
      </div>
      <h3 className="mt-3 font-display text-xl leading-tight text-foreground">{table.name}</h3>
      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
        {table.description || "Sem descrição."}
      </p>
      <div className="mt-4 flex items-center justify-between border-t border-border/60 pt-3 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <Users className="h-3.5 w-3.5" />
          {table.member_count ?? 1} {(table.member_count ?? 1) === 1 ? "participante" : "participantes"}
        </span>
        <span className="flex items-center gap-1 text-primary opacity-0 transition-opacity group-hover:opacity-100">
          abrir <ChevronRight className="h-3.5 w-3.5" />
        </span>
      </div>
    </Link>
  );
}