import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { tableRules, useTable } from "@/hooks/useTableData";
import { LoadingBlock } from "@/components/common/Primitives";
import { CharacterSheet } from "@/components/character/CharacterSheet";

export const Route = createFileRoute("/_authed/characters/$characterId")({
  head: () => ({ meta: [{ title: "Ficha de personagem — RPG Manager" }] }),
  component: CharacterPage,
});

function CharacterPage() {
  const { characterId } = Route.useParams();
  const { user } = useAuth();
  const { data: character, isLoading } = useQuery({
    queryKey: ["character", characterId],
    queryFn: () => base44.entities.Character.get(characterId),
  });
  const { data: table } = useTable(character?.table_id);

  if (isLoading) return <LoadingBlock label="Abrindo a ficha…" />;
  if (!character) {
    return (
      <div className="panel p-8 text-center">
        <p className="font-display text-xl text-foreground">Ficha não encontrada</p>
        <Link to="/characters" className="mt-2 inline-block text-sm text-primary hover:underline">
          voltar para meus personagens
        </Link>
      </div>
    );
  }

  const rules = table ? tableRules(table) : null;
  const isGm = !!table && table.created_by_id === user?.id;

  if (!rules) {
    return (
      <div className="panel p-8 text-center text-sm text-muted-foreground">
        A mesa desta ficha não está mais disponível para consulta.
      </div>
    );
  }

  return (
    <CharacterSheet
      character={character}
      rules={rules}
      table={table}
      user={user}
      isGm={isGm}
    />
  );
}