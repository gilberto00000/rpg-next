import { useEffect, useState } from "react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { memberIdsOf } from "@/hooks/useTableData";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/common/Primitives";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const BLANK = {
  id: "",
  kind: "clock",
  name: "",
  description: "",
  category: "",
  segments: 6,
  progress: 0,
  value: "",
  visibility: "players",
};

export default function StateDialog({ open, onOpenChange, state, table, onSaved }) {
  const [form, setForm] = useState(BLANK);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(
      state
        ? {
            id: state.id,
            kind: state.kind || "clock",
            name: state.name || "",
            description: state.description || "",
            category: state.category || "",
            segments: state.segments || 6,
            progress: state.progress || 0,
            value: state.value || "",
            visibility: state.visibility || "players",
          }
        : BLANK,
    );
  }, [open, state]);

  const patch = (values) => setForm((current) => ({ ...current, ...values }));

  const save = async () => {
    if (!form.name.trim()) {
      toast.error("Dê um nome ao relógio ou estado.");
      return;
    }
    setSaving(true);
    const payload = {
      kind: form.kind,
      name: form.name.trim(),
      description: form.description.trim(),
      category: form.category.trim(),
      segments: Math.max(1, Number(form.segments) || 6),
      progress: Math.max(0, Number(form.progress) || 0),
      value: form.value.trim(),
      visibility: form.visibility,
    };
    try {
      if (form.id) {
        await base44.entities.NarrativeState.update(form.id, payload);
      } else {
        await base44.entities.NarrativeState.create({
          ...payload,
          history: [],
          table_id: table.id,
          gm_id: table.created_by_id,
          member_ids: memberIdsOf(table),
          archived: false,
        });
      }
      toast.success(form.id ? "Atualizado." : "Criado.");
      onSaved?.();
      onOpenChange(false);
    } catch (error) {
      toast.error("Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">
            {form.id ? "Editar" : "Novo"} relógio ou estado
          </DialogTitle>
          <DialogDescription>
            Relógios avançam em segmentos; estados do mundo guardam valores como “rei derrotado”.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <Field label="Tipo">
            <select className="arcane-field" value={form.kind} onChange={(event) => patch({ kind: event.target.value })}>
              <option value="clock">Relógio narrativo</option>
              <option value="flag">Estado do mundo</option>
            </select>
          </Field>

          <Field label="Nome">
            <input
              className="arcane-field"
              value={form.name}
              onChange={(event) => patch({ name: event.target.value })}
              placeholder={form.kind === "clock" ? "Ritual sobrenatural" : "Cidade destruída"}
            />
          </Field>

          <Field label="Descrição">
            <textarea
              className="arcane-field min-h-[70px] text-xs"
              value={form.description}
              onChange={(event) => patch({ description: event.target.value })}
              placeholder="O que este indicador representa na campanha."
            />
          </Field>

          <div className="grid grid-cols-2 gap-2">
            <Field label="Categoria">
              <input
                className="arcane-field"
                value={form.category}
                onChange={(event) => patch({ category: event.target.value })}
                placeholder="ameaça, política…"
              />
            </Field>
            <Field label="Visibilidade">
              <select
                className="arcane-field"
                value={form.visibility}
                onChange={(event) => patch({ visibility: event.target.value })}
              >
                <option value="players">Jogadores</option>
                <option value="gm">Só o mestre</option>
              </select>
            </Field>
          </div>

          {form.kind === "clock" ? (
            <div className="grid grid-cols-2 gap-2">
              <Field label="Segmentos">
                <input
                  type="number"
                  min="1"
                  max="12"
                  className="arcane-field"
                  value={form.segments}
                  onChange={(event) => patch({ segments: event.target.value })}
                />
              </Field>
              <Field label="Progresso">
                <input
                  type="number"
                  min="0"
                  className="arcane-field"
                  value={form.progress}
                  onChange={(event) => patch({ progress: event.target.value })}
                />
              </Field>
            </div>
          ) : (
            <Field label="Valor" hint="Usado como condição em automações — ex.: aberto, fechado, sim, não.">
              <input
                className="arcane-field"
                value={form.value}
                onChange={(event) => patch({ value: event.target.value })}
                placeholder="aberto"
              />
            </Field>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              cancelar
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving ? "salvando…" : "salvar"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}