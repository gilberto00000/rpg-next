import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { BookOpen, Plus, Trash2 } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { isGm, tableContent, useTable } from "@/hooks/useTableData";
import { useTableRules } from "@/hooks/useTableRules";
import { LoadingBlock } from "@/components/common/Primitives";
import { ContentDialog } from "@/components/table/ContentDialog";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authed/tables/$tableId/library")({
  component: TableLibraryPage,
});

const TYPES = [
  ["classes", "class", "Classes"],
  ["skills", "skill", "Perícias"],
  ["abilities", "ability", "Habilidades"],
  ["conditions", "condition", "Condições"],
  ["items", "item", "Itens"],
  ["enemies", "enemy", "Inimigos"],
  ["scenarios", "scenario", "Cenários"],
];

function TableLibraryPage() {
  const { tableId } = Route.useParams();
  const { user } = useAuth();
  const { data: table, isLoading } = useTable(tableId);
  const { saveContent } = useTableRules(tableId, table);
  const [active, setActive] = useState("classes");

  if (isLoading || !table) return <LoadingBlock />;

  const gm = isGm(table, user?.id);
  const [, singular, label] = TYPES.find(([key]) => key === active) || TYPES[0];
  const items = tableContent(table, active);

  const upsert = (item) => {
    const exists = items.some((entry) => entry.id === item.id);
    saveContent(active, exists ? items.map((entry) => (entry.id === item.id ? item : entry)) : [...items, item]);
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl text-foreground">Biblioteca da mesa</h2>
          <p className="text-xs text-muted-foreground">
            Conteúdo exclusivo desta campanha — alterações não afetam o catálogo global.
          </p>
        </div>
        {gm && (
          <ContentDialog
            type={singular}
            onSave={upsert}
            attributes={table.rules?.attributes}
            resources={table.rules?.resources}
            trigger={
              <Button className="gap-2">
                <Plus className="h-4 w-4" /> Novo
              </Button>
            }
          />
        )}
      </div>

      <div className="mb-4 flex flex-wrap gap-1.5">
        {TYPES.map(([key, , text]) => (
          <button
            key={key}
            type="button"
            onClick={() => setActive(key)}
            className={`rounded-lg border px-2.5 py-1 text-xs transition-colors ${
              active === key ? "border-primary bg-primary/15 text-primary" : "border-border text-muted-foreground"
            }`}
          >
            {text} ({tableContent(table, key).length})
          </button>
        ))}
      </div>

      {items.length === 0 ? (
        <div className="panel p-8 text-center text-sm text-muted-foreground">
          Nada cadastrado em {label.toLowerCase()}.
        </div>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((item) => (
            <div key={item.id} className="panel flex flex-col p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BookOpen className="h-3.5 w-3.5 text-primary/70" />
                  <p className="text-sm text-foreground">{item.name}</p>
                </div>
                {gm && (
                  <div className="flex shrink-0 gap-0.5">
                    <ContentDialog
                      type={singular}
                      initial={item}
                      onSave={upsert}
                      attributes={table.rules?.attributes}
                      resources={table.rules?.resources}
                      trigger={
                        <Button size="sm" variant="ghost" className="h-6 px-1.5 text-[10px]">
                          editar
                        </Button>
                      }
                    />
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-6 w-6 text-muted-foreground hover:text-destructive"
                      onClick={() => saveContent(active, items.filter((entry) => entry.id !== item.id))}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                )}
              </div>
              <p className="mt-1.5 line-clamp-3 text-xs text-muted-foreground">{item.description}</p>
              <p className="mt-auto pt-2 font-mono text-[10px] uppercase tracking-wider text-primary/70">
                {item.damage || item.effect || item.attribute || item.category || item.type || ""}
                {item.cost ? ` · custo ${item.cost}` : ""}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}