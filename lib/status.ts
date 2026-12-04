export function status(p: Record<string, any>) {
    const f = Math.trunc(p.nex / 12);
    const a = p.agilidade;
    const v = p.vigor;
    const i = p.intelecto;
    const pr = p.presenca;
    const fo = p.forca;

    const defesa = 10 + a * 2 + f;

    return {
        vidaMaxima: 25 + v * 6 + f * (8 + v * 2),
        peMaximo: 15 + pr * 4 + f * (5 + pr),
        sanidadeMaxima: 20 + i * 5 + f * (5 + i),
        defesa,
        esquiva: defesa + a + Math.trunc(f / 2),
        bloqueio: 5 + fo + f,
        deslocamento: 9 + a,
        limitePe: 2 + f * 2,
    };
}