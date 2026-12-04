import { NextResponse as R } from 'next/server';
import { ObjectId } from 'mongodb';

import { db } from '../../../../lib/db';
import { schemas } from '../../../../lib/schema';
import { status } from '../../../../lib/status';

type C = {
    params: Promise<{
        recurso: string;
        id?: string[];
    }>;
};

async function handle(req: Request, ctx: C) {
    try {
        const { recurso, id } = await ctx.params;

        if (!Object.hasOwn(schemas, recurso)) {
            return R.json(
                { erro: 'Recurso inexistente' },
                { status: 404 }
            );
        }

        if (id && (id.length !== 1 || !ObjectId.isValid(id[0]))) {
            return R.json(
                { erro: 'ID inválido' },
                { status: 400 }
            );
        }

        const d = await db();
        const c = d.collection(recurso);
        const filter = id ? { _id: new ObjectId(id[0]) } : null;

        if (req.method === 'GET') {
            const result = filter
                ? await c.findOne(filter)
                : await c.find().sort({ nome: 1 }).toArray();

            return R.json(result, {
                status: result ? 200 : 404,
            });
        }

        if (req.method === 'DELETE' && filter) {
            const r = await c.deleteOne(filter);

            if (
                r.deletedCount &&
                ['itens', 'habilidades'].includes(recurso)
            ) {
                await d.collection('personagens').updateMany(
                    {},
                    {
                        $pull: {
                            [recurso]: id![0],
                        } as any,
                    }
                );
            }

            return R.json(
                { ok: !!r.deletedCount },
                { status: r.deletedCount ? 200 : 404 }
            );
        }

        if (
            (req.method === 'POST' && !filter) ||
            (req.method === 'PUT' && filter)
        ) {
            const parsed = schemas[
                recurso as keyof typeof schemas
            ].safeParse(await req.json());

            if (!parsed.success) {
                return R.json(
                    {
                        erro: parsed.error.issues
                            .map(x => x.message)
                            .join('; '),
                    },
                    { status: 400 }
                );
            }

            const data: any = parsed.data;

            if (recurso === 'personagens') {
                const s = status(data);

                data.vidaAtual = Math.min(
                    data.vidaAtual,
                    s.vidaMaxima
                );

                data.peAtual = Math.min(
                    data.peAtual,
                    s.peMaximo
                );

                data.sanidadeAtual = Math.min(
                    data.sanidadeAtual,
                    s.sanidadeMaxima
                );

                for (const k of ['itens', 'habilidades']) {
                    data[k] = [...new Set(data[k])];

                    if (
                        await d.collection(k).countDocuments({
                            _id: {
                                $in: data[k].map(
                                    (x: string) => new ObjectId(x)
                                ),
                            },
                        }) !== data[k].length
                    ) {
                        return R.json(
                            { erro: 'Vínculo inexistente' },
                            { status: 400 }
                        );
                    }
                }
            }

            if (filter) {
                const r = await c.updateOne(
                    filter,
                    { $set: data }
                );

                return R.json(
                    { ok: !!r.matchedCount },
                    { status: r.matchedCount ? 200 : 404 }
                );
            }

            const r = await c.insertOne(data);

            return R.json(
                { _id: r.insertedId, ...data },
                { status: 201 }
            );
        }

        return R.json(
            { erro: 'Método inválido' },
            { status: 405 }
        );

    } catch (e) {
        console.error(e);

        return R.json(
            {
                erro: 'Falha na operação. Verifique o banco e os dados.',
            },
            { status: 500 }
        );
    }
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const DELETE = handle;