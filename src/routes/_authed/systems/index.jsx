import {SYSTEM_SEED} from "@/lib/systemSeed";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { Copy, Trash2, Wand2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { GENRES, genreByKey } from "@/lib/genres";
import { PageHeader } from "@/components/common/PageHeader";
import { LoadingBlock } from "@/components/common/Primitives";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authed/systems/")({
  head: () => ({ meta: [{ title: "Sistemas de regras — RPG Manager" }] }),
  component: SystemsPage,
});

function SystemsPage() {
  const queryClient = useQueryClient();

  const { data: systems = [], isLoading } = useQuery({
    queryKey: ["systems", "all"],
    queryFn: () => base44.entities.GameSystem.list({ sort: "-created_date", limit: 100 }),
    select: (data) => (Array.isArray(data) ? data : data?.items || []),
  });

  const duplicate = useMutation({
    mutationFn: (system) =>
      base44.entities.GameSystem.create({
        key: `${system.key}-${Math.random().toString(36).slice(2, 6)}`,
        name: `${system.name} (minha versão)`,
        tagline: system.tagline,
        description: system.description,
        genre: system.genre,
        scope: "personal",
        resolution: system.resolution,
        rules: system.rules,
        parent_key: system.key,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["systems"] });
      toast.success("Sistema duplicado para o seu acervo.");
    },
  });

  const remove = useMutation({
    mutationFn: (id) => base44.entities.GameSystem.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["systems"] });
      toast.success("Sistema removido.");
    },
  });

  if (isLoading) return <LoadingBlock />;

  const globals = SYSTEM_SEED.map(seed=>systems.find(system=>system.scope==="global"&&system.key===seed.key)||seed);
  const personal = systems.filter((system) => system.scope !== "global");

  const renderCard = (system, isGlobal) => {
    const genre = genreByKey(system.genre);
    const Icon = genre.icon;
    const content = system.rules?.content || {};
    return (
      <div key={system.id} className="panel flex flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <span className={`flex h-9 w-9 items-center justify-center rounded-lg border border-border/70 bg-background/50 ${genre.tint}`}>
            <Icon className="h-4 w-4" />
          </span>
          <span className="rounded-full border border-border/70 px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
            {isGlobal ? "global" : "pessoal"}
          </span>
        </div>
        <p className="mt-3 font-display text-xl leading-tight text-foreground">{system.name}</p>
        <p className="text-[11px] text-muted-foreground">{system.tagline}</p>
        <p className="mt-2 line-clamp-3 flex-1 text-xs leading-relaxed text-muted-foreground">{system.description}</p>
        <div className="mt-3 grid grid-cols-3 gap-1 border-t border-border/60 pt-2 text-center">
          {[
            ["classes", content.classes?.length || 0],
            ["perícias", content.skills?.length || 0],
            ["habilidades", content.abilities?.length || 0],
          ].map(([label, count]) => (
            <div key={label}>
              <p className="font-mono text-sm text-foreground">{count}</p>
              <p className="text-[9px] uppercase tracking-wider text-muted-foreground">{label}</p>
            </div>
          ))}
        </div>
        <p className="mt-2 font-mono text-[10px] uppercase tracking-wider text-primary/70">{system.resolution}</p>
        <div className="mt-3 flex gap-2">
          {isGlobal ? (
            <Button size="sm" variant="outline" className="w-full gap-1.5" onClick={() => duplicate.mutate(system)}>
              <Copy className="h-3.5 w-3.5" /> duplicar
            </Button>
          ) : (
            <Button
              size="sm"
              variant="ghost"
              className="w-full gap-1.5 text-muted-foreground hover:text-destructive"
              onClick={() => remove.mutate(system.id)}
            >
              <Trash2 className="h-3.5 w-3.5" /> excluir
            </Button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div>
      <PageHeader
        eyebrow="motor de regras"
        title="Sistemas de regras"
        description="Os oito modelos globais do primeiro lançamento. Duplique qualquer um para personalizar atributos, fórmulas e conteúdo."
      />

      <section className="mb-9">
        <div className="mb-3 flex items-center gap-3">
          <h2 className="font-display text-xl text-foreground">Modelos globais</h2>
          <span className="h-px flex-1 bg-border" />
          <span className="font-mono text-[10px] text-muted-foreground">{globals.length}/8</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {globals.map((system) => renderCard(system, true))}
        </div>
      </section>

      <section>
        <div className="mb-3 flex items-center gap-3">
          <h2 className="font-display text-xl text-foreground">Meus sistemas</h2>
          <span className="h-px flex-1 bg-border" />
          <span className="font-mono text-[10px] text-muted-foreground">{personal.length}</span>
        </div>
        {personal.length === 0 ? (
          <div className="panel flex items-center gap-3 p-5 text-sm text-muted-foreground">
            <Wand2 className="h-4 w-4 text-primary/70" />
            Duplique um modelo global para começar o seu próprio conjunto de regras.
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {personal.map((system) => renderCard(system, false))}
          </div>
        )}
        <p className="mt-4 text-[11px] text-muted-foreground">
          Gêneros disponíveis: {GENRES.map((genre) => genre.label).join(" · ")}.
        </p>
      </section>
    </div>
  );
}