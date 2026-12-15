import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Archive, Check, Copy, ImagePlus, Plus, Trash2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { memberIdsOf } from "@/hooks/useTableData";
import { GRID_TYPES, MAP_UNITS, gridLabel } from "@/lib/vtt";
import { Button } from "@/components/ui/button";
import { Image } from "@/components/ui/image";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field } from "@/components/common/Primitives";

const BLANK = {
  id: "",
  name: "",
  scenario_name: "",
  image_url: "",
  grid_type: "square",
  cols: 24,
  rows: 16,
  cell_size: 64,
  scale_value: 1.5,
  scale_unit: "m",
  fog_enabled: false,
  player_move: true,
};

export default function MapManagerDialog({ open, onOpenChange, table, maps, activeId, onActivate }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState(BLANK);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["maps", table.id] });
  const patch = (values) => setForm((current) => ({ ...current, ...values }));

  const startNew = () => setForm({ ...BLANK });

  const startEdit = (map) =>
    setForm({
      id: map.id,
      name: map.name || "",
      scenario_name: map.scenario_name || "",
      image_url: map.image_url || "",
      grid_type: map.grid_type || "square",
      cols: map.cols || 24,
      rows: map.rows || 16,
      cell_size: map.cell_size || 64,
      scale_value: map.scale_value || 1.5,
      scale_unit: map.scale_unit || "m",
      fog_enabled: !!map.fog_enabled,
      player_move: map.player_move !== false,
    });

  const upload = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadPublicFile({ file });
      patch({ image_url: file_url });
      toast.success("Imagem do mapa enviada.");
    } catch (error) {
      toast.error("Não foi possível enviar a imagem.");
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    if (!form.name.trim()) {
      toast.error("Dê um nome ao mapa.");
      return;
    }
    setSaving(true);
    const payload = {
      name: form.name.trim(),
      scenario_name: form.scenario_name.trim(),
      image_url: form.image_url,
      grid_type: form.grid_type,
      cols: Number(form.cols) || 24,
      rows: Number(form.rows) || 16,
      cell_size: Number(form.cell_size) || 64,
      scale_value: Number(form.scale_value) || 1,
      scale_unit: form.scale_unit || "m",
      fog_enabled: !!form.fog_enabled,
      player_move: !!form.player_move,
    };
    try {
      if (form.id) {
        await base44.entities.BattleMap.update(form.id, payload);
        toast.success("Mapa atualizado.");
      } else {
        const created = await base44.entities.BattleMap.create({
          ...payload,
          table_id: table.id,
          table_name: table.name,
          gm_id: table.created_by_id,
          member_ids: memberIdsOf(table),
          tokens: [],
          drawings: [],
          fog_shapes: [],
          walls: [],
          lights: [],
          vision: { enabled: false, range: 8, type: "normal" },
          explored: [],
          layers: { background: true, drawings: true, tokens: true, fog: true },
          notes: "",
          archived: false,
        });
        await onActivate(created.id);
        toast.success("Mapa criado.");
      }
      refresh();
      setForm(BLANK);
    } catch (error) {
      toast.error("Não foi possível salvar o mapa.");
    } finally {
      setSaving(false);
    }
  };

  const duplicate = async (map) => {
    const created = await base44.entities.BattleMap.create({
      table_id: table.id,
      table_name: table.name,
      gm_id: table.created_by_id,
      member_ids: memberIdsOf(table),
      name: `${map.name} (cópia)`,
      scenario_name: map.scenario_name || "",
      image_url: map.image_url || "",
      grid_type: map.grid_type || "square",
      cols: map.cols || 24,
      rows: map.rows || 16,
      cell_size: map.cell_size || 64,
      scale_value: map.scale_value || 1.5,
      scale_unit: map.scale_unit || "m",
      fog_enabled: !!map.fog_enabled,
      player_move: map.player_move !== false,
      tokens: map.tokens || [],
      drawings: map.drawings || [],
      fog_shapes: map.fog_shapes || [],
      walls: map.walls || [],
      lights: map.lights || [],
      vision: map.vision || { enabled: false, range: 8, type: "normal" },
      explored: map.explored || [],
      layers: map.layers || { background: true, drawings: true, tokens: true, fog: true },
      notes: map.notes || "",
      archived: false,
    });
    refresh();
    toast.success("Mapa duplicado.");
    return created;
  };

  const archive = async (map) => {
    await base44.entities.BattleMap.update(map.id, { archived: !map.archived });
    refresh();
  };

  const remove = async (map) => {
    await base44.entities.BattleMap.delete(map.id);
    refresh();
    toast.success("Mapa removido.");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Mapas da campanha</DialogTitle>
          <DialogDescription>
            Importe imagens, configure a grade e a escala de distância, e alterne entre mapas durante a sessão.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-5 md:grid-cols-[1fr_1fr]">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="eyebrow">seus mapas</p>
              <Button size="sm" variant="outline" className="gap-1.5" onClick={startNew}>
                <Plus className="h-3.5 w-3.5" /> Novo
              </Button>
            </div>
            {maps.length === 0 && (
              <p className="rounded-lg border border-dashed border-border p-4 text-xs text-muted-foreground">
                Nenhum mapa ainda. Crie o primeiro ao lado.
              </p>
            )}
            <div className="space-y-1.5">
              {maps.map((map) => (
                <div
                  key={map.id}
                  className={`rounded-xl border p-2.5 ${
                    map.id === activeId ? "border-primary/60 bg-primary/5" : "border-border/70"
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {map.image_url ? (
                      <Image src={map.image_url} alt="" className="h-10 w-14 shrink-0 rounded-md object-cover" />
                    ) : (
                      <div className="h-10 w-14 shrink-0 rounded-md border border-border/70 bg-muted/40" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-foreground">{map.name}</p>
                      <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                        {gridLabel(map)} · {map.cols}×{map.rows} · {map.scale_value}
                        {map.scale_unit}
                        {map.archived ? " · arquivado" : ""}
                      </p>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1">
                    <Button
                      size="sm"
                      variant={map.id === activeId ? "default" : "outline"}
                      className="h-6 gap-1 px-2 text-[10px]"
                      onClick={() => onActivate(map.id)}
                    >
                      <Check className="h-3 w-3" /> {map.id === activeId ? "Em uso" : "Usar"}
                    </Button>
                    <Button size="sm" variant="outline" className="h-6 px-2 text-[10px]" onClick={() => startEdit(map)}>
                      editar
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-6 gap-1 px-2 text-[10px]"
                      onClick={() => duplicate(map)}
                    >
                      <Copy className="h-3 w-3" /> duplicar
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-6 gap-1 px-2 text-[10px]"
                      onClick={() => archive(map)}
                    >
                      <Archive className="h-3 w-3" /> {map.archived ? "restaurar" : "arquivar"}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-2 text-[10px] text-muted-foreground hover:text-destructive"
                      onClick={() => remove(map)}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-border/70 p-3">
            <p className="eyebrow">{form.id ? "editar mapa" : "novo mapa"}</p>

            <Field label="Nome">
              <input
                className="arcane-field"
                value={form.name}
                onChange={(event) => patch({ name: event.target.value })}
                placeholder="Cripta sob a capela"
              />
            </Field>

            <Field label="Cenário vinculado" hint="Opcional — aparece na aba Cenários da campanha.">
              <input
                className="arcane-field"
                value={form.scenario_name}
                onChange={(event) => patch({ scenario_name: event.target.value })}
                placeholder="Nome do cenário"
              />
            </Field>

            <Field label="Imagem de fundo" hint="A imagem fica em armazenamento público — qualquer pessoa com o link pode abri-la.">
              <div className="flex items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs text-muted-foreground hover:text-foreground">
                  <ImagePlus className="h-3.5 w-3.5" />
                  {uploading ? "enviando…" : "enviar imagem"}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(event) => upload(event.target.files?.[0])}
                  />
                </label>
                {form.image_url && (
                  <button
                    type="button"
                    className="text-[11px] text-muted-foreground hover:text-destructive"
                    onClick={() => patch({ image_url: "" })}
                  >
                    remover
                  </button>
                )}
              </div>
            </Field>

            <div className="grid grid-cols-2 gap-2">
              <Field label="Grade">
                <select
                  className="arcane-field"
                  value={form.grid_type}
                  onChange={(event) => patch({ grid_type: event.target.value })}
                >
                  {GRID_TYPES.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Célula (px)">
                <input
                  type="number"
                  min="16"
                  max="200"
                  className="arcane-field"
                  value={form.cell_size}
                  onChange={(event) => patch({ cell_size: event.target.value })}
                />
              </Field>
              <Field label="Colunas">
                <input
                  type="number"
                  min="1"
                  max="200"
                  className="arcane-field"
                  value={form.cols}
                  onChange={(event) => patch({ cols: event.target.value })}
                />
              </Field>
              <Field label="Linhas">
                <input
                  type="number"
                  min="1"
                  max="200"
                  className="arcane-field"
                  value={form.rows}
                  onChange={(event) => patch({ rows: event.target.value })}
                />
              </Field>
              <Field label="1 célula vale">
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  className="arcane-field"
                  value={form.scale_value}
                  onChange={(event) => patch({ scale_value: event.target.value })}
                />
              </Field>
              <Field label="Unidade">
                <select
                  className="arcane-field"
                  value={form.scale_unit}
                  onChange={(event) => patch({ scale_unit: event.target.value })}
                >
                  {MAP_UNITS.map((unit) => (
                    <option key={unit} value={unit}>
                      {unit}
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={form.fog_enabled}
                onChange={(event) => patch({ fog_enabled: event.target.checked })}
              />
              Começar com névoa de guerra ativa
            </label>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={form.player_move}
                onChange={(event) => patch({ player_move: event.target.checked })}
              />
              Permitir que jogadores movam seus tokens
            </label>

            <div className="flex gap-2">
              <Button className="flex-1" onClick={save} disabled={saving || uploading}>
                {saving ? "salvando…" : form.id ? "Salvar alterações" : "Criar mapa"}
              </Button>
              {form.id && (
                <Button variant="outline" onClick={startNew}>
                  novo
                </Button>
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}