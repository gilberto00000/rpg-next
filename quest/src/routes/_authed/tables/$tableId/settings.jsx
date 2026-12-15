import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Archive, RefreshCw, Save, Trash2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { isGm, useTable } from "@/hooks/useTableData";
import { GENRES } from "@/lib/genres";
import { LoadingBlock } from "@/components/common/Primitives";
import { Field } from "@/components/common/Primitives";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authed/tables/$tableId/settings")({
  component: TableSettingsPage,
});

function TableSettingsPage() {
  const { tableId } = Route.useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: table, isLoading } = useTable(tableId);
  const [form, setForm] = useState(null);

  useEffect(() => {
    if (table && !form) {
      setForm({
        name: table.name,
        description: table.description || "",
        cover_url: table.cover_url || "",
        genre: table.genre,
      });
    }
  }, [table, form]);

  const save = useMutation({
    mutationFn: () => base44.entities.GameTable.update(tableId, form),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["table", tableId] });
      queryClient.invalidateQueries({ queryKey: ["tables"] });
      toast.success("Mesa atualizada.");
    },
  });

  const archive = useMutation({
    mutationFn: () => base44.entities.GameTable.update(tableId, { archived: !table.archived }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tables"] });
      toast.success("Situação da mesa atualizada.");
    },
  });

  const regenerate = useMutation({
    mutationFn: async () => {
      const code = Math.random().toString(36).slice(2, 8).toUpperCase();
      await base44.entities.GameTable.update(tableId, { invite_code: code });
      return code;
    },
    onSuccess: (code) => {
      queryClient.invalidateQueries({ queryKey: ["table", tableId] });
      toast.success(`Novo código: ${code}`);
    },
  });

  const remove = useMutation({
    mutationFn: () => base44.entities.GameTable.delete(tableId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tables"] });
      toast.success("Mesa excluída.");
      navigate({ to: "/tables" });
    },
  });

  if (isLoading || !table || !form) return <LoadingBlock />;

  if (!isGm(table, user?.id)) {
    return (
      <div className="panel p-8 text-center text-sm text-muted-foreground">
        Apenas o mestre pode alterar as configurações desta mesa.
      </div>
    );
  }

  return (
    <div className="max-w-2xl space-y-5">
      <section className="panel space-y-3 p-5">
        <p className="eyebrow">identidade da mesa</p>
        <Field label="Nome">
          <input className="arcane-field" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
        </Field>
        <Field label="Descrição">
          <textarea
            className="arcane-field min-h-[90px]"
            value={form.description}
            onChange={(event) => setForm({ ...form, description: event.target.value })}
          />
        </Field>
        <Field label="Imagem de capa (link)">
          <input className="arcane-field" value={form.cover_url} onChange={(event) => setForm({ ...form, cover_url: event.target.value })} />
        </Field>
        <Field label="Gênero" hint="Alterar o gênero não reescreve as regras já configuradas.">
          <select className="arcane-field" value={form.genre} onChange={(event) => setForm({ ...form, genre: event.target.value })}>
            {GENRES.map((genre) => (
              <option key={genre.key} value={genre.key}>
                {genre.label}
              </option>
            ))}
          </select>
        </Field>
        <Button className="gap-2" onClick={() => save.mutate()} disabled={save.isPending}>
          <Save className="h-4 w-4" /> Salvar
        </Button>
      </section>

      <section className="panel space-y-3 p-5">
        <p className="eyebrow">convite</p>
        <div className="flex items-center gap-3">
          <span className="rounded-lg border border-primary/30 bg-primary/10 px-3 py-1.5 font-mono text-sm tracking-[0.3em] text-primary">
            {table.invite_code}
          </span>
          <Button variant="outline" className="gap-2" onClick={() => regenerate.mutate()}>
            <RefreshCw className="h-4 w-4" /> gerar novo código
          </Button>
        </div>
        <p className="text-[11px] text-muted-foreground">
          O código antigo deixa de funcionar imediatamente após a troca.
        </p>
      </section>

      <section className="panel space-y-3 border-destructive/30 p-5">
        <p className="eyebrow text-destructive">zona de risco</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="gap-2" onClick={() => archive.mutate()}>
            <Archive className="h-4 w-4" /> {table.archived ? "reativar mesa" : "arquivar mesa"}
          </Button>
          <Button
            variant="destructive"
            className="gap-2"
            onClick={() => {
              if (window.confirm("Excluir esta mesa? Fichas e registros continuam no banco, mas a campanha deixa de existir.")) {
                remove.mutate();
              }
            }}
          >
            <Trash2 className="h-4 w-4" /> excluir mesa
          </Button>
        </div>
      </section>
    </div>
  );
}