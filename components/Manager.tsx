'use client';

import { useEffect, useState } from 'react';

import Ficha, { Imagem } from './Ficha';
import Dados from './Dados';

const tabs = [
    'personagens',
    'itens',
    'habilidades',
    'cenarios',
    'classes',
];

const labels: Record<string, string> = {
    personagens: 'Personagens',
    itens: 'Itens',
    habilidades: 'Habilidades',
    cenarios: 'Cenários',
    classes: 'Classes',
    dados: 'Dados',
};

const empty = () => ({
    nome: '',
    avatar: '',
    classe: '',
    nex: 0,
    pontosDisponiveis: 10,
    agilidade: 0,
    forca: 0,
    intelecto: 0,
    presenca: 0,
    vigor: 0,
    vidaAtual: 25,
    peAtual: 15,
    sanidadeAtual: 20,
    rodadasMorrendo: 0,
    trilhaProgresso: 0,
    condicoes: [],
    pericias: [],
    itens: [],
    habilidades: [],
});

export default function Manager() {
    const [tab, T] = useState('personagens');

    const [data, D] = useState<any>({
        personagens: [],
        itens: [],
        habilidades: [],
        cenarios: [],
        classes: [],
    });

    const [edit, E] = useState<any>(null);
    const [error, X] = useState('');
    const [search, Q] = useState('');
    const [busy, B] = useState(false);
    const [view, V] = useState('');

    // Carregar registros
    async function load() {
        try {
            const pairs = await Promise.all(
                tabs.map(async k => {
                    const r = await fetch('/api/' + k);

                    if (!r.ok) {
                        throw Error('Não foi possível carregar ' + k);
                    }

                    return [k, await r.json()];
                })
            );

            D(Object.fromEntries(pairs));
        } catch (e) {
            X(String(e));
        }
    }

    useEffect(() => {
        load();
    }, []);

    // Criar ou atualizar registro
    async function save() {
        B(true);
        X('');

        try {
            const r = await fetch(
                '/api/' + tab + (edit._id ? '/' + edit._id : ''),
                {
                    method: edit._id ? 'PUT' : 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify(edit),
                }
            );

            if (!r.ok) {
                throw Error((await r.json()).erro);
            }

            E(null);

            await load();
        } catch (e) {
            X(String(e));
        } finally {
            B(false);
        }
    }

    // Excluir registro
    async function remove(id: string) {
        if (!confirm('Excluir este registro?')) return;

        try {
            const r = await fetch('/api/' + tab + '/' + id, {
                method: 'DELETE',
            });

            if (!r.ok) {
                throw Error('Falha ao excluir');
            }

            await load();
        } catch (e) {
            X(String(e));
        }
    }

    return (
        <div className="shell">

            {/* Menu lateral */}
            <aside>
                <div className="brand">
                    ✦ RPG <span>MANAGER</span>
                </div>

                <small>GRIMÓRIO DIGITAL</small>

                {[...tabs, 'dados'].map(k => (
                    <button
                        className={tab === k ? 'active' : ''}
                        key={k}
                        onClick={() => {
                            T(k);
                            E(null);
                            Q('');
                            X('');
                        }}
                    >
                        {labels[k]}
                    </button>
                ))}
            </aside>

            {/* Conteúdo principal */}
            <main>

                {/* Cabeçalho */}
                <header>
                    <div>
                        <small>
                            COMPÊNDIO / {labels[tab].toUpperCase()}
                        </small>

                        <h1>{labels[tab]}</h1>
                    </div>

                    {tab !== 'dados' && !edit && (
                        <button
                            className="primary"
                            onClick={() =>
                                E(
                                    tab === 'personagens'
                                        ? empty()
                                        : tab === 'cenarios'
                                            ? {
                                                nome: '',
                                                imagem: '',
                                            }
                                            : tab === 'classes'
                                                ? {
                                                    nome: '',
                                                    descricao: '',
                                                }
                                                : {
                                                    nome: '',
                                                    descricao: '',
                                                    avatar: '',
                                                }
                                )
                            }
                        >
                            + Novo registro
                        </button>
                    )}
                </header>

                {/* Mensagens de erro */}
                {error && (
                    <p role="alert" className="error">
                        {error}
                    </p>
                )}

                {tab === 'dados' ? (

                    /* Rolagem de dados */
                    <Dados />

                ) : edit ? (

                    /* Formulário de cadastro e edição */
                    <form
                        className="panel"
                        onSubmit={e => {
                            e.preventDefault();
                            save();
                        }}
                    >
                        <h2>
                            {edit._id ? 'Editar' : 'Criar'} registro
                        </h2>

                        <label>
                            Nome

                            <input
                                required
                                value={edit.nome}
                                onChange={e =>
                                    E({
                                        ...edit,
                                        nome: e.target.value,
                                    })
                                }
                            />
                        </label>

                        {/* Upload de imagem */}
                        {tab !== 'classes' && (
                            <Imagem
                                value={
                                    edit[
                                        tab === 'cenarios'
                                            ? 'imagem'
                                            : 'avatar'
                                    ]
                                }
                                onChange={v =>
                                    E({
                                        ...edit,
                                        [tab === 'cenarios'
                                            ? 'imagem'
                                            : 'avatar']: v,
                                    })
                                }
                            />
                        )}

                        {/* Campos específicos de cada recurso */}
                        {tab === 'personagens' ? (
                            <Ficha
                                p={edit}
                                set={E}
                                catalogos={data}
                            />
                        ) : (
                            tab !== 'cenarios' && (
                                <label>
                                    Descrição

                                    <textarea
                                        value={edit.descricao}
                                        onChange={e =>
                                            E({
                                                ...edit,
                                                descricao: e.target.value,
                                            })
                                        }
                                    />
                                </label>
                            )
                        )}

                        {/* Ações do formulário */}
                        <div className="actions">
                            <button
                                className="primary"
                                disabled={busy}
                            >
                                {busy ? 'Salvando…' : 'Salvar'}
                            </button>

                            <button
                                type="button"
                                onClick={() => E(null)}
                            >
                                Cancelar
                            </button>
                        </div>
                    </form>

                ) : (
                    <>
                        {/* Campo de pesquisa */}
                        <input
                            className="search"
                            placeholder="Buscar pelo nome..."
                            value={search}
                            onChange={e => Q(e.target.value)}
                        />

                        {/* Listagem de registros */}
                        <div className="cards">
                            {data[tab]
                                .filter((x: any) =>
                                    x.nome
                                        .toLowerCase()
                                        .includes(search.toLowerCase())
                                )
                                .map((x: any) => (
                                    <article
                                        key={x._id}
                                        className="card"
                                    >
                                        {/* Imagem do registro */}
                                        {x.avatar || x.imagem ? (
                                            <img
                                                src={x.avatar || x.imagem}
                                                alt={x.nome}
                                            />
                                        ) : (
                                            <div className="placeholder">
                                                ✦
                                            </div>
                                        )}

                                        {/* Informações do registro */}
                                        <div className="cardbody">
                                            <h2>{x.nome}</h2>

                                            <p>
                                                {tab === 'personagens'
                                                    ? `${x.classe || 'Sem classe'} · NEX ${x.nex}%`
                                                    : x.descricao}
                                            </p>

                                            {/* Ações do registro */}
                                            <div className="actions">
                                                <button
                                                    onClick={() => E(x)}
                                                >
                                                    Editar
                                                </button>

                                                {x.imagem && (
                                                    <button
                                                        onClick={() =>
                                                            V(x.imagem)
                                                        }
                                                    >
                                                        Visualizar
                                                    </button>
                                                )}

                                                <button
                                                    onClick={() =>
                                                        remove(x._id)
                                                    }
                                                >
                                                    Excluir
                                                </button>
                                            </div>
                                        </div>
                                    </article>
                                ))}
                        </div>

                        {/* Listagem vazia */}
                        {!data[tab].length && (
                            <p className="empty">
                                Nenhum registro ainda. Crie seu primeiro registro.
                            </p>
                        )}
                    </>
                )}

                {/* Visualizador de cenário */}
                {view && (
                    <div
                        className="overlay"
                        onClick={() => V('')}
                    >
                        <button onClick={() => V('')}>
                            Fechar ×
                        </button>

                        <img
                            src={view}
                            alt="Cenário ampliado"
                        />
                    </div>
                )}
            </main>
        </div>
    );
}