import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Copy, LogOut, UserCheck, UserX } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { isGm, useTable, useTableCharacters } from "@/hooks/useTableData";
import { LoadingBlock } from "@/components/common/Primitives";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authed/tables/$tableId/players")({
  component: PlayersPage,
});

function PlayersPage() {
  const { tableId } = Route.useParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: table, isLoading } = useTable(tableId);
  const { data: characters = [] } = useTableCharacters(tableId);

  const gm = isGm(table, user?.id);
  const info = table?.member_info || [];

  const updateTable = useMutation({
    mutationFn: (patch) => base44.entities.GameTable.update(tableId, patch),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["table", tableId] });
      queryClient.invalidateQueries({ queryKey: ["tables"] });
    },
  });

  const removeMember = (memberId) => {
    updateTable.mutate(
      {
        members: (table.members || []).filter((id) => id !== memberId),
        member_info: info.filter((member) => member.user_id !== memberId),
      },
      { onSuccess: () => toast.success("Participante removido da mesa.") },
    );
  };

  const reviewCharacter = (character, status) =>
    base44.entities.Character.update(character.id, { status }).then(() => {
      queryClient.invalidateQueries({ queryKey: ["characters"] });
      toast.success(status === "approved" ? "Ficha aprovada." : "Ficha devolvida para ajustes.");
    });

  if (isLoading || !table) return <LoadingBlock />;

  const pending = characters.filter((character) => character.status === "pending");
  const inviteLink = typeof window !== "undefined" ? `${window.location.origin}/tables?code=${table.invite_code}` : "";

  return (
    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      <section className="space-y-4">
        <h2 className="font-display text-xl text-foreground">Participantes</h2>
        <div className="panel divide-y divide-border/60">
          <div className="flex items-center justify-between gap-3 p-4">
            <div>
              <p className="text-sm text-foreground">{table.gm_name || "Mestre"}</p>
              <p className="text-xs text-muted-foreground">Mestre · conduz a campanha</p>
            </div>
            <span className="rounded-full border border-primary/40 px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider text-primary">
              mestre
            </span>
          </div>
          {info.length === 0 && <p className="p-4 text-sm text-muted-foreground">Nenhum jogador entrou ainda.</p>}
          {info.map((member) => (
            <div key={member.user_id} className="flex items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="truncate text-sm text-foreground">{member.name}</p>
                <p className="truncate text-xs text-muted-foreground">{member.email}</p>
              </div>
              {gm && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="gap-1.5 text-muted-foreground hover:text-destructive"
                  onClick={() => removeMember(member.user_id)}
                >
                  <LogOut className="h-3.5 w-3.5" /> remover
                </Button>
              )}
            </div>
          ))}
        </div>
      </section>

      <aside className="space-y-4">
        <div className="panel p-5">
          <p className="eyebrow">convite</p>
          <p className="mt-3 font-mono text-2xl tracking-[0.3em] text-primary">{table.invite_code}</p>
          <p className="mt-2 text-xs text-muted-foreground">
            Compartilhe o código ou o link abaixo. Quem entrar passa a ver a mesa imediatamente.
          </p>
          <div className="mt-3 flex gap-2">
            <input readOnly value={inviteLink} className="arcane-field truncate text-xs" />
            <Button
              variant="outline"
              size="icon"
              onClick={() => {
                navigator.clipboard?.writeText(inviteLink);
                toast.success("Link copiado.");
              }}
            >
              <Copy className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {gm && (
          <div className="panel p-5">
            <p className="eyebrow">fichas aguardando aprovação</p>
            {pending.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">Nenhuma ficha pendente.</p>
            ) : (
              <div className="mt-3 space-y-3">
                {pending.map((character) => (
                  <div key={character.id} className="rounded-xl border border-border/70 p-3">
                    <p className="text-sm text-foreground">{character.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {character.class_name} · enviada por {character.owner_name}
                    </p>
                    <div className="mt-2 flex gap-2">
                      <Button size="sm" className="gap-1.5" onClick={() => reviewCharacter(character, "approved")}>
                        <UserCheck className="h-3.5 w-3.5" /> aprovar
                      </Button>
                      <Button size="sm" variant="outline" className="gap-1.5" onClick={() => reviewCharacter(character, "draft")}>
                        <UserX className="h-3.5 w-3.5" /> devolver
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}