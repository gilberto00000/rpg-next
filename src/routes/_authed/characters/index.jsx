import { Link, createFileRoute } from "@tanstack/react-router";
import { Plus, Scroll } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { useMyCharacters, useTableList } from "@/hooks/useTableData";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState, LoadingBlock } from "@/components/common/Primitives";
import { CharacterCard } from "@/components/character/CharacterCard";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authed/characters/")({
  head: () => ({ meta: [{ title: "Meus personagens — RPG Manager" }] }),
  component: CharactersPage,
});

function CharactersPage() {
  const { user } = useAuth();
  const { data: characters = [], isLoading } = useMyCharacters();
  const { data: tables = [] } = useTableList();

  const mine = characters.filter((character) => !character.archived);
  const rulesFor = (character) => tables.find((table) => table.id === character.table_id)?.rules;

  return (
    <div>
      <PageHeader
        eyebrow="fichas"
        title="Meus personagens"
        description="Cada ficha se adapta às regras da mesa em que joga — atributos, recursos e perícias mudam com o sistema."
        actions={
          <Link to="/characters/new">
            <Button className="gap-2">
              <Plus className="h-4 w-4" /> Novo personagem
            </Button>
          </Link>
        }
      />

      {isLoading ? (
        <LoadingBlock label="Consultando suas fichas…" />
      ) : mine.length === 0 ? (
        <EmptyState
          icon={Scroll}
          title="Nenhum personagem ainda"
          description="Escolha uma mesa e monte sua ficha em oito passos guiados — inclusive se for sua primeira campanha."
          action={
            <Link to="/characters/new" className="mt-2">
              <Button className="gap-2">
                <Plus className="h-4 w-4" /> Criar personagem
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {mine.map((character) => (
            <CharacterCard key={character.id} character={character} rules={rulesFor(character)} />
          ))}
        </div>
      )}

      {mine.length > 0 && (
        <p className="mt-6 text-xs text-muted-foreground">
          {user?.full_name ? `${user.full_name}, ` : ""}as fichas enviadas ao mestre ficam como “aguardando aprovação” até
          ele liberar a entrada na campanha.
        </p>
      )}
    </div>
  );
}