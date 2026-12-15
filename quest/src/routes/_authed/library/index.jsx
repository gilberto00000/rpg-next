import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { BookOpen, Library, Plus, Trash2 } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { GENRES, genreByKey } from "@/lib/genres";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState, Field, LoadingBlock } from "@/components/common/Primitives";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export const Route = createFileRoute("/_authed/library/")({
  head: () => ({ meta: [{ title: "Biblioteca — RPG Manager" }] }),
  component: LibraryPage,
});

const TYPES = [
  { value: "classes", singular: "class", label: "Classes" },
  { value: "skills", singular: "skill", label: "Perícias" },
  { value: "abilities", singular: "ability", label: "Habilidades" },
  { value: "conditions", singular: "condition", label: "Condições" },
  { value: "items", singular: "item", label: "Itens" },
  { value: "enemies", singular: "enemy", label: "Inimigos" },
  { value: "scenarios", singular: "scenario", label: "Cenários" },
];

function NewPersonalItem({ onCreated }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", type: "item", description: "", system_key: "generico" });

  const create = useMutation({
    mutationFn: () =>
      base44.entities.ContentItem.create({
        name: form.name.trim(),
        type: form.type,
        description: form.description,
        system_key: form.system_key,
        scope: "personal",
        data: {},
      }),
    onSuccess: () => {
      setOpen(false);
      setForm({ name: "", type: "item", description: "", system_key: "generico" });
      toast.success("Conteúdo salvo no seu acervo.");
      onCreated();
    },
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="gap-2">
          <Plus className="h-4 w-4" /> Novo conteúdo
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Novo conteúdo pessoal</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="Nome">
            <input className="arcane-field" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
          </Field>
          <Field label="Tipo">
            <select className="arcane-field" value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value })}>
              {TYPES.map((item) => (
                <option key={item.singular} value={item.singular}>
                  {item.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Sistema de referência">
            <select className="arcane-field" value={form.system_key} onChange={(event) => setForm({ ...form, system_key: event.target.value })}>
              {GENRES.map((genre) => (
                <option key={genre.key} value={genre.key}>
                  {genre.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Descrição">
            <textarea
              className="arcane-field min-h-[90px]"
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
            />
          </Field>
          <Button className="w-full" disabled={!form.name.trim() || create.isPending} onClick={() => create.mutate()}>
            Salvar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function LibraryPage() {
  const queryClient = useQueryClient();
  const [genreKey, setGenreKey] = useState("fantasia");
  const [type, setType] = useState("classes");

  const { data: systems = [], isLoading } = useQuery({
    queryKey: ["systems", "global"],
    queryFn: () => base44.entities.GameSystem.list({ limit: 50 }),
    select: (data) => (Array.isArray(data) ? data : data?.items || []).filter((item) => item.scope === "global"),
  });

  const { data: personal = [] } = useQuery({
    queryKey: ["content", "personal"],
    queryFn: () => base44.entities.ContentItem.list({ sort: "-created_date", limit: 100 }),
    select: (data) => (Array.isArray(data) ? data : data?.items || []),
  });

  const remove = useMutation({
    mutationFn: (id) => base44.entities.ContentItem.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["content", "personal"] });
      toast.success("Conteúdo removido.");
    },
  });

  const system = systems.find((item) => item.key === genreKey);
  const genre = genreByKey(genreKey);
  const items = system?.rules?.content?.[type] || [];

  if (isLoading) return <LoadingBlock />;

  return (
    <div>
      <PageHeader
        eyebrow="acervo"
        title="Biblioteca"
        description="Conteúdo global pronto para jogar, seu acervo pessoal e tudo o que já foi criado nas suas mesas."
        actions={<NewPersonalItem onCreated={() => queryClient.invalidateQueries({ queryKey: ["content", "personal"] })} />}
      />

      <section className="mb-10">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <h2 className="font-display text-xl text-foreground">Catálogo global</h2>
          <span className="h-px flex-1 bg-border" />
          <select className="arcane-field w-auto text-xs" value={genreKey} onChange={(event) => setGenreKey(event.target.value)}>
            {GENRES.map((item) => (
              <option key={item.key} value={item.key}>
                {item.label}
              </option>
            ))}
          </select>
        </div>

        <div className="mb-3 flex flex-wrap gap-1.5">
          {TYPES.map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => setType(item.value)}
              className={`rounded-lg border px-2.5 py-1 text-xs transition-colors ${
                type === item.value ? "border-primary bg-primary/15 text-primary" : "border-border text-muted-foreground"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {!system ? (
          <div className="panel p-6 text-sm text-muted-foreground">Catálogo global indisponível.</div>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((item) => (
              <div key={item.id} className="panel p-3">
                <div className="flex items-center gap-2">
                  <BookOpen className={`h-3.5 w-3.5 ${genre.tint}`} />
                  <p className="text-sm text-foreground">{item.name}</p>
                </div>
                <p className="mt-1.5 line-clamp-3 text-xs text-muted-foreground">{item.description}</p>
              </div>
            ))}
          </div>
        )}
        <p className="mt-3 text-[11px] text-muted-foreground">
          O conteúdo global é somente leitura. Para personalizar, duplique-o em{" "}
          <span className="text-foreground">Sistemas de regras</span> e edite na sua mesa.
        </p>
      </section>

      <section>
        <div className="mb-3 flex items-center gap-3">
          <h2 className="font-display text-xl text-foreground">Meu acervo</h2>
          <span className="h-px flex-1 bg-border" />
          <span className="font-mono text-[10px] text-muted-foreground">{personal.length}</span>
        </div>
        {personal.length === 0 ? (
          <EmptyState
            icon={Library}
            title="Seu acervo está vazio"
            description="Guarde aqui habilidades, itens e inimigos que você quer reutilizar em várias campanhas."
          />
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {personal.map((item) => (
              <div key={item.id} className="panel flex flex-col p-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm text-foreground">{item.name}</p>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-6 w-6 text-muted-foreground hover:text-destructive"
                    onClick={() => remove.mutate(item.id)}
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
                <p className="mt-1 line-clamp-3 flex-1 text-xs text-muted-foreground">{item.description}</p>
                <p className="mt-2 font-mono text-[10px] uppercase tracking-wider text-primary/70">
                  {item.type} · {genreByKey(item.system_key).label}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}