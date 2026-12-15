import {AudioPanel} from "@/components/vtt/AudioPanel";
import { Outlet, createFileRoute } from "@tanstack/react-router";
import { useAuth } from "@/lib/AuthContext";
import { isGm, useTable } from "@/hooks/useTableData";
import { genreByKey } from "@/lib/genres";
import { TableTabs } from "@/components/table/TableTabs";
import { LoadingBlock } from "@/components/common/Primitives";
import { Image } from "@/components/ui/image";

export const Route = createFileRoute("/_authed/tables/$tableId")({
  component: TableLayout,
});

function TableLayout() {
  const { tableId } = Route.useParams();
  const { user } = useAuth();
  const { data: table, isLoading } = useTable(tableId);

  if (isLoading) return <LoadingBlock label="Abrindo a mesa…" />;
  if (!table) {
    return (
      <div className="panel p-8 text-center">
        <p className="font-display text-xl text-foreground">Mesa não encontrada</p>
        <p className="mt-2 text-sm text-muted-foreground">
          Ela pode ter sido arquivada ou você não participa desta campanha.
        </p>
      </div>
    );
  }

  const genre = genreByKey(table.genre);
  const Icon = genre.icon;
  const gm = isGm(table, user?.id);

  return (
    <div>
      <div className="relative mb-5 overflow-hidden rounded-2xl border border-border/70">
        {table.cover_url ? (
          <Image src={table.cover_url} alt="" className="absolute inset-0 h-full w-full object-cover opacity-30" />
        ) : (
          <div className="absolute inset-0 bg-[radial-gradient(80%_120%_at_20%_0%,hsl(264_45%_50%/0.28),transparent_70%)]" />
        )}
        <div className="relative flex flex-col gap-3 bg-gradient-to-r from-background/90 via-background/70 to-background/30 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex items-start gap-3">
            <span className={`flex h-11 w-11 items-center justify-center rounded-xl border border-border/70 bg-background/60 ${genre.tint}`}>
              <Icon className="h-5 w-5" />
            </span>
            <div>
              <p className="eyebrow">{genre.label} · {table.system_name}</p>
              <h1 className="mt-1 font-display text-3xl leading-none text-foreground">{table.name}</h1>
              <p className="mt-1.5 text-xs text-muted-foreground">
                {gm ? "Você é o mestre desta campanha" : `Mestre: ${table.gm_name || "—"}`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-lg border border-primary/30 bg-primary/10 px-3 py-1.5 font-mono text-xs tracking-[0.25em] text-primary">
              {table.invite_code}
            </span>
          </div>
        </div>
      </div>

      <AudioPanel table={table} gm={gm} />
      <TableTabs tableId={table.id} isGm={gm} />
      <div className="pt-6">
        <Outlet />
      </div>
    </div>
  );
}