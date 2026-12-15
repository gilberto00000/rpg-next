"""Original optional story hooks for the eight campaign genres."""

from .world import add

# Faction, region, mission, objectives, raw material, recipe, transport, weather.
PACKS = {
    "fantasia": (
        "Conclave do Zimbro",
        "Pântano das Liras",
        "O sino enterrado",
        "Localizar o campanário\nDescobrir quem toca o sino\nRomper o juramento",
        "Âmbar do pântano",
        "Amuleto dos ecos",
        "Grifo de carga",
        "Bruma encantada",
    ),
    "terror": (
        "Arquivo Noturno",
        "Sanatório de Várzea",
        "O paciente sem sombra",
        "Examinar o livro de visitas\nEntrevistar o vigia\nDistinguir a cópia do original",
        "Fragmento fotográfico",
        "Prova restaurada",
        "Ambulância antiga",
        "Névoa imóvel",
    ),
    "drama": (
        "Casa do Véu",
        "Jardins de Ônix",
        "O baile dos devedores",
        "Obter um convite\nConfrontar o patrono\nEscolher a quem entregar a carta",
        "Lacre escuro",
        "Selo de influência",
        "Carruagem noturna",
        "Chuva de cinzas",
    ),
    "ficcao": (
        "Frota Espectral",
        "Anel de Talassa",
        "Órbita interrompida",
        "Triangular o sinal\nResgatar o cartógrafo\nDecidir o destino da estação",
        "Liga orbital",
        "Acoplador estelar",
        "Corveta de pesquisa",
        "Maré gravitacional",
    ),
    "cyberpunk": (
        "Coletivo Granizo",
        "Distrito Prisma",
        "A cidade que esqueceu",
        "Seguir o drone azul\nCruzar a praça invertida\nRestituir as memórias do bairro",
        "Fibra prismática",
        "Lente de memória",
        "Moto flutuante",
        "Chuva de néon",
    ),
    "anime": (
        "Escola da Quinta Onda",
        "Vale dos Mil Ecos",
        "A última eliminatória",
        "Encontrar um parceiro\nVencer a prova de equilíbrio\nRecuperar o estandarte",
        "Cristal de ressonância",
        "Bracelete de fusão",
        "Planador de vento",
        "Vendaval de pétalas",
    ),
    "herois": (
        "Vanguarda Solar",
        "Baía dos Faróis",
        "Um minuto para a aurora",
        "Evacuar o cais\nEstabilizar o farol\nCoordenar o resgate final",
        "Célula de luz",
        "Projetor de escudo",
        "Transporte de resgate",
        "Eclipse localizado",
    ),
    "generico": (
        "Liga da Passagem",
        "Rota Antiga",
        "O viajante perdido",
        "Recolher pistas\nSeguir o rastro\nConduzir o viajante de volta",
        "Componente",
        "Kit de campo",
        "Transporte leve",
        "Vento forte",
    ),
}


def seed(state, genre, serializer):
    genre = genre if genre in PACKS else "generico"
    if genre in state.get("packs", []):
        return
    group, place, title, goals, raw, item, transport, weather = PACKS[genre]

    def create(kind, name, **data):
        if not any(e["kind"] == kind and e["name"] == name for e in state["entries"]):
            form = serializer(
                data=dict(action="add", revision=0, kind=kind, name=name, **data)
            )
            form.is_valid(raise_exception=True)
            add(state, form.validated_data)
            return state["entries"][-1]["id"]
        return ""

    faction = create("faction", group, category="Organização", description=place)
    quest = create(
        "quest",
        title,
        category="Principal",
        lines=goals,
        faction=faction,
        delta=10,
        reward=25,
        item=raw,
    )
    create(
        "dialogue",
        "Representante · " + group,
        description=f"Precisamos de ajuda em {place}. Podemos contar com vocês?",
        lines="Partiremos agora.\nAntes, conte o que aconteceu.",
        quest=quest,
    )
    create("shop", raw, quantity=8, price=3, category=place, faction=faction, repeat=24)
    create("recipe", item, lines=raw + ":2", duration=2, price=2)
    create("travel", place, category=transport, item=place, duration=8)
    create("vehicle", transport, quantity=20, price=5, duration=10)
    create(
        "random",
        "Encontros · " + place,
        lines=f"Mensageiro de {group}|3\n{weather}|2\nDepósito de {raw}|1",
    )
    create("scene", "Abertura · " + title, description=goals, secret=True)
    if genre == "cyberpunk":
        create(
            "challenge",
            "Prisma de sonhos",
            quantity=11,
            lines="Pórtico de cor\nPonte de tinta\nRefúgio dos ecos",
            reward=5,
        )
    if genre in ("anime", "herois"):
        create("form", "Ressonância de equipe", duration=1, price=2)
    state.setdefault("packs", []).append(genre)
