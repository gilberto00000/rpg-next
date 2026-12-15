import { useState } from "react";
import { DoorClosed, DoorOpen } from "lucide-react";
import { WALL_TYPES, isDoor } from "@/lib/vttLight";
import { Button } from "@/components/ui/button";

export default function DoorsPanel({ walls, onToggle }) {
  const [busy, setBusy] = useState(null);
  const doors = (walls || []).filter(isDoor);
  if (doors.length === 0) return null;

  const toggle = async (door) => {
    setBusy(door.id);
    try {
      await onToggle(door);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="panel space-y-2 p-4">
      <p className="eyebrow">portas</p>
      {doors.map((door) => {
        const label = WALL_TYPES.find((item) => item.value === door.type)?.label || "Porta";
        return (
          <div key={door.id} className="flex items-center gap-2 rounded-lg border border-border/70 px-2 py-1.5">
            {door.open ? (
              <DoorOpen className="h-3.5 w-3.5 shrink-0 text-primary" />
            ) : (
              <DoorClosed className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            )}
            <span className="min-w-0 flex-1 truncate text-[11px] text-foreground">{label}</span>
            <span className="font-mono text-[10px] text-muted-foreground">{door.open ? "aberta" : "fechada"}</span>
            <Button
              size="sm"
              variant="outline"
              className="h-6 px-2 text-[10px]"
              disabled={busy === door.id}
              onClick={() => toggle(door)}
            >
              {door.open ? "fechar" : "abrir"}
            </Button>
          </div>
        );
      })}
      <p className="text-[10px] leading-relaxed text-muted-foreground">
        Abrir recalcula a visão de todos. O servidor valida permissão e distância do seu token.
      </p>
    </div>
  );
}