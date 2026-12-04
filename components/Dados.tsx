'use client';

import { useState } from 'react';

export default function Dados() {
    const [r, S] = useState<{ l: number; v: number }[]>([]);
    const [m, M] = useState(0);

    return (
        <section className="panel">
            <h2>Rolagem de dados</h2>

            <div className="total">
                {r.reduce((a, b) => a + b.v, 0) + m}
            </div>

            <div className="actions">
                {[4, 6, 8, 10, 12, 20, 100].map(l => (
                    <button
                        key={l}
                        onClick={() =>
                            S(old => [
                                ...old,
                                {
                                    l,
                                    v: Math.floor(Math.random() * l) + 1,
                                },
                            ])
                        }
                    >
                        D{l}
                    </button>
                ))}
            </div>

            <label>
                Modificador
                <input
                    type="number"
                    value={m}
                    onChange={e => M(Number(e.target.value))}
                />
            </label>

            <button
                onClick={() => {
                    S([]);
                    M(0);
                }}
            >
                Limpar
            </button>

            <div>
                {r.map((x, i) => (
                    <p key={i}>
                        D{x.l} → {x.v}
                    </p>
                ))}
            </div>
        </section>
    );
}