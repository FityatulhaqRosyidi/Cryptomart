import { randomUUID } from 'node:crypto'
import Fastify, { fastify } from 'fastify'
import cors from '@fastify/cors'
import { z } from 'zod'
import { evaluateTopup, evaluateTransact, EvaluatorInputError} from './evaluator'
import { batchBill, catalog, pricing, profileFor, validateCipher, withContext } from './crypto'
import { changeBalance, createAccount, getBalance, getKeys, history, HttpError } from './store'
import { formatRequestLog } from './requestLog'

const app = Fastify({ bodyLimit: 16 * 1024 * 1024 })

await app.register(cors, {
    origin: process.env.FRONTEND_ORIGIN ?? /^http:\/\/(localhost|127\.0\.0\.1):(5173|4173)$/,
})

// Catat setiap data yang diterima dari klien beserta status responsnya.
app.addHook('onResponse', async (req, reply) => {
    if (req.method === 'OPTIONS') return
    console.log(formatRequestLog(req.method, req.url, req.body, reply.statusCode))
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

app.post('/api/activate', async (req, reply) => {
    const input = activation.parse(req.body)
    const start = performance.now()

    await withContext(input, ctx => {
        if (profileFor(ctx).id !== input.ckks_profile) {
            throw new HttpError(400, 'Profil berbeda dari parameter yang dikirim.')
        }
        validateCipher(ctx, input.initial_balance_ct_b64)
    })
    const server_eval_ms = performance.now() - start
    createAccount(input)

    return reply.code(201).send({
        status: 'activated',
        user_id: input.user_id,
        balance_ct_b64: input.initial_balance_ct_b64,
        server_eval_ms,
    })
})

app.get<UserPath>('/api/balance/:id', req => {
    const user_id = req.params.id
    const { balance_ct_b64, ckks_profile } = getBalance(user_id)
    return { user_id, balance_ct_b64, ckks_profile }
})

app.get<UserPath>('/api/transactions/:id', req => {
    const user_id = req.params.id 
    return { user_id, transactions: history(user_id)}
})

app.post('/api/topup', async req => {
    const { user_id, amount_ct_b64 } = topup.parse(req.body)

    return withContext(getKeys(user_id), ctx => 
        changeBalance(user_id, async balance => {
            const start = performance.now()
            const balance_ct_b64 = await evaluateTopup(ctx, balance, amount_ct_b64)
            return { user_id, balance_ct_b64, server_eval_ms: performance.now() - start }
        }),
    )
})

app.post('/api/transact', async req => {
    const input = purchase.parse(req.body)
    const { user_id, metadata_ct_b64 } = input

    const result = await withContext(getKeys(user_id), ctx => {
        const { price, discount, cut } = pricing(input)
        validateCipher(ctx, metadata_ct_b64)

        return changeBalance(user_id, balance => {
            const start = performance.now()
            const bill = evaluateTransact(
                ctx, balance, input.quantity_ct_b64, price, discount, cut,
            )

            return {
                balance_ct_b64: bill.balanceB64,
                server_eval_ms: performance.now() - start,
                transaction: {
                    transaction_id: randomUUID(),
                    timestamp: new Date().toISOString(),
                    metadata_ct_b64,
                    bill_ct_b64: bill.billB64,
                },
            }
        })
    })

    const { transaction_id, timestamp, bill_ct_b64 } = result.transaction
    return {
        user_id,
        transaction_id,
        timestamp,
        bill_ct_b64,
        balance_ct_b64: result.balance_ct_b64,
        server_eval_ms: result.server_eval_ms,
    }
})

app.post('/api/batch-transact', async req => {
    const { user_id, batch_size, items, quantities_ct_b64 } = batch.parse(req.body)

    return withContext(getKeys(user_id), ctx => {
        if (batch_size !== items.length || batch_size > ctx.encoder.slotCount) {
            throw new HttpError(400, 'Ukuran batch tidak sesuai jumlah item atau kapasitas slot')
        }

        const rows = items 
            .sort((a, b) => a.slot_index - b.slot_index)
            .map((item, index) => {
                if (item.slot_index !== index) {
                    throw new HttpError(400, 'Indeks slot harus unik dan berurutan dari 0')
                }
                return pricing(item)
            })

        const start = performance.now()
        const bills_ct_b64 = batchBill(ctx, quantities_ct_b64, rows)
        return { user_id, batch_size, bills_ct_b64, server_eval_ms: performance.now() - start }
    })
})


const address = await app.listen({
    port: Number(process.env.PORT ?? 3000),
    host: process.env.HOST ?? '127.0.0.1',
})

console.log(`Cryptomart API: ${address}/api`)
