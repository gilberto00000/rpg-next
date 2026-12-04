import { z } from 'zod';

import { condicoes, pericias } from './constants';

// Validações reutilizáveis
const num = z.number()
    .int()
    .min(0)
    .max(100000);

const nome = z.string()
    .trim()
    .min(1)
    .max(200);

const img = z.string()
    .max(4000000)
    .refine(s =>
        !s || /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(s)
    );

const id = z.string()
    .regex(/^[a-f0-9]{24}$/i);

// Schema compartilhado entre itens e habilidades
const catalogo = z.object({
    nome,
    descricao: z.string().max(20000),
    avatar: img,
});

// Schemas dos recursos
export const schemas = {
    // Itens
    itens: catalogo,

    // Habilidades
    habilidades: catalogo,

    // Classes
    classes: z.object({
        nome,
        descricao: z.string().max(20000),
    }),

    // Cenários
    cenarios: z.object({
        nome,
        imagem: img.refine(Boolean),
    }),

    // Personagens
    personagens: z.object({
        // Informações básicas
        nome,
        avatar: img,
        classe: z.string().max(200),
        nex: num.max(100),
        pontosDisponiveis: num,

        // Atributos
        agilidade: num,
        forca: num,
        intelecto: num,
        presenca: num,
        vigor: num,

        // Status
        vidaAtual: num,
        peAtual: num,
        sanidadeAtual: num,
        rodadasMorrendo: num,
        trilhaProgresso: num,

        // Condições
        condicoes: z.array(
            z.string().refine(s => condicoes.includes(s))
        ),

        // Perícias
        pericias: z.array(
            z.object({
                nome: z.string().refine(s =>
                    pericias.some(p => p.nome === s)
                ),

                treinado: z.boolean(),

                bonusManual: z.number()
                    .int()
                    .min(-1000)
                    .max(1000),
            })
        ),

        // Relacionamentos
        itens: z.array(id),
        habilidades: z.array(id),

    }).refine(
        p =>
            p.agilidade +
            p.forca +
            p.intelecto +
            p.presenca +
            p.vigor <= p.pontosDisponiveis,

        'Pontos de atributos insuficientes'
    ),
};