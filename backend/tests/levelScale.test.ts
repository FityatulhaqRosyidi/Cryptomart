import { afterAll, describe, expect, it } from 'vitest'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { CipherText } from 'node-seal/implementation/cipher-text'
import type { Evaluator } from 'node-seal/implementation/evaluator'
import { evaluateTopup } from '../src/evaluateTopup'
import { evaluateTransact } from '../src/evaluateTransact'
import {
  loadEvaluatorContext,
  type EvaluatorContext,
} from '../src/evaluatorContext'
import {
  decryptScalar,
  encryptScalar,
  generateClientAccountBundle,
} from '../../frontend/src/services/ckksService'
import type {
  ClientAccountBundle,
  CkksProfileId,
} from '../../frontend/src/types/cryptomart'

const TOLERANCE = 0.05

const PROFILES: {
  id: CkksProfileId
  freshLevel: number
  scaleBits: number
  largeTopupPasses: boolean
}[] = [
  { id: 'standard_8192', freshLevel: 2, scaleBits: 40, largeTopupPasses: false },
  { id: 'high_precision_16384', freshLevel: 3, scaleBits: 45, largeTopupPasses: true },
]

interface CipherState {
  level: number
  log2Scale: number
  size: number
}

interface Step extends CipherState {
  flow: string
  operation: string
}

const RESULTS: unknown[] = []

afterAll(() => {
  if (!process.env.RUN_BENCH) return
  const testDir = dirname(fileURLToPath(import.meta.url))
  const resultsDir = join(testDir, '..', 'bench', 'results')
  mkdirSync(resultsDir, { recursive: true })
  writeFileSync(
    join(resultsDir, 'level-scale.json'),
    JSON.stringify(RESULTS, null, 2) + '\n',
    'utf8'
  )
})

function stateOf(ctx: EvaluatorContext, ct: CipherText): CipherState {
  return {
    level: ctx.context.getContextData(ct.parmsId).chainIndex,
    log2Scale: Math.log2(ct.scale),
    size: ct.size,
  }
}

function load(ctx: EvaluatorContext, b64: string): CipherText {
  const ct = ctx.seal.CipherText()
  ct.load(ctx.context, b64)
  return ct
}

function stateOfB64(ctx: EvaluatorContext, b64: string): CipherState {
  const ct = load(ctx, b64)
  try {
    return stateOf(ctx, ct)
  } finally {
    ct.delete()
  }
}

// Membungkus evaluator agar keadaan ciphertext keluaran tiap operasi tercatat.
function traced(
  ctx: EvaluatorContext,
  record: (operation: string, state: CipherState) => void
): EvaluatorContext {
  const real = ctx.evaluator
  const destinationIndex = {
    multiply: 2,
    relinearize: 2,
    rescaleToNext: 1,
    cipherModSwitchTo: 2,
    add: 2,
    sub: 2,
  } as const
  const wrapped: Record<string, (...args: any[]) => void> = {}

  for (const [name, index] of Object.entries(destinationIndex)) {
    wrapped[name] = (...args: any[]) => {
      ;(real as any)[name](...args)
      record(name, stateOf(ctx, args[index]))
    }
  }

  return { ...ctx, evaluator: wrapped as unknown as Evaluator }
}

async function setup(profileId: CkksProfileId) {
  const bundle = await generateClientAccountBundle('alice', profileId)
  const ctx = await loadEvaluatorContext(
    bundle.params_b64,
    bundle.public_key_b64,
    bundle.relin_key_b64
  )
  return { bundle, ctx }
}

async function encrypt(bundle: ClientAccountBundle, value: number) {
  return (await encryptScalar(bundle, value)).ciphertextBase64
}

async function decrypt(bundle: ClientAccountBundle, b64: string) {
  return (await decryptScalar(bundle, b64)).rawValue
}

describe.each(PROFILES)(
  'level and scale on $id',
  ({ id, freshLevel, scaleBits, largeTopupPasses }) => {
    it('records level, scale, and size after every evaluator call', async () => {
      const { bundle, ctx } = await setup(id)
      const steps: Step[] = []
      let flow = ''
      const tracedContext = traced(ctx, (operation, state) => {
        steps.push({ flow, operation, ...state })
      })

      try {
        const balance = await encrypt(bundle, 100000)
        const quantity = await encrypt(bundle, 2)
        const fresh = stateOfB64(ctx, balance)

        flow = 'transact_with_discount'
        const first = evaluateTransact(
          tracedContext, balance, quantity, 12500, 0.1, 500
        )
        flow = 'topup_after_transact'
        const toppedUp = await evaluateTopup(
          tracedContext, first.balanceB64, await encrypt(bundle, 5000)
        )
        flow = 'transact_without_discount'
        const second = evaluateTransact(
          tracedContext, toppedUp, quantity, 12500, 0, 0
        )

        const outputs = [
          { name: 'bill_1', b64: first.billB64, expected: 22000 },
          { name: 'balance_1', b64: first.balanceB64, expected: 78000 },
          { name: 'balance_topup', b64: toppedUp, expected: 83000 },
          { name: 'balance_2', b64: second.balanceB64, expected: 58000 },
        ]
        const values = []
        for (const output of outputs) {
          const decrypted = await decrypt(bundle, output.b64)
          const state = stateOfB64(ctx, output.b64)
          values.push({
            name: output.name,
            expected: output.expected,
            decrypted,
            ...state,
          })

          expect(Math.abs(decrypted - output.expected)).toBeLessThan(TOLERANCE)
          expect(state.level).toBe(freshLevel - 2)
          expect(state.log2Scale).toBeCloseTo(scaleBits, 9)
          expect(state.size).toBe(2)
        }

        expect(fresh.level).toBe(freshLevel)
        expect(fresh.log2Scale).toBeCloseTo(scaleBits, 9)
        for (const step of steps) {
          expect(step.size).toBe(step.operation === 'multiply' ? 3 : 2)
        }

        const primes = Array.from(
          ctx.params.coeffModulus as unknown as ArrayLike<bigint>,
          (prime) => ({
            value: prime.toString(),
            bits: prime.toString(2).length,
          })
        )
        RESULTS.push({
          profile: id,
          case: 'level_scale',
          primes,
          slotCount: ctx.encoder.slotCount,
          maxCoeffModulusBitsTc128: ctx.seal.CoeffModulus.MaxBitCount(
            ctx.params.polyModulusDegree,
            ctx.seal.SecurityLevel.tc128
          ),
          fresh,
          steps,
          values,
        })
      } finally {
        ctx.dispose()
      }
    }, 120000)

    it('rejects addition when level or scale differs', async () => {
      const { bundle, ctx } = await setup(id)
      const sum = ctx.seal.CipherText()

      try {
        const balance = await encrypt(bundle, 100000)
        const transacted = evaluateTransact(
          ctx, balance, await encrypt(bundle, 1), 1000, 0, 0
        )
        const lower = load(ctx, transacted.balanceB64)
        const fresh = load(ctx, balance)
        const rescaled = load(ctx, balance)
        rescaled.setScale(rescaled.scale * 2)

        const messageOf = (run: () => void): string => {
          try {
            run()
            return 'accepted'
          } catch (error) {
            return String((error as Error)?.message ?? error)
          }
        }
        const differentLevel = messageOf(() =>
          ctx.evaluator.add(lower, fresh, sum)
        )
        const differentScale = messageOf(() =>
          ctx.evaluator.add(fresh, rescaled, sum)
        )

        expect(differentLevel).toContain('parameter mismatch')
        expect(differentScale).toContain('scale mismatch')
        RESULTS.push({
          profile: id,
          case: 'add_without_alignment',
          differentLevel,
          differentScale,
        })

        lower.delete()
        fresh.delete()
        rescaled.delete()
      } finally {
        sum.delete()
        ctx.dispose()
      }
    }, 60000)

    it('measures large topups on a balance that has been through Transact', async () => {
      const { bundle, ctx } = await setup(id)

      try {
        const transacted = evaluateTransact(
          ctx,
          await encrypt(bundle, 100000),
          await encrypt(bundle, 1),
          1000,
          0,
          0
        )

        for (const nominal of [1e9, 3e9]) {
          const result = await evaluateTopup(
            ctx, transacted.balanceB64, await encrypt(bundle, nominal)
          )
          const expected = nominal + 99000
          const decrypted = await decrypt(bundle, result)
          const error = Math.abs(decrypted - expected)
          const passed = error < TOLERANCE

          expect(passed).toBe(nominal === 1e9 || largeTopupPasses)
          RESULTS.push({
            profile: id,
            case: 'topup_after_transact_range',
            nominal,
            expected,
            decrypted,
            error,
            tolerance: TOLERANCE,
            passed,
          })
        }
      } finally {
        ctx.dispose()
      }
    }, 120000)
  }
)
