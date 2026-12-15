import {SheetPrint} from "./SheetPrint";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, Copy, Pencil, Send, Trash2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { buildContext, formatModifier } from "@/lib/rulesEngine";
import { equipmentBonuses } from "@/lib/diceTests";
import { recalculate } from "@/lib/characterBuilder";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/common/Primitives";
import { Image } from "@/components/ui/image";
import { ResourceTracker } from "@/components/character/ResourceTracker";
import { TestPanel } from "@/components/character/TestPanel";
import { AbilityPanel } from "@/components/character/AbilityPanel";
import { ConditionsPanel } from "@/components/character/ConditionsPanel";
import { InventoryPanel } from "@/components/character/InventoryPanel";

const STATUS = {
  draft: { label: "rascunho", className: "border-border text-muted-foreground" },
  pending: { label: "aguardando aprovação", className: "border-yellow-500/40 text-yellow-500" },
  approved: { label: "aprovada", className: "border-emerald-500/40 text-emerald-500" },
  archived: { label: "arquivada", className: "border-border text-muted-foreground" },
};

export function CharacterSheet({ character, rules, table, user, isGm, onChanged }) {
  const queryClient = useQueryClient();
  const [editOpen, setEditOpen] = useState(false);
  const [draft, setDraft] = useState({
    name: character.name,
    image_url: character.image_url || "",
    story: character.story || "",
    notes: character.notes || "",
    level: character.level || 1,
    xp: character.xp || 0,
  });

  const mutate = useMutation({
    mutationFn: (patch) => base44.entities.Character.update(character.id, patch),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["character", character.id] });
      queryClient.invalidateQueries({ queryKey: ["characters"] });
      onChanged?.();
    },
    onError: () => toast.error("Não foi possível atualizar a ficha."),
  });

  const bonuses = equipmentBonuses(character);
  const context = buildContext(rules, character.attributes || {}, character.level || 1);
  const defense = (character.defense || 0) + bonuses.defense;
  const status = STATUS[character.status] || STATUS.draft;
  const isOwner = character.created_by_id === user?.id;

  const duplicate = async () => {
    const copy = await base44.entities.Character.create({
      ...character,
      id: undefined,
      name: `${character.name} (cópia)`,
      status: "draft",
      created_by_id: undefined,
      created_date: undefined,
      updated_date: undefined,
    });
    queryClient.invalidateQueries({ queryKey: ["characters"] });
    toast.success("Ficha duplicada.");
    return copy;
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
      <div className="space-y-6">
        <section className="panel overflow-hidden">
          <div className="flex flex-col gap-4 p-5 sm:flex-row">
            <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-border bg-background/60">
              {character.image_url ? (
                <Image src={character.image_url} alt={character.name} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full items-center justify-center font-display text-2xl text-primary/60">
                  {character.name?.slice(0, 2).toUpperCase()}
                </div>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-3xl leading-none text-foreground">{character.name}</h1>
                <span className={`rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider ${status.className}`}>
                  {status.label}
                </span>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                {character.class_name || "Sem classe"} · nível {character.level || 1} · {character.xp || 0} XP
              </p>
              <p className="text-xs text-muted-foreground">
                {character.table_name} · jogador {character.owner_name}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <SheetPrint character={character} defense={defense}/>
                <Dialog open={editOpen} onOpenChange={setEditOpen}>
                  <DialogTrigger asChild>
                    <Button size="sm" variant="outline" className="gap-1.5">
                      <Pencil className="h-3.5 w-3.5" /> editar
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="max-w-lg">
                    <DialogHeader>
                      <DialogTitle className="font-display text-2xl">Editar ficha</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-3">
                      <Field label="Nome">
                        <input className="arcane-field" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
                      </Field>
                      <Field label="Retrato (link)">
                        <input className="arcane-field" value={draft.image_url} onChange={(event) => setDraft({ ...draft, image_url: event.target.value })} />
                      </Field>
                      <div className="grid grid-cols-2 gap-3">
                        <Field label="Nível">
                          <input
                            type="number"
                            min={1}
                            max={20}
                            className="arcane-field"
                            value={draft.level}
                            onChange={(event) => setDraft({ ...draft, level: Number(event.target.value) })}
                          />
                        </Field>
                        <Field label="Experiência">
                          <input
                            type="number"
                            min={0}
                            className="arcane-field"
                            value={draft.xp}
                            onChange={(event) => setDraft({ ...draft, xp: Number(event.target.value) })}
                          />
                        </Field>
                      </div>
                      <Field label="História">
                        <textarea
                          className="arcane-field min-h-[100px]"
                          value={draft.story}
                          onChange={(event) => setDraft({ ...draft, story: event.target.value })}
                        />
                      </Field>
                      <Field label="Anotações">
                        <textarea
                          className="arcane-field min-h-[80px]"
                          value={draft.notes}
                          onChange={(event) => setDraft({ ...draft, notes: event.target.value })}
                        />
                      </Field>
                      <Button
                        className="w-full"
                        onClick={() => {
                          const next = recalculate({ ...character, ...draft }, rules);
                          mutate.mutate({ ...draft, resources: next.resources, defense: next.defense });
                          setEditOpen(false);
                          toast.success("Ficha atualizada.");
                        }}
                      >
                        Salvar alterações
                      </Button>
                    </div>
                  </DialogContent>
                </Dialog>

                {character.status !== "pending" && (
                  <Button size="sm" variant="outline" className="gap-1.5" onClick={() => mutate.mutate({ status: "pending" })}>
                    <Send className="h-3.5 w-3.5" /> enviar ao mestre
                  </Button>
                )}
                {isGm && character.status === "pending" && (
                  <Button size="sm" className="gap-1.5" onClick={() => mutate.mutate({ status: "approved" })}>
                    <Check className="h-3.5 w-3.5" /> aprovar
                  </Button>
                )}
                {isOwner && (
                  <Button size="sm" variant="ghost" className="gap-1.5" onClick={duplicate}>
                    <Copy className="h-3.5 w-3.5" /> duplicar
                  </Button>
                )}
                {isOwner && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="gap-1.5 text-muted-foreground hover:text-destructive"
                    onClick={() => mutate.mutate({ archived: true, status: "archived" })}
                  >
                    <Trash2 className="h-3.5 w-3.5" /> arquivar
                  </Button>
                )}
              </div>
            </div>
          </div>
        </section>

        <section className="panel p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-xl text-foreground">Recursos</h2>
            <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              defesa {defense}
              {bonuses.defense ? ` (${formatModifier(bonuses.defense)} equip.)` : ""}
            </span>
          </div>
          <ResourceTracker
            rules={rules}
            resources={character.resources}
            onChange={(key, value) => mutate.mutate({ resources: { ...character.resources, [key]: value } })}
          />
        </section>

        <section className="panel p-5">
          <h2 className="mb-3 font-display text-xl text-foreground">Atributos</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {(rules?.attributes || []).map((attribute) => (
              <div key={attribute.key} className="rounded-xl border border-border/70 px-3 py-2">
                <p className="text-[11px] text-muted-foreground">{attribute.label}</p>
                <p className="font-display text-xl text-foreground">
                  {character.attributes?.[attribute.key] ?? "—"}
                  <span className="ml-1.5 font-mono text-[11px] text-primary">
                    {formatModifier(context[`${attribute.key}_MOD`] ?? 0)}
                  </span>
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="panel p-5">
          <h2 className="mb-3 font-display text-xl text-foreground">Habilidades</h2>
          <AbilityPanel
            character={character}
            rules={rules}
            table={table}
            user={user}
            onUpdate={(patch) => mutate.mutate(patch)}
          />
        </section>

        <section className="panel p-5">
          <h2 className="mb-3 font-display text-xl text-foreground">Inventário</h2>
          <InventoryPanel character={character} rules={rules} onUpdate={(patch) => mutate.mutate(patch)} />
        </section>
      </div>

      <aside className="space-y-6">
        <section className="panel p-5">
          <h2 className="mb-3 font-display text-xl text-foreground">Testes</h2>
          <TestPanel
            character={character}
            rules={rules}
            table={table}
            user={user}
            bonus={bonuses.tests}
            onRolled={() => queryClient.invalidateQueries({ queryKey: ["rolls"] })}
          />
        </section>

        <section className="panel p-5">
          <h2 className="mb-3 font-display text-xl text-foreground">Condições</h2>
          <ConditionsPanel character={character} rules={rules} onUpdate={(patch) => mutate.mutate(patch)} />
        </section>

        <section className="panel p-5">
          <h2 className="mb-2 font-display text-xl text-foreground">História</h2>
          <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
            {character.story || "Ainda sem história registrada."}
          </p>
          {character.notes && (
            <>
              <p className="eyebrow mt-4">anotações</p>
              <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">{character.notes}</p>
            </>
          )}
        </section>
      </aside>
    </div>
  );
}