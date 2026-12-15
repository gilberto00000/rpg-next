import { Link, useLocation } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

const TABS = [
  { segment: "", label: "Visão geral" },
  { segment: "session", label: "Sessão" },
  { segment: "characters", label: "Personagens" },
  { segment: "players", label: "Jogadores" },
  { segment: "vtt", label: "Mesa virtual" },
  { segment: "combat", label: "Combate" },
  { segment: "bestiary", label: "Bestiário", gmOnly: true },
  { segment: "scenarios", label: "Cenários" },
  { segment: "journal", label: "Diário" },
  { segment: "world", label: "Mundo" },
  { segment: "narrative", label: "Narrativa" },
  { segment: "dice", label: "Dados" },
  { segment: "library", label: "Biblioteca" },
  { segment: "rules", label: "Regras" },
  { segment: "settings", label: "Configurações", gmOnly: true },
];

export function TableTabs({ tableId, isGm }) {
  const { pathname } = useLocation();
  const base = `/tables/${tableId}`;

  return (
    <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <nav className="flex min-w-max gap-1 border-b border-border/70 pb-2">
        {TABS.filter((tab) => !tab.gmOnly || isGm).map((tab) => {
          const to = tab.segment ? `${base}/${tab.segment}` : base;
          const active = tab.segment ? pathname.startsWith(to) : pathname === base || pathname === `${base}/`;
          return (
            <Link
              key={tab.segment || "overview"}
              to={to}
              className={cn(
                "rounded-lg px-3 py-1.5 text-[13px] transition-colors",
                active
                  ? "bg-primary/15 text-primary"
                  : "text-muted-foreground hover:bg-accent/40 hover:text-foreground",
              )}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}