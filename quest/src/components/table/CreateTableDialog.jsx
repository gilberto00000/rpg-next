import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Dices, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { GENRES } from "@/lib/genres";
import { systemByKey } from "@/lib/systemSeed";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/common/Primitives";

export function CreateTableDialog({ trigger }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", description: "", genre: "fantasia", cover_url: "" });

  const mutation = useMutation({
    mutationFn: async () => {
      const seed = systemByKey(form.genre);
      const code = Math.random().toString(36).slice(2, 8).toUpperCase();
      return base44.entities.GameTable.create({
        name: form.name.trim(),
        description: form.description.trim(),
        cover_url: form.cover_url.trim(),
        genre: form.genre,
        system_name: seed.name,
        rules: seed.rules,
        invite_code: code,
        members: [],
        member_info: [],
        gm_name: user?.full_name || user?.email || "Mestre",
        archived: false,
        current_scenario: "",
      });
    },
    onSuccess: (table) => {
      queryClient.invalidateQueries({ queryKey: ["tables"] });
      setOpen(false);
      toast.success("Mesa criada. Convide seus jogadores!");
      navigate({ to: "/tables/$tableId", params: { tableId: table.id } });
    },
    onError: () => toast.error("Não foi possível criar a mesa."),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Nova mesa</DialogTitle>
          <DialogDescription>
            Escolha um gênero — o sistema já vem com classes, perícias, habilidades e itens prontos.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!form.name.trim()) {
              toast.error("Dê um nome à sua mesa.");
              return;
            }
            mutation.mutate();
          }}
        >
          <Field label="Nome da mesa">
            <input
              className="arcane-field"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              placeholder="A Coroa de Cinzas"
              maxLength={80}
            />
          </Field>
          <Field label="Descrição" hint="Uma frase que situe os jogadores no tom da campanha.">
            <textarea
              className="arcane-field min-h-[76px] resize-y"
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
              placeholder="Uma fantasia sombria sobre reis mortos e pactos antigos."
              maxLength={400}
            />
          </Field>
          <Field label="Imagem de capa (link)" hint="Opcional — você pode colar o endereço de uma arte.">
            <input
              className="arcane-field"
              value={form.cover_url}
              onChange={(event) => setForm({ ...form, cover_url: event.target.value })}
              placeholder="https://…"
            />
          </Field>
          <div>
            <span className="mb-2 block text-xs font-medium text-muted-foreground">Gênero e sistema</span>
            <div className="grid max-h-[240px] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
              {GENRES.map((genre) => {
                const Icon = genre.icon;
                const active = form.genre === genre.key;
                return (
                  <button
                    key={genre.key}
                    type="button"
                    onClick={() => setForm({ ...form, genre: genre.key })}
                    className={`flex items-start gap-2 rounded-xl border p-2.5 text-left transition-colors ${
                      active ? "border-primary/60 bg-primary/10" : "border-border hover:border-primary/40"
                    }`}
                  >
                    <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${genre.tint}`} />
                    <span>
                      <span className="block text-xs font-medium text-foreground">{genre.label}</span>
                      <span className="block text-[11px] text-muted-foreground">{genre.resolution}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          <Button type="submit" className="w-full" disabled={mutation.isPending}>
            {mutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Dices className="mr-2 h-4 w-4" />}
            Criar mesa
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}