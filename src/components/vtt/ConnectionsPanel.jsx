import { ArrowRightLeft, Pencil, Trash2 } from "lucide-react";
import { connectionKind } from "@/lib/connections";
import { Button } from "@/components/ui/button";

export default function ConnectionsPanel({ connections, maps, isGm, selectedToken, onUse, onEdit, onDelete, onCreate }) {
  const nameFor = (id) => maps.find((map) => map.id === id)?.name || "sem destino";

  return (
    <div className="panel space-y-2 p-4">
      <div className="flex items-center justify-between">
        <p className="eyebrow">conexões entre mapas</p>
        {isGm && (
          <Button size="sm" variant="ghost" className="h-6 px-2 text-[10px]" onClick={onCreate}>
            + nova
          </Button>
        )}
      </div>

      {connections.length === 0 ? (
        <p className="text-[10px] leading-relaxed text-muted-foreground">
          {isGm
            ? "Coloque um portal no mapa para transportar tokens automaticamente para outro mapa da campanha."
            : "Nenhuma saída conhecida neste mapa."}
        </p>
      ) : (
        <div className="space-y-1">
          {connections.map((link) => {
            const kind = connectionKind(link.kind);
            const ready = !!link.target_map_id || !isGm;
            return (
              <div key={link.id} className="flex items-center gap-1.5 rounded-lg border border-border/70 px-2 py-1.5">
                <ArrowRightLeft className="h-3.5 w-3.5 shrink-0" style={{ color: kind.color }} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[11px] text-foreground">{link.name || kind.label}</p>
                  <p className="truncate font-mono text-[9px] text-muted-foreground">
                    {kind.label} → {!isGm ? "outra área" : ready ? nameFor(link.target_map_id) : "sem destino"}
                    {link.auto !== false ? " · automático" : ""}
                  </p>
                </div>
                {selectedToken && ready && (
                  <Button size="sm" variant="outline" className="h-6 px-2 text-[10px]" onClick={() => onUse(link)}>
                    atravessar
                  </Button>
                )}
                {isGm && (
                  <>
                    <button
                      type="button"
                      onClick={() => onEdit(link)}
                      className="text-muted-foreground transition-colors hover:text-primary"
                      title="Editar conexão"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(link.id)}
                      className="text-muted-foreground transition-colors hover:text-destructive"
                      title="Remover conexão"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}