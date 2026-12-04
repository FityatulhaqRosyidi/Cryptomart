// Pengukuran sisi klien dan end-to-end: pembangkitan kunci, enkripsi, dekripsi,
// serta Topup dan Transact dari enkripsi sampai dekripsi lewat server asli.
// Dijalankan dengan RUN_BENCH=1 npx vitest run bench/client.bench.test.ts

import { spawn, type ChildProcess } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { cpus, platform, release, tmpdir, totalmem } from 'node:os'
import { dirname, join } from 'node:path'
import { performance } from 'node:perf_hooks'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import * as clientCrypto from '../../frontend/src/services/ckksService'
import { createApiClient } from '../../frontend/src/services/apiClient'
import { DEFAULT_DISCOUNTS, DEFAULT_PRODUCTS } from '../../frontend/src/config/catalogDefaults'
import { MONETARY_ERROR_TOLERANCE } from '../../frontend/src/config/ckksProfiles'
import type { CkksProfileId, ClientAccountBundle } from '../../frontend/src/types/cryptomart'

const WARMUP_RUNS = 5
const MEASURED_RUNS = 30
const PROFILE_IDS: CkksProfileId[] = ['standard_8192', 'high_precision_16384']
const BACKEND_DIR = join(dirname(fileURLToPath(import.meta.url)), '..')

// Masukan sama untuk kedua profil: top up 100000, lalu CAKE-STRW 2 dengan REF10_500.
const TOPUP_AMOUNT = 100000
const QUANTITY = 2
const PRODUCT = DEFAULT_PRODUCTS.find(entry => entry.product_id === 'CAKE-STRW')!
const DISCOUNT = DEFAULT_DISCOUNTS.find(entry => entry.discount_code === 'REF10_500')!
const BILL =
    PRODUCT.unit_price * QUANTITY * (1 - DISCOUNT.percentage_discount) - DISCOUNT.fixed_cut

let workDir = ''
let port = 0
let server: ChildProcess | null = null

const api = createApiClient(() => ({ baseUrl: `http://127.0.0.1:${port}/api` }))

function freePort(): Promise<number> {
    return new Promise((resolve, reject) => {
        const probe = createServer()
        probe.once('error', reject)
        probe.listen(0, '127.0.0.1', () => {
            const address = probe.address()
            probe.close(() => resolve(typeof address === 'object' && address ? address.port : 0))
        })
    })
}

async function startServer() {
    const child = spawn(process.execPath, ['--import', 'tsx', 'src/server.ts'], {
        cwd: BACKEND_DIR,
        env: {
            ...process.env,
            PORT: String(port),
            HOST: '127.0.0.1',
            DB_PATH: join(workDir, 'bench.sqlite'),
        },
        stdio: ['ignore', 'pipe', 'pipe'],
    })
    server = child
    await new Promise<void>((resolve, reject) => {
        let output = ''
        const read = (chunk: Buffer) => {
            if (output.includes('Cryptomart API:')) return
            output += chunk.toString()
            if (output.includes('Cryptomart API:')) resolve()
        }
        child.stdout!.on('data', read)
        child.stderr!.on('data', read)
        child.once('exit', code => reject(new Error(`Server berhenti (${code}): ${output}`)))
    })
}

function median(values: number[]) {
    const sorted = [...values].sort((a, b) => a - b)
    const middle = Math.floor(sorted.length / 2)
    return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle]
}

function nearestRankP95(values: number[]) {
    const sorted = [...values].sort((a, b) => a - b)
    return sorted[Math.ceil(0.95 * sorted.length) - 1]
}

const raw: { profile: CkksProfileId; case: string; repetition: number; durationMs: number }[] = []
const summaries: {
    profile: CkksProfileId
    case: string
    runs: number
    medianMs: number
    p95Ms: number
}[] = []
const artifacts: Record<string, unknown> = {}

async function measure(profile: CkksProfileId, name: string, run: () => Promise<unknown>) {
    const durations: number[] = []
    for (let i = 0; i < WARMUP_RUNS + MEASURED_RUNS; i++) {
        const start = performance.now()
        await run()
        const durationMs = performance.now() - start
        if (i < WARMUP_RUNS) continue
        durations.push(durationMs)
        raw.push({ profile, case: name, repetition: i - WARMUP_RUNS + 1, durationMs })
    }
    summaries.push({
        profile,
        case: name,
        runs: durations.length,
        medianMs: median(durations),
        p95Ms: nearestRankP95(durations),
    })
    saveResults()
    process.stderr.write(`selesai: ${profile} ${name} ${median(durations).toFixed(1)} ms\n`)
}

// Ditulis ulang setelah tiap kasus supaya hasil yang sudah diukur tidak hilang
// bila proses terhenti.
function saveResults() {
    const resultsDir = join(BACKEND_DIR, 'bench', 'results')
    mkdirSync(resultsDir, { recursive: true })
    const metadata = {
        nodeVersion: process.version,
        platform: platform(),
        osRelease: release(),
        cpuModel: cpus()[0].model,
        cpuCount: cpus().length,
        totalMemoryBytes: totalmem(),
        warmupRuns: WARMUP_RUNS,
        measuredRuns: MEASURED_RUNS,
        input: {
            topup: TOPUP_AMOUNT,
            product: PRODUCT.product_id,
            quantity: QUANTITY,
            discount: DISCOUNT.discount_code,
        },
    }
    writeFileSync(
        join(resultsDir, 'client-e2e.json'),
        JSON.stringify({ metadata, summaries, artifacts, raw }, null, 2),
    )
}

const encrypt = async (bundle: ClientAccountBundle, value: number) =>
    (await clientCrypto.encryptScalar(bundle, value)).ciphertextBase64

const decrypt = async (bundle: ClientAccountBundle, ct: string) =>
    (await clientCrypto.decryptScalar(bundle, ct)).rawValue

async function endToEndTopup(bundle: ClientAccountBundle) {
    const response = await api.topup({
        user_id: bundle.user_id,
        amount_ct_b64: await encrypt(bundle, TOPUP_AMOUNT),
    })
    return { response, balance: await decrypt(bundle, response.balance_ct_b64) }
}

async function endToEndTransact(bundle: ClientAccountBundle) {
    const metadata = await clientCrypto.encryptMetadataVector(
        bundle,
        PRODUCT.numeric_id,
        QUANTITY,
        DISCOUNT.numeric_id,
    )
    const response = await api.transact({
        user_id: bundle.user_id,
        product_id: PRODUCT.product_id,
        discount_code: DISCOUNT.discount_code,
        quantity_ct_b64: await encrypt(bundle, QUANTITY),
        metadata_ct_b64: metadata.ciphertextBase64,
    })
    return {
        response,
        bill: await decrypt(bundle, response.bill_ct_b64),
        balance: await decrypt(bundle, response.balance_ct_b64),
    }
}

describe.skipIf(!process.env.RUN_BENCH)('client and end-to-end benchmarks', () => {
    beforeAll(async () => {
        workDir = mkdtempSync(join(tmpdir(), 'cryptomart-bench-'))
        port = await freePort()
        await startServer()
    }, 60000)

    afterAll(async () => {
        if (server && server.exitCode === null) {
            const closed = new Promise(resolve => server!.once('exit', resolve))
            server.kill('SIGTERM')
            await closed
        }
        rmSync(workDir, { recursive: true, force: true })
    })

    it('measures both profiles and writes raw results', async () => {
        for (const profile of PROFILE_IDS) {
            await measure(profile, 'keygen', () =>
                clientCrypto.generateClientAccountBundle('bench-keygen', profile),
            )

            const bundle = await clientCrypto.generateClientAccountBundle(`bench-${profile}`, profile)
            const initialBalance = await encrypt(bundle, 0)
            await api.activate({
                user_id: bundle.user_id,
                ckks_profile: profile,
                params_b64: bundle.params_b64,
                public_key_b64: bundle.public_key_b64,
                relin_key_b64: bundle.relin_key_b64,
                initial_balance_ct_b64: initialBalance,
            })

            // Top up awal dan satu transaksi supaya saldo berada di level setelah Transact.
            await endToEndTopup(bundle)
            const first = await endToEndTransact(bundle)
            const afterTransact = first.response.balance_ct_b64

            await measure(profile, 'client_encrypt_scalar', () => encrypt(bundle, TOPUP_AMOUNT))
            await measure(profile, 'client_encrypt_metadata', () =>
                clientCrypto.encryptMetadataVector(
                    bundle,
                    PRODUCT.numeric_id,
                    QUANTITY,
                    DISCOUNT.numeric_id,
                ),
            )
            await measure(profile, 'client_decrypt_balance_after_transact', () =>
                decrypt(bundle, afterTransact),
            )
            await measure(profile, 'client_decrypt_bill', () =>
                decrypt(bundle, first.response.bill_ct_b64),
            )

            let expected = first.balance
            await measure(profile, 'end_to_end_topup', async () => {
                const result = await endToEndTopup(bundle)
                expected += TOPUP_AMOUNT
                expect(Math.abs(result.balance - expected)).toBeLessThan(MONETARY_ERROR_TOLERANCE)
                expected = result.balance
            })
            await measure(profile, 'end_to_end_transact', async () => {
                const result = await endToEndTransact(bundle)
                expected -= BILL
                expect(Math.abs(result.bill - BILL)).toBeLessThan(MONETARY_ERROR_TOLERANCE)
                expect(Math.abs(result.balance - expected)).toBeLessThan(MONETARY_ERROR_TOLERANCE)
                expected = result.balance
            })

            const size = (text: string) => Buffer.from(text, 'base64').length
            artifacts[profile] = {
                ...bundle.artifact_sizes,
                freshCiphertextBinaryBytes: size(initialBalance),
                freshCiphertextBase64Bytes: initialBalance.length,
                balanceAfterTransactBinaryBytes: size(afterTransact),
                balanceAfterTransactBase64Bytes: afterTransact.length,
                billCiphertextBinaryBytes: size(first.response.bill_ct_b64),
                billCiphertextBase64Bytes: first.response.bill_ct_b64.length,
            }
            saveResults()
        }

        expect(summaries).toHaveLength(PROFILE_IDS.length * 7)
    }, 3600000)
})
