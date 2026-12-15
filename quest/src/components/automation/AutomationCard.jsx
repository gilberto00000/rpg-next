import { useState } from "react";
import { ChevronDown, Copy, History, Pencil, Play, Power, PowerOff, Trash2 } from "lucide-react";
import { TRIGGERS, describeAction, describeCondition } from "@/lib/automationEngine";
import { Button } from "@/components/ui/button";

export default function AutomationCard({
  automation,
  states,
  onEdit,
  onDuplicate,
  onDelete,
  onToggle,
  onRun,
  running,
}) {
  const [showLog, setShowLog] = useState(false);
  const conditions = automation.conditions || [];
  const actions = automation.actions || [];
  const enabled = automation.enabled !== false;
  const triggerLabel = TRIGGERS.find((item) => item.value === automation.trigger)?.label || automation.trigger;

  return (
    <div className={`panel space-y-3 p-4 ${enabled ? "" : "opacity-70"}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            {triggerLabel}
            {automation.priority ? ` · prioridade ${automation.priority}` : ""}
          </p>
          <p className="mt-1 font-display text-xl text-foreground">{automation.name}</p>
          {automation.description && (
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{automation.description}</p>
          )}
        </div>
        <Button
          size="sm"
          variant={enabled ? "outline" : "ghost"}
          className="gap-1.5 text-[11px]"
          onClick={() => onToggle(automation)}
        >
          {enabled ? <Power className="h-3.5 w-3.5" /> : <PowerOff className="h-3.5 w-3.5" />}
          {enabled ? "ativa" : "inativa"}
        </Button>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <div className="rounded-lg border border-border/70 p-2">
          <p className="eyebrow">
            {conditions.length > 0 ? (automation.match_mode === "any" ? "quando qualquer" : "quando todas") : "sem condições"}
          </p>
          <div className="mt-1 space-y-0.5">
            {conditions.slice(0, 3).map((condition) => (
              <p key={condition.id} className="text-[11px] text-muted-foreground">
                · {describeCondition(condition, states)}
              </p>
            ))}
            {conditions.length > 3 && (
              <p className="text-[10px] text-muted-foreground/70">+{conditions.length - 3} condições</p>
            )}
          </div>
        </div>

        <div className="rounded-lg border border-border/70 p-2">
          <p className="eyebrow">então</p>
          <div className="mt-1 space-y-0.5">
            {actions.slice(0, 3).map((action) => (
              <p key={action.id} className="text-[11px] text-foreground">
                · {describeAction(action, states)}
              </p>
            ))}
            {actions.length > 3 && (
              <p className="text-[10px] text-muted-foreground/70">+{actions.length - 3} ações</p>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
          {automation.run_count || 0} execuções
          {automation.run_limit > 0 ? ` / ${automation.run_limit}` : ""}
          {automation.cooldown_minutes > 0 ? ` · recarga ${automation.cooldown_minutes} min` : ""}
        </span>
        <div className="ml-auto flex flex-wrap gap-1">
          <Button
            size="sm"
            variant="outline"
            className="h-7 gap-1 px-2 text-[11px]"
            disabled={running}
            onClick={() => onRun(automation)}
          >
            <Play className="h-3 w-3" /> {running ? "executando…" : "executar"}
          </Button>
          <Button size="sm" variant="ghost" className="h-7 gap-1 px-2 text-[11px]" onClick={() => onEdit(automation)}>
            <Pencil className="h-3 w-3" /> editar
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 gap-1 px-2 text-[11px]"
            onClick={() => onDuplicate(automation)}
          >
            <Copy className="h-3 w-3" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 gap-1 px-2 text-[11px]"
            onClick={() => setShowLog((current) => !current)}
          >
            <History className="h-3 w-3" />
            <ChevronDown className={`h-3 w-3 transition-transform ${showLog ? "rotate-180" : ""}`} />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-[11px] text-muted-foreground hover:text-destructive"
            onClick={() => onDelete(automation)}
          >
            <Trash2 className="h-3 w-3" />
          </Button>
        </div>
      </div>

      {showLog && (
        <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-border/70 bg-muted/20 p-2">
          {(automation.log || []).length === 0 && (
            <p className="text-[11px] text-muted-foreground">Nenhuma execução registrada ainda.</p>
          )}
          {[...(automation.log || [])].reverse().map((entry, index) => (
            <p key={index} className="text-[11px] text-muted-foreground">
              <span className="font-mono text-[10px] text-primary/70">
                {new Date(entry.at).toLocaleString("pt-BR", {
                  day: "2-digit",
                  month: "2-digit",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>{" "}
              {entry.text}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}