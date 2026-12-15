import { createFileRoute } from "@tanstack/react-router";
import { CharacterWizard } from "@/components/character/CharacterWizard";
import { PageHeader } from "@/components/common/PageHeader";

export const Route = createFileRoute("/_authed/characters/new")({
  head: () => ({ meta: [{ title: "Novo personagem — RPG Manager" }] }),
  validateSearch: (search) => ({ table: search.table || undefined }),
  component: NewCharacterPage,
});

function NewCharacterPage() {
  const { table } = Route.useSearch();
  return (
    <div>
      <PageHeader
        eyebrow="assistente de criação"
        title="Novo personagem"
        description="Oito passos, do nome à aprovação do mestre. As regras da mesa preenchem o resto."
      />
      <CharacterWizard initialTableId={table} />
    </div>
  );
}