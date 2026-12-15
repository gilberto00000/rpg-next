import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { deriveStats } from "@/lib/rulesEngine";

const STATUS_LABEL = {
  draft: "rascunho",
  pending: "aguardando aprovação",
  approved: "aprovada",
  archived: "arquivada",
};

const STATUS_STYLE = {
  draft: "border-border text-muted-foreground",
  pending: "border-yellow-500/40 text-yellow-500",
  approved: "border-emerald-500/40 text-emerald-500",
  archived: "border-border text-muted-foreground",
};

export function CharacterCard({ character, rules, linkTo = "/characters/$characterId" }) {
  const stats = deriveStats(rules, character.attributes || {}, character.level || 1);
  const resources = character.resources && Object.keys(character.resources).length ? character.resources : stats.resources;
  const primary = Object.entries(resources)[0];
  const [primaryKey, primaryValue] = primary || [];
  const label = rules?.resources?.find((resource) => resource.key === primaryKey)?.label || "Vida";
  const ratio = primaryValue ? Math.max(0, Math.min(1, primaryValue.current / Math.max(1, primaryValue.max))) : 0;

  return (
    <Link
      to={linkTo}
      params={{ characterId: character.id }}
      className="panel group flex flex-col gap-3 p-4 transition-all hover:border-primary/45"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-display text-lg leading-tight text-foreground">{character.name}</p>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {character.class_name || "Sem classe"} · nível {character.level || 1}
          </p>
        </div>
        <span className={`shrink-0 rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider ${STATUS_STYLE[character.status] || STATUS_STYLE.draft}`}>
          {STATUS_LABEL[character.status] || character.status}
        </span>
      </div>

      {primaryValue && (
        <div>
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>{label}</span>
            <span className="font-mono">
              {primaryValue.current}/{primaryValue.max}
            </span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-border/60">
            <div className="h-full rounded-full bg-primary/80" style={{ width: `${ratio * 100}%` }} />
          </div>
        </div>
      )}

      <div className="flex items-center justify-between border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
        <span>{character.table_name || "Sem mesa"}</span>
        <ChevronRight className="h-3.5 w-3.5 text-primary opacity-0 transition-opacity group-hover:opacity-100" />
      </div>
    </Link>
  );
}