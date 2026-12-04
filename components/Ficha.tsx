'use client';

import { atributos, pericias, condicoes } from '../lib/constants';
import { status } from '../lib/status';

export function Imagem({
    value,
    onChange,
}: {
    value: string;
    onChange: (s: string) => void;
}) {
    return (
        <div>
            {value && (
                <img
                    className="preview"
                    src={value}
                    alt="Imagem selecionada"
                />
            )}

            <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={e => {
                    const f = e.target.files?.[0];

                    if (!f) return;

                    if (f.size > 2800000) {
                        alert('Imagem deve ter até 2,8 MB');
                        return;
                    }

                    const r = new FileReader();

                    r.onload = () => onChange(String(r.result));
                    r.readAsDataURL(f);
                }}
            />

            <button
                type="button"
                onClick={() => onChange('')}
            >
                Remover imagem
            </button>
        </div>
    );
}

export default function Ficha({
    p,
    set,
    catalogos,
}: {
    p: any;
    set: (p: any) => void;
    catalogos: any;
}) {
    const s = status(p);

    const change = (k: string, v: any) => {
        set({ ...p, [k]: v });
    };

    const number = (k: string, label: string) => (
        <label key={k}>
            {label}

            <input
                type="number"
                min="0"
                value={p[k]}
                onChange={e => change(k, Number(e.target.value))}
            />
        </label>
    );

    return (
        <>
            {/* Informações básicas */}
            <div className="fields">
                <label>
                    Classe

                    <select
                        value={p.classe}
                        onChange={e => change('classe', e.target.value)}
                    >
                        <option value="">Sem classe</option>

                        {catalogos.classes.map((x: any) => (
                            <option key={x._id} value={x.nome}>
                                {x.nome}
                            </option>
                        ))}
                    </select>
                </label>

                {number('nex', 'NEX (%)')}
                {number('pontosDisponiveis', 'Pontos disponíveis')}
            </div>

            {/* Atributos */}
            <h3>
                Atributos ·{' '}
                {p.pontosDisponiveis -
                    atributos.reduce((a, k) => a + p[k], 0)}{' '}
                restantes
            </h3>

            <div className="fields">
                {atributos.map(k => number(k, k))}
            </div>

            {/* Status */}
            <h3>Status</h3>

            <div className="fields">
                {number('vidaAtual', `Vida / ${s.vidaMaxima}`)}
                {number('peAtual', `PE / ${s.peMaximo}`)}
                {number('sanidadeAtual', `Sanidade / ${s.sanidadeMaxima}`)}
                {number('rodadasMorrendo', 'Rodadas morrendo')}
                {number('trilhaProgresso', 'Trilha de progresso')}
            </div>

            <button
                type="button"
                onClick={() =>
                    set({
                        ...p,
                        vidaAtual: s.vidaMaxima,
                        peAtual: s.peMaximo,
                        sanidadeAtual: s.sanidadeMaxima,
                        rodadasMorrendo: 0,
                    })
                }
            >
                Restaurar status
            </button>

            <div className="stats">
                {Object.entries(s)
                    .slice(3)
                    .map(([k, v]) => (
                        <span key={k}>
                            {k}: <b>{v}</b>
                        </span>
                    ))}
            </div>

            {/* Perícias */}
            <h3>Perícias</h3>

            <div className="skills">
                {pericias.map(({ nome, atributo }) => {
                    const x = p.pericias.find(
                        (x: any) => x.nome === nome
                    ) || {
                        nome,
                        treinado: false,
                        bonusManual: 0,
                    };

                    const update = (v: any) =>
                        change('pericias', [
                            ...p.pericias.filter(
                                (a: any) => a.nome !== nome
                            ),
                            { ...x, ...v },
                        ]);

                    return (
                        <div className="skill" key={nome}>
                            <span>
                                {nome} <small>({atributo})</small>
                            </span>

                            <label>
                                <input
                                    type="checkbox"
                                    checked={x.treinado}
                                    onChange={e =>
                                        update({
                                            treinado: e.target.checked,
                                        })
                                    }
                                />
                                {' '}Treinado
                            </label>

                            <input
                                aria-label="Bônus manual"
                                type="number"
                                value={x.bonusManual}
                                onChange={e =>
                                    update({
                                        bonusManual: Number(e.target.value),
                                    })
                                }
                            />

                            <b>
                                {p[atributo] +
                                    (x.treinado ? 5 : 0) +
                                    x.bonusManual}
                            </b>
                        </div>
                    );
                })}
            </div>

            {/* Condições */}
            <h3>Condições</h3>

            <div className="checks">
                {condicoes.map(x => (
                    <label key={x}>
                        <input
                            type="checkbox"
                            checked={p.condicoes.includes(x)}
                            onChange={e =>
                                change(
                                    'condicoes',
                                    e.target.checked
                                        ? [...p.condicoes, x]
                                        : p.condicoes.filter(
                                              (v: string) => v !== x
                                          )
                                )
                            }
                        />

                        {x}
                    </label>
                ))}
            </div>

            {/* Itens e habilidades */}
            {['itens', 'habilidades'].map(k => (
                <div key={k}>
                    <h3>{k}</h3>

                    <div className="checks">
                        {catalogos[k].map((x: any) => (
                            <label key={x._id}>
                                <input
                                    type="checkbox"
                                    checked={p[k].includes(x._id)}
                                    onChange={e =>
                                        change(
                                            k,
                                            e.target.checked
                                                ? [...p[k], x._id]
                                                : p[k].filter(
                                                      (v: string) => v !== x._id
                                                  )
                                        )
                                    }
                                />

                                {x.nome}
                            </label>
                        ))}
                    </div>
                </div>
            ))}
        </>
    );
}