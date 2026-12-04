import { MongoClient } from 'mongodb';

let connection: Promise<MongoClient> | undefined;

export async function db() {
    if (!connection) {
        const uri = process.env.MONGODB_URI;

        if (!uri) {
            throw new Error('Configure MONGODB_URI');
        }

        connection = new MongoClient(uri)
            .connect()
            .catch(e => {
                connection = undefined;
                throw e;
            });
    }

    return (await connection).db('rpg_manager');
}