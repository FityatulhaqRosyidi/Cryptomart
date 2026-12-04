// Skenario U01-U06, U08, dan U10 terhadap server asli. Server dijalankan sebagai
// proses terpisah dengan basis data sementara, sedangkan sisi klien memakai modul
// kripto dan pemanggil REST yang sama dengan antarmuka web.
// U07 dan U09 diuji pada evaluator di u07.test.ts dan u09.test.ts.

import { spawn, type ChildProcess } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import * as clientCrypto from '../../../frontend/src/services/ckksService'
import { ApiError, createApiClient } from '../../../frontend/src/services/apiClient'
import { DEFAULT_DISCOUNTS, DEFAULT_PRODUCTS } from '../../../frontend/src/config/catalogDefaults'
import { CKKS_PROFILES, MONETARY_ERROR_TOLERANCE } from '../../../frontend/src/config/ckksProfiles'
import type { CkksProfileId, ClientAccountBundle } from '../../../frontend/src/types/cryptomart'
import { saveRecords, type ScenarioRecord } from './record'

// Batas galat ditetapkan sebelum pengujian dan sama dengan batas pada aplikasi.
const TOLERANCE = MONETARY_ERROR_TOLERANCE
const PROFILE_IDS: CkksProfileId[] = ['standard_8192', 'high_precision_16384']
const BACKEND_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

// ---------------------------------------------------------------- server

let workDir = ''
let port = 0
let server: ChildProcess | null = null
let serverOutput = ''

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
            DB_PATH: join(workDir, 'scenarios.sqlite'),
        },
        stdio: ['ignore', 'pipe', 'pipe'],
    })
    server = child

    await new Promise<void>((resolve, reject) => {
        let startOutput = ''
        const read = (chunk: Buffer) => {
            const text = chunk.toString()
            serverOutput += text
            startOutput += text
            if (startOutput.includes('Cryptomart API:')) resolve()
        }
        child.stdout!.on('data', read)
        child.stderr!.on('data', read)
        child.once('exit', code => reject(new Error(`Server berhenti (${code}): ${startOutput}`)))
    })
}

async function stopServer() {
    const child = server
    if (!child || child.exitCode !== null) return
    const closed = new Promise(resolve => child.once('exit', resolve))
    child.kill('SIGTERM')
    await closed
    server = null
}

const baseUrl = () => `http://127.0.0.1:${port}/api`
const api = createApiClient(() => ({ baseUrl: baseUrl() }))

async function rawPost(path: string, body: string) {
    const response = await fetch(`${baseUrl()}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
    })
    const parsed = (await response.json()) as { error?: string }
    return { status: response.status, error: parsed.error ?? '' }
}

async function statusOf(call: () => Promise<unknown>) {
    try {
        await call()
        return 200
    } catch (error) {
        if (error instanceof ApiError) return error.status
        throw error
    }
}

// ---------------------------------------------------------------- acuan

// Nilai acuan dihitung dengan bilangan bulat berskala 10^18 agar eksak.
const UNIT = 10n ** 18n
const micro = (value: number) => BigInt(Math.round(value * 1e6))
const exact = (value: number) => micro(value) * 10n ** 12n
const toNumber = (value: bigint) => Number(value) / Number(UNIT)

function product(id: string) {
    return DEFAULT_PRODUCTS.find(entry => entry.product_id === id)!
}

function discount(code: string) {
    return DEFAULT_DISCOUNTS.find(entry => entry.discount_code === code)!
}

function referenceBill(productId: string, quantity: number, code: string) {
    const p = micro(product(productId).unit_price)
    const q = micro(quantity)
    const factor = 1_000_000n - micro(discount(code).percentage_discount)
    return p * q * factor - exact(discount(code).fixed_cut)
}

function compare(raw: number, reference: bigint) {
    const expected = toNumber(reference)
    const absolute = Math.abs(raw - expected)
    const relative = reference === 0n ? null : absolute / Math.abs(expected)
    return {
        passed: absolute < TOLERANCE,
        text:
            `${raw} (acuan ${expected}, galat absolut ${absolute.toExponential(2)}, ` +
            `galat relatif ${relative === null ? 'tidak terdefinisi' : relative.toExponential(2)})`,
    }
}

// ---------------------------------------------------------------- klien

const decrypt = async (bundle: ClientAccountBundle, ct: string) =>
    (await clientCrypto.decryptScalar(bundle, ct)).rawValue

const encrypt = async (bundle: ClientAccountBundle, value: number) =>
    (await clientCrypto.encryptScalar(bundle, value)).ciphertextBase64

async function activationBody(bundle: ClientAccountBundle) {
    return {
        user_id: bundle.user_id,
        ckks_profile: bundle.profile_id,
        params_b64: bundle.params_b64,
        public_key_b64: bundle.public_key_b64,
        relin_key_b64: bundle.relin_key_b64,
        initial_balance_ct_b64: await encrypt(bundle, 0),
    }
}

async function activate(userId: string, profileId: CkksProfileId) {
    const bundle = await clientCrypto.generateClientAccountBundle(userId, profileId)
    await api.activate(await activationBody(bundle))
    return bundle
}

async function topup(bundle: ClientAccountBundle, amount: number) {
    return api.topup({ user_id: bundle.user_id, amount_ct_b64: await encrypt(bundle, amount) })
}

async function purchaseBody(
    bundle: ClientAccountBundle,
    productId: string,
    quantity: number,
    code: string,
) {
    const metadata = await clientCrypto.encryptMetadataVector(
        bundle,
        product(productId).numeric_id,
        quantity,
        discount(code).numeric_id,
    )
    return {
        user_id: bundle.user_id,
        product_id: productId,
        discount_code: code,
        quantity_ct_b64: await encrypt(bundle, quantity),
        metadata_ct_b64: metadata.ciphertextBase64,
    }
}

async function transact(
    bundle: ClientAccountBundle,
    productId: string,
    quantity: number,
    code: string,
) {
    return api.transact(await purchaseBody(bundle, productId, quantity, code))
}

// ---------------------------------------------------------------- pencatatan

const records: ScenarioRecord[] = []

type Meta = Pick<ScenarioRecord, 'skenario' | 'profil' | 'masukan' | 'langkah' | 'diharapkan'>
type Outcome = { passed: boolean; actual: string; observation?: boolean }

async function scenario(meta: Meta, run: () => Promise<Outcome>) {
    let outcome: Outcome
    try {
        outcome = await run()
    } catch (error) {
        records.push({ ...meta, aktual: `Galat: ${(error as Error).message}`, status: 'Gagal' })
        throw error
    }
    const status = !outcome.passed ? 'Gagal' : outcome.observation ? 'Tercatat' : 'Lulus'
    records.push({ ...meta, aktual: outcome.actual, status })
    expect(outcome.passed, outcome.actual).toBe(true)
}

beforeAll(async () => {
    workDir = mkdtempSync(join(tmpdir(), 'cryptomart-scenarios-'))
    port = await freePort()
    await startServer()
}, 60000)

afterAll(async () => {
    await stopServer()
    rmSync(workDir, { recursive: true, force: true })
    saveRecords(
        'skenario-sistem',
        records,
        `Skenario dijalankan terhadap server asli lewat HTTP dengan basis data sementara. ` +
            `Batas galat absolut ${TOLERANCE} ditetapkan sebelum pengujian. ` +
            `Nilai hasil dekripsi dicatat tanpa pembulatan.`,
    )
}, 60000)

// ---------------------------------------------------------------- skenario

describe.each(PROFILE_IDS)('skenario sistem %s', profileId => {
    const id = (name: string) => `${name}-${profileId}`
    const meta = (skenario: string, masukan: string, langkah: string, diharapkan: string): Meta => ({
        skenario,
        profil: profileId,
        masukan,
        langkah,
        diharapkan,
    })

    it('U01 aktivasi dan saldo awal', async () => {
        await scenario(
            meta('U01', 'Akun baru, ciphertext nol', 'Activate lalu CheckBalance', 'Saldo hasil dekripsi mendekati 0'),
            async () => {
                const user = await activate(id('u01'), profileId)
                const balance = await api.checkBalance(user.user_id)
                const result = compare(await decrypt(user, balance.balance_ct_b64), 0n)
                return { passed: result.passed, actual: `Saldo ${result.text}` }
            },
        )
    }, 180000)

    it('U02 persistensi kunci dan sesi', async () => {
        await scenario(
            meta(
                'U02',
                'Top up 100000, beli CAKE-STRW 2 dengan REF10_500',
                'Ekspor kunci ke berkas, matikan dan jalankan ulang server, muat ulang modul klien, impor berkas, CheckBalance dan GetTransact. Penutupan browser tidak dicakup',
                'Saldo dan riwayat tetap terdekripsi tanpa pembangkitan kunci baru',
            ),
            async () => {
                const user = await activate(id('u02'), profileId)
                await topup(user, 100000)
                const bought = await transact(user, 'CAKE-STRW', 2, 'REF10_500')

                const keyFile = join(workDir, `${user.user_id}.json`)
                const exported = {
                    user_id: user.user_id,
                    profile_id: user.profile_id,
                    params_b64: user.params_b64,
                    secret_key_b64: user.secret_key_b64,
                    public_key_b64: user.public_key_b64,
                    relin_key_b64: user.relin_key_b64,
                }
                writeFileSync(keyFile, JSON.stringify(exported), 'utf8')

                const oldPid = server!.pid
                await stopServer()
                await startServer()
                const newPid = server!.pid

                vi.resetModules()
                const restarted = await import('../../../frontend/src/services/ckksService')
                const file = JSON.parse(readFileSync(keyFile, 'utf8')) as typeof exported
                const imported = await restarted.validateAndMeasureImportedBundle(
                    file.user_id,
                    file.profile_id,
                    file.params_b64,
                    file.secret_key_b64,
                    file.public_key_b64,
                    file.relin_key_b64,
                )

                const balance = await api.checkBalance(imported.user_id)
                const history = await api.getTransactions(imported.user_id)
                const expectedBalance = exact(100000) - referenceBill('CAKE-STRW', 2, 'REF10_500')
                const balanceResult = compare(
                    (await restarted.decryptScalar(imported, balance.balance_ct_b64)).rawValue,
                    expectedBalance,
                )
                const entry = history.transactions[0]
                const billResult = compare(
                    (await restarted.decryptScalar(imported, entry.bill_ct_b64)).rawValue,
                    referenceBill('CAKE-STRW', 2, 'REF10_500'),
                )
                const sameKey = imported.secret_key_b64 === user.secret_key_b64

                return {
                    passed:
                        balanceResult.passed &&
                        billResult.passed &&
                        history.transactions.length === 1 &&
                        entry.transaction_id === bought.transaction_id &&
                        sameKey &&
                        imported.keygen_ms === 0 &&
                        oldPid !== newPid,
                    actual:
                        `Server dijalankan ulang (PID ${oldPid} menjadi ${newPid}). ` +
                        `Kunci rahasia sama: ${sameKey ? 'ya' : 'tidak'}. Saldo ${balanceResult.text}. ` +
                        `Riwayat ${history.transactions.length} transaksi, tagihan ${billResult.text}`,
                }
            },
        )
    }, 180000)

    it('U03 isolasi antarpengguna', async () => {
        await scenario(
            meta(
                'U03',
                'Dua akun. Akun A: top up 100000, beli CAKE-STRW 2 REF10_500. Akun B: top up 50000, beli TEA-EARL 1 NONE',
                'Transaksi tiap akun, GetTransact keduanya, lalu dekripsi saldo A dengan kunci B',
                'Riwayat terpisah dan kunci B tidak memulihkan saldo A',
            ),
            async () => {
                const alice = await activate(id('u03a'), profileId)
                const bob = await activate(id('u03b'), profileId)
                await topup(alice, 100000)
                await topup(bob, 50000)
                const boughtA = await transact(alice, 'CAKE-STRW', 2, 'REF10_500')
                const boughtB = await transact(bob, 'TEA-EARL', 1, 'NONE')

                const historyA = (await api.getTransactions(alice.user_id)).transactions
                const historyB = (await api.getTransactions(bob.user_id)).transactions
                const balanceA = (await api.checkBalance(alice.user_id)).balance_ct_b64
                const balanceB = (await api.checkBalance(bob.user_id)).balance_ct_b64
                const expectedA = exact(100000) - referenceBill('CAKE-STRW', 2, 'REF10_500')
                const ownA = compare(await decrypt(alice, balanceA), expectedA)
                const ownB = compare(
                    await decrypt(bob, balanceB),
                    exact(50000) - referenceBill('TEA-EARL', 1, 'NONE'),
                )

                let wrongKey: string
                let isolated: boolean
                try {
                    const raw = await decrypt(bob, balanceA)
                    isolated = !compare(raw, expectedA).passed
                    wrongKey = `menghasilkan angka ${raw} tanpa galat`
                } catch (error) {
                    isolated = true
                    wrongKey = `ditolak pustaka: ${(error as Error).message}`
                }

                const separated =
                    historyA.length === 1 &&
                    historyB.length === 1 &&
                    historyA[0].transaction_id === boughtA.transaction_id &&
                    historyB[0].transaction_id === boughtB.transaction_id

                return {
                    passed: separated && isolated && ownA.passed && ownB.passed,
                    actual:
                        `Riwayat terpisah: ${separated ? 'ya' : 'tidak'}. Saldo A ${ownA.text}. ` +
                        `Saldo B ${ownB.text}. Kunci B pada saldo A ${wrongKey}`,
                }
            },
        )
    }, 180000)

    it('U04 top up berulang', async () => {
        const amounts = [50000, 25000, 12345.67, 0.25, 999999.99]
        await scenario(
            meta('U04', `Nominal ${amounts.join(', ')}`, 'Topup berurutan, dekripsi saldo tiap langkah', 'Saldo sama dengan penjumlahan acuan'),
            async () => {
                const user = await activate(id('u04'), profileId)
                let reference = 0n
                let passed = true
                const steps: string[] = []
                for (const amount of amounts) {
                    const response = await topup(user, amount)
                    reference += exact(amount)
                    const result = compare(await decrypt(user, response.balance_ct_b64), reference)
                    passed &&= result.passed
                    steps.push(`+${amount}: ${result.text}`)
                }
                return { passed, actual: steps.join('; ') }
            },
        )
    }, 180000)

    it('U05 transaksi dan riwayat', async () => {
        const purchases = [
            ['CAKE-STRW', 2, 'REF10_500'],
            ['CAKE-MTC', 1, 'PERCENT15'],
            ['COFF-ESP', 2, 'FLAT2500'],
            ['TEA-EARL', 3, 'VIP20_1000'],
            ['CAKE-CHOC', 1, 'NONE'],
        ] as const
        await scenario(
            meta(
                'U05',
                `Top up 500000, lalu ${purchases.map(row => row.join(' ')).join(', ')}`,
                'Transact tiap baris, periksa tagihan dan saldo, lalu GetTransact',
                'Tagihan, saldo, dan seluruh riwayat sesuai acuan',
            ),
            async () => {
                const user = await activate(id('u05'), profileId)
                await topup(user, 500000)
                let reference = exact(500000)
                let passed = true
                const ids: string[] = []
                const steps: string[] = []

                for (const [productId, quantity, code] of purchases) {
                    const response = await transact(user, productId, quantity, code)
                    const bill = referenceBill(productId, quantity, code)
                    reference -= bill
                    const billResult = compare(await decrypt(user, response.bill_ct_b64), bill)
                    const balanceResult = compare(await decrypt(user, response.balance_ct_b64), reference)
                    passed &&= billResult.passed && balanceResult.passed
                    ids.push(response.transaction_id)
                    steps.push(`${productId} ${code}: tagihan ${billResult.text}, saldo ${balanceResult.text}`)
                }

                const history = (await api.getTransactions(user.user_id)).transactions
                let matched = 0
                for (const [index, entry] of history.entries()) {
                    const [productId, quantity, code] = purchases[index]
                    const meta = await clientCrypto.decryptMetadata(
                        user,
                        entry.metadata_ct_b64,
                        DEFAULT_PRODUCTS,
                        DEFAULT_DISCOUNTS,
                    )
                    const bill = compare(
                        await decrypt(user, entry.bill_ct_b64),
                        referenceBill(productId, quantity, code),
                    )
                    if (
                        entry.transaction_id === ids[index] &&
                        meta.productId === productId &&
                        meta.quantityRounded === quantity &&
                        meta.discountCode === code &&
                        meta.withinTolerance &&
                        bill.passed
                    ) {
                        matched++
                    }
                }
                passed &&= history.length === purchases.length && matched === purchases.length
                steps.push(`Riwayat: ${matched} dari ${history.length} entri sesuai urutan, metadata, dan tagihan`)
                return { passed, actual: steps.join('; ') }
            },
        )
    }, 180000)

    it('U06 saldo tidak mencukupi', async () => {
        await scenario(
            meta(
                'U06',
                'Saldo 10000, beli CAKE-CHOC 1 NONE (tagihan 25000)',
                'Transact lalu CheckBalance',
                'Server tetap mengurangi saldo dan klien membaca saldo negatif',
            ),
            async () => {
                const user = await activate(id('u06'), profileId)
                await topup(user, 10000)
                await transact(user, 'CAKE-CHOC', 1, 'NONE')
                const balance = await api.checkBalance(user.user_id)
                const raw = await decrypt(user, balance.balance_ct_b64)
                const result = compare(raw, exact(10000) - referenceBill('CAKE-CHOC', 1, 'NONE'))
                return {
                    passed: result.passed && raw < 0,
                    actual: `Transaksi diterima, saldo ${result.text}`,
                }
            },
        )
    }, 180000)

    it('U08 muatan dan ciphertext tidak valid', async () => {
        const user = await activate(id('u08'), profileId)
        await topup(user, 100000)
        await transact(user, 'CAKE-STRW', 1, 'NONE')
        const before = (await api.checkBalance(user.user_id)).balance_ct_b64
        const historyBefore = (await api.getTransactions(user.user_id)).transactions.length

        const amount = await encrypt(user, 1000)
        const purchase = await purchaseBody(user, 'CAKE-STRW', 1, 'NONE')
        const junk = randomBytes(256).toString('base64')
        const otherProfile = PROFILE_IDS.find(entry => entry !== profileId)!
        const stranger = await clientCrypto.generateClientAccountBundle(id('u08x'), otherProfile)
        const foreignAmount = await encrypt(stranger, 1000)

        const newcomer = await clientCrypto.generateClientAccountBundle(id('u08new'), profileId)
        const activation = await activationBody(newcomer)
        const seal = await clientCrypto.getSeal()
        const smallParams = seal.EncryptionParameters(seal.SchemeType.ckks)
        smallParams.setPolyModulusDegree(4096)
        const smallModulus = seal.CoeffModulus.Create(4096, Int32Array.from([36, 36, 37]))
        smallParams.setCoeffModulus(smallModulus)
        const outsideProfile = smallParams.save(seal.ComprModeType.zstd)
        smallModulus.delete()
        smallParams.delete()

        const json = JSON.stringify
        const cases: [string, string, string][] = [
            ['JSON terpotong', '/topup', '{"user_id":'],
            ['Tipe data salah', '/topup', json({ user_id: 123, amount_ct_b64: amount })],
            ['Field wajib hilang', '/topup', json({ user_id: user.user_id })],
            ['Field plaintext tambahan', '/topup', json({ user_id: user.user_id, amount_ct_b64: amount, amount: 1000 })],
            ['Base64 tidak valid', '/topup', json({ user_id: user.user_id, amount_ct_b64: '!!!bukan-base64!!!' })],
            ['Objek biner gagal dimuat', '/topup', json({ user_id: user.user_id, amount_ct_b64: junk })],
            ['Ciphertext dari profil lain', '/topup', json({ user_id: user.user_id, amount_ct_b64: foreignAmount })],
            ['Kuantitas gagal dimuat', '/transact', json({ ...purchase, quantity_ct_b64: junk })],
            ['Metadata gagal dimuat', '/transact', json({ ...purchase, metadata_ct_b64: junk })],
            ['Produk tidak dikenal', '/transact', json({ ...purchase, product_id: 'TIDAK-ADA' })],
            ['Kode diskon tidak dikenal', '/transact', json({ ...purchase, discount_code: 'TIDAK-ADA' })],
            ['Aktivasi dengan kunci publik rusak', '/activate', json({ ...activation, public_key_b64: junk })],
            ['Aktivasi menyertakan field kunci rahasia', '/activate', json({ ...activation, secret_key_b64: junk })],
            ['Aktivasi dengan parameter di luar profil', '/activate', json({ ...activation, params_b64: outsideProfile })],
        ]

        let allPassed = true
        for (const [name, path, body] of cases) {
            const response = await rawPost(path, body)
            const after = (await api.checkBalance(user.user_id)).balance_ct_b64
            const historyAfter = (await api.getTransactions(user.user_id)).transactions.length
            const unchanged = after === before && historyAfter === historyBefore
            const noNewAccount = (await statusOf(() => api.checkBalance(newcomer.user_id))) === 404
            const passed = response.status === 400 && unchanged && noNewAccount
            allPassed &&= passed
            records.push({
                ...meta('U08', name, `POST ${path}, lalu bandingkan saldo dan riwayat`, 'HTTP 400 tanpa perubahan data'),
                aktual:
                    `HTTP ${response.status} "${response.error}". Saldo dan riwayat ` +
                    `${unchanged ? 'tidak berubah' : 'BERUBAH'}`,
                status: passed ? 'Lulus' : 'Gagal',
            })
        }
        expect(allPassed, 'lihat baris U08 yang berstatus Gagal').toBe(true)

        // Perubahan byte yang masih dapat dimuat dicatat terpisah.
        await scenario(
            meta(
                'U08',
                'Ciphertext nominal 1000 dengan satu byte koefisien diubah',
                'Simpan tanpa kompresi, ubah satu byte, Topup pada akun terpisah',
                'Perilaku dicatat: validasi format tidak sama dengan deteksi manipulasi',
            ),
            async () => {
                const victim = await activate(id('u08t'), profileId)
                await topup(victim, 100000)
                const { context } = await clientCrypto.loadContextFromParamsBase64(
                    victim.params_b64,
                    CKKS_PROFILES[profileId].securityLevel,
                )
                const ct = seal.CipherText()
                ct.load(context, await encrypt(victim, 1000))
                const bytes = Buffer.from(ct.saveArray(seal.ComprModeType.none))
                bytes[bytes.length - 8] ^= 0x01
                ct.delete()
                context.delete()

                const response = await rawPost(
                    '/topup',
                    json({ user_id: victim.user_id, amount_ct_b64: bytes.toString('base64') }),
                )
                const balance = (await api.checkBalance(victim.user_id)).balance_ct_b64
                const raw = await decrypt(victim, balance)
                return {
                    passed: true,
                    observation: true,
                    actual:
                        `HTTP ${response.status}${response.error ? ` "${response.error}"` : ''}. ` +
                        `Saldo setelahnya ${raw} (acuan tanpa manipulasi 101000)`,
                }
            },
        )
    }, 180000)

    it('U10 akun belum aktif', async () => {
        const ghost = await clientCrypto.generateClientAccountBundle(id('u10'), profileId)
        const amount = await encrypt(ghost, 1000)
        const purchase = await purchaseBody(ghost, 'CAKE-STRW', 1, 'NONE')
        const calls: [string, () => Promise<unknown>][] = [
            ['CheckBalance', () => api.checkBalance(ghost.user_id)],
            ['Topup', () => api.topup({ user_id: ghost.user_id, amount_ct_b64: amount })],
            ['Transact', () => api.transact(purchase)],
            ['GetTransact', () => api.getTransactions(ghost.user_id)],
        ]
        await scenario(
            meta('U10', 'ID yang belum diaktifkan', calls.map(call => call[0]).join(', '), 'HTTP 404 sesuai dokumentasi, akun tidak terbentuk'),
            async () => {
                const statuses: string[] = []
                let passed = true
                for (const [name, call] of calls) {
                    const status = await statusOf(call)
                    passed &&= status === 404
                    statuses.push(`${name} HTTP ${status}`)
                }
                const stillMissing = (await statusOf(() => api.checkBalance(ghost.user_id))) === 404
                return {
                    passed: passed && stillMissing,
                    actual: `${statuses.join(', ')}. Akun ${stillMissing ? 'tetap tidak ada' : 'TERBENTUK'}`,
                }
            },
        )
    }, 180000)
})
