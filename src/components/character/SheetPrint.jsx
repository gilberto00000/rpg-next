import { useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Printer } from "lucide-react";

const sections = {
  image_url: "Retrato",
  attributes: "Atributos",
  skills: "Perícias",
  abilities: "Habilidades",
  resources: "Recursos",
  inventory: "Inventário e equipamentos",
  conditions: "Condições",
  story: "História",
  notes: "Notas",
};

function display(value) {
  if (Array.isArray(value)) return value.map(display).join("\n") || "—";
  if (value !== null && typeof value === "object") {
    if ("current" in value) return value.current + " / " + value.max;
    if (value.name)
      return [
        value.name,
        value.qty ? "×" + value.qty : "",
        value.equipped ? "(equipado)" : "",
        value.description,
      ]
        .filter(Boolean)
        .join(" ");
    return (
      Object.entries(value)
        .filter(([key]) => key !== "id")
        .map(([k, v]) => k + " · " + display(v))
        .join("\n") || "—"
    );
  }
  return String(value ?? "—");
}

export function SheetPrint({ character, defense }) {
  const [open, setOpen] = useState(false);
  const [compact, setCompact] = useState(false);
  const [hidden, setHidden] = useState(["notes"]);
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        className="gap-2"
        onClick={() => setOpen(true)}
      >
        <Printer size={14} />
        Exportar PDF
      </Button>
      {open &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Imprimir ficha"
            className="sheet-overlay fixed inset-0 z-[100] overflow-auto bg-background p-4"
          >
            <style>{`
   @media print{
    body:has(.sheet-overlay)>*:not(.sheet-overlay),.sheet-overlay .controls{display:none!important}
    .sheet-overlay{position:static!important;overflow:visible!important;padding:0!important}
    .sheet-overlay article{box-shadow:none!important;padding:0!important}
    .sheet-overlay section{break-inside:avoid}
   }`}</style>
            <div className="controls mx-auto mb-6 max-w-3xl space-y-3">
              <h2 className="text-2xl">Pré-visualização da ficha</h2>
              <div className="flex flex-wrap gap-3">
                {Object.entries(sections).map(([key, label]) => (
                  <label key={key}>
                    <input
                      type="checkbox"
                      checked={!hidden.includes(key)}
                      onChange={() =>
                        setHidden(
                          hidden.includes(key)
                            ? hidden.filter((k) => k !== key)
                            : [...hidden, key],
                        )
                      }
                    />{" "}
                    {label}
                  </label>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                <select
                  className="arcane-field w-auto"
                  value={compact ? "compact" : "full"}
                  onChange={(e) => setCompact(e.target.value === "compact")}
                >
                  <option value="full">Completo</option>
                  <option value="compact">Compacto</option>
                </select>
                <Button onClick={() => window.print()}>
                  Imprimir ou salvar PDF
                </Button>
                <Button variant="outline" onClick={() => setOpen(false)}>
                  Fechar
                </Button>
              </div>
            </div>
            <article className="mx-auto max-w-3xl bg-white p-8 text-slate-950 shadow-lg">
              <header className="flex items-center gap-4 border-b pb-4">
                {character.image_url && !hidden.includes("image_url") && (
                  <img
                    src={character.image_url}
                    alt=""
                    className="h-20 w-20 rounded object-cover"
                  />
                )}
                <div>
                  <h1 className="text-3xl">{character.name}</h1>
                  <p>
                    {character.class_name} · Nível {character.level} ·{" "}
                    {character.xp || 0} XP · Defesa {defense}
                  </p>
                </div>
              </header>
              <div className={compact ? "columns-2 text-xs" : "text-sm"}>
                {Object.entries(sections)
                  .filter(([k]) => k !== "image_url" && !hidden.includes(k))
                  .map(([key, label]) => (
                    <section key={key} className="pt-4">
                      <h2 className="text-xl font-semibold">{label}</h2>
                      <p className="whitespace-pre-wrap break-words">
                        {display(character[key])}
                      </p>
                    </section>
                  ))}
              </div>
            </article>
          </div>,
          document.body,
        )}
    </>
  );
}
