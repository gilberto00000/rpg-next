import { Swords, Eye, Droplets, Rocket, Cpu, Sparkles, Shield, Shapes } from "lucide-react";

/**
 * Os oito gêneros do primeiro lançamento. `key` é o identificador estável usado
 * pelos sistemas de regras, mesas e fichas.
 */
export const GENRES = [
  {
    key: "fantasia",
    label: "Fantasia medieval",
    resolution: "D20 + modificadores",
    resources: ["Vida", "Mana", "Vigor"],
    icon: Swords,
    dot: "bg-amber-400",
    tint: "text-amber-300",
    ring: "ring-amber-500/30",
  },
  {
    key: "terror",
    label: "Terror e investigação",
    resolution: "D100 percentual",
    resources: ["Vida", "Sanidade", "Estresse"],
    icon: Eye,
    dot: "bg-emerald-400",
    tint: "text-emerald-300",
    ring: "ring-emerald-500/30",
  },
  {
    key: "drama",
    label: "Drama urbano e gótico",
    resolution: "Conjunto de D10",
    resources: ["Vitalidade", "Humanidade", "Fome"],
    icon: Droplets,
    dot: "bg-rose-400",
    tint: "text-rose-300",
    ring: "ring-rose-500/30",
  },
  {
    key: "ficcao",
    label: "Ficção científica",
    resolution: "2D6 + modificadores",
    resources: ["Vida", "Energia", "Escudo"],
    icon: Rocket,
    dot: "bg-sky-400",
    tint: "text-sky-300",
    ring: "ring-sky-500/30",
  },
  {
    key: "cyberpunk",
    label: "Cyberpunk",
    resolution: "D10 + modificadores",
    resources: ["Vida", "Humanidade", "Capacidade cibernética"],
    icon: Cpu,
    dot: "bg-fuchsia-400",
    tint: "text-fuchsia-300",
    ring: "ring-fuchsia-500/30",
  },
  {
    key: "anime",
    label: "Anime e ação estilizada",
    resolution: "D6 + modificadores",
    resources: ["Vida", "Energia", "Espírito"],
    icon: Sparkles,
    dot: "bg-orange-400",
    tint: "text-orange-300",
    ring: "ring-orange-500/30",
  },
  {
    key: "herois",
    label: "Super-heróis",
    resolution: "D20 + modificadores",
    resources: ["Vitalidade", "Energia", "Pontos heroicos"],
    icon: Shield,
    dot: "bg-indigo-400",
    tint: "text-indigo-300",
    ring: "ring-indigo-500/30",
  },
  {
    key: "generico",
    label: "Genérico",
    resolution: "Personalizável",
    resources: ["Recurso 1", "Recurso 2"],
    icon: Shapes,
    dot: "bg-slate-400",
    tint: "text-slate-300",
    ring: "ring-slate-500/30",
  },
];

export function genreByKey(key) {
  return GENRES.find((g) => g.key === key) ?? GENRES[GENRES.length - 1];
}