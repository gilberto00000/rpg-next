import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { request } from "./client";

export default function WorldMap({ table }) {
  const client = useQueryClient();
  const [draft, setDraft] = useState(null);
  const preview = useMutation({
    mutationFn: (data) =>
      request("world/" + table.id + "/preview/", "POST", data),
    onSuccess: setDraft,
    onError: (err) => toast.error(err.message),
  });
  const create = useMutation({
    mutationFn: () =>
      request("records/BattleMap/", "POST", {
        ...draft,
        table_id: table.id,
        table_name: table.name,
      }),
    onSuccess: () => {
      setDraft(null);
      client.invalidateQueries({ queryKey: ["maps", table.id] });
      toast.success("Mapa disponível na mesa virtual.");
    },
    onError: (err) => toast.error(err.message),
  });
  return (
    <section className="panel p-4 space-y-4">
      <h3 className="text-xl">Labirinto de salas</h3>
      <form
        className="grid gap-3 md:grid-cols-2"
        onChange={() => setDraft(null)}
        onSubmit={(ev) => {
          ev.preventDefault();
          preview.mutate(Object.fromEntries(new FormData(ev.currentTarget)));
        }}
      >
        <label>
          Nome
          <input
            className="arcane-field"
            name="name"
            required
            defaultValue="Passagens da aurora"
          />
        </label>
        <label>
          Semente
          <input
            className="arcane-field"
            name="seed"
            required
            defaultValue="Aurora"
          />
        </label>
        {[
          ["width", "Colunas de salas", 4, 2, 10],
          ["height", "Linhas de salas", 3, 2, 10],
          ["room", "Casas por lado de sala", 4, 2, 6],
          ["doors", "Portas nas passagens (%)", 25, 0, 100],
          ["density", "Salas com escombros (%)", 30, 0, 100],
        ].map(([field, label, value, min, max]) => (
          <label key={field}>
            {label}
            <input
              className="arcane-field"
              name={field}
              required
              type="number"
              defaultValue={value}
              min={min}
              max={max}
            />
          </label>
        ))}
        <Button disabled={preview.isPending || create.isPending}>
          Gerar prévia
        </Button>
      </form>
      {draft && (
        <>
          <p className="text-sm">
            Toque numa parede para removê-la. As portas aparecem em dourado e as
            fontes de luz em azul.
          </p>
          <svg
            className="w-full max-h-96 p-2 bg-background"
            viewBox={[
              -12,
              -12,
              draft.cols * 64 + 24,
              draft.rows * 64 + 24,
            ].join(" ")}
          >
            {draft.regions.map((r) => (
              <rect
                key={r.id}
                x={r.x}
                y={r.y}
                width={r.w}
                height={r.h}
                fill="#b4795066"
              />
            ))}
            {draft.lights.map((l) => (
              <circle key={l.id} cx={l.x} cy={l.y} r={15} fill="#4899ee" />
            ))}
            {draft.walls.map((w) => (
              <line
                key={w.id}
                x1={w.x1}
                y1={w.y1}
                x2={w.x2}
                y2={w.y2}
                stroke={w.type === "door" ? "#c69227" : "currentColor"}
                strokeWidth={10}
                className="cursor-pointer hover:opacity-40"
                onClick={() =>
                  setDraft({
                    ...draft,
                    walls: draft.walls.filter((other) => other.id !== w.id),
                  })
                }
              />
            ))}
          </svg>
          <Button onClick={() => create.mutate()} disabled={create.isPending}>
            Salvar na mesa virtual
          </Button>
        </>
      )}
    </section>
  );
}
