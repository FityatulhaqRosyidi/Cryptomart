import { randomUUID } from 'node:crypto'
import Fastify, { fastify } from 'fastify'
import cors from '@fastify/cors'
import { z } from 'zod'
import { evaluateTopup, evaluateTransact, EvaluatorInputError} from '../../evaluator/src'
import { batchBill, catalog, pricing, profileFor, validateCipher, withContext } from './crypto'
import { changeBalance, createAccount, getBalance, getKeys, history, HttpError } from './store'

const app = Fastify({ bodyLimit: 16 * 1024 * 1024 })

await app.register(cors, {
    origin: process.env.FRONTEND_ORIGIN ?? /^http:\/\/(localhost|127\.0\.0\.1):(5173|4173)$/,
})

const id = z.string().trim().min(1)
const binary = z.string().min(1).refine(value => Buffer.from(value, 'base64').toString('base64') === value, 'Base64 tidak valid.')

const account = z.strictObject({ user_id: id })
const item = z.strictObject({ product_id: id, discount_code: id })

const activation = account.extend({
    ckks_profile: z.enum(['standard_8192', 'high_precision_16384']),
    params_b64: binary,
    public_key_b64: binary,
    relin_key_b64: binary,
    initial_balance_ct_b64: binary,
})

const topup = account.extend({ amount_ct_b64: binary })

const purchase = account.extend({
    ...item.shape,
    quantity_ct_b64: binary,
    metadata_ct_b64: binary,
})

const batch = account.extend({
    batch_size: z.number().int().positive(),
    items: z.array(item.extend({ slot_index: z.number().int().nonnegative() })),
    quantities_ct_b64: binary,
})


type UserPath = { Params: { id: string }}


app.setErrorHandler((error: Error & { statusCode?: number }, req, reply) => {
    if (error instanceof z.ZodError) {
        const issue = error.issues[0]
        const message = [issue.path.join('.'), issue.message].filter(Boolean).join(': ')
        return reply.code(400).send({ error: message })
    }

    const status = error instanceof EvaluatorInputError ? 400 : error.statusCode ?? 500
    if (status >= 500) console.error(error)

    return reply.code(status).send({
        error: status >= 500 ? 'Kesalahan internal server.' : error.message,
    })
})

app.get('/api/catalog', () => catalog)

app.post('/api/activate', async (req, reply) => {})

app.get<UserPath>('/api/balance/:id', req => {})

app.get<UserPath>('/api/transaction/:id', req => {})

app.post('/api/topup', async req => {})

app.post('/api/transact', async req => {})

app.post('/api/batch-transact', async req => {})





const address = await app.listen({
    port: Number(process.env.PORT ?? 3000),
    host: '127.0.0.1',
})

console.log(`Cryptomart API: ${address}/api`)