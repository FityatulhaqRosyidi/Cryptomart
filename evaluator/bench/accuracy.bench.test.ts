import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { loadEvaluatorContext } from '../src/evaluatorContext'
import { evaluateTopup } from '../src/evaluateTopup'
import { evaluateTransact } from '../src/evaluateTransact'
import {
  decryptScalar,
  encryptScalar,
  generateClientAccountBundle,
} from '../../frontend/src/services/ckksService'
import type { CkksProfileId } from '../../frontend/src/types/cryptomart'

const PROFILE_IDS: CkksProfileId[] = [
  'standard_8192',
  'high_precision_16384',
]
const TOLERANCE = 0.05

interface Operation {
  type: 'topup' | 'transact'
  nominal?: number
  quantity?: number
  discount: boolean
}

const SEQUENCES: Operation[][] = [
  [
    { type: 'topup', nominal: 12345.67, discount: false },
    { type: 'transact', quantity: 2, discount: false },
    { type: 'transact', quantity: 1, discount: true },
    { type: 'topup', nominal: 1000.25, discount: false },
    { type: 'transact', quantity: 3, discount: false },
    { type: 'topup', nominal: 500.5, discount: false },
    { type: 'transact', quantity: 1, discount: true },
    { type: 'topup', nominal: 2345.67, discount: false },
    { type: 'transact', quantity: 2, discount: true },
    { type: 'topup', nominal: 19.83, discount: false },
    { type: 'transact', quantity: 4, discount: false },
    { type: 'topup', nominal: 1234, discount: false },
    { type: 'transact', quantity: 1, discount: true },
    { type: 'topup', nominal: 10000, discount: false },
    { type: 'transact', quantity: 2, discount: false },
  ],
  [
    { type: 'topup', nominal: 1000.25, discount: false },
    { type: 'topup', nominal: 2345.67, discount: false },
    { type: 'transact', quantity: 3, discount: false },
    { type: 'transact', quantity: 1, discount: true },
    { type: 'topup', nominal: 500.5, discount: false },
    { type: 'transact', quantity: 2, discount: true },
    { type: 'topup', nominal: 12345.67, discount: false },
    { type: 'transact', quantity: 4, discount: false },
    { type: 'topup', nominal: 19.83, discount: false },
    { type: 'transact', quantity: 1, discount: true },
    { type: 'topup', nominal: 1234, discount: false },
    { type: 'transact', quantity: 2, discount: false },
    { type: 'topup', nominal: 10000, discount: false },
    { type: 'transact', quantity: 3, discount: true },
    { type: 'topup', nominal: 100.5, discount: false },
  ],
  [
    { type: 'transact', quantity: 1, discount: true },
    { type: 'topup', nominal: 500.5, discount: false },
    { type: 'transact', quantity: 2, discount: true },
    { type: 'topup', nominal: 12345.67, discount: false },
    { type: 'transact', quantity: 3, discount: false },
    { type: 'topup', nominal: 1000.25, discount: false },
    { type: 'transact', quantity: 1, discount: false },
    { type: 'topup', nominal: 2345.67, discount: false },
    { type: 'transact', quantity: 2, discount: false },
    { type: 'topup', nominal: 19.83, discount: false },
    { type: 'transact', quantity: 4, discount: true },
    { type: 'topup', nominal: 1234, discount: false },
    { type: 'transact', quantity: 1, discount: true },
    { type: 'topup', nominal: 10000, discount: false },
    { type: 'transact', quantity: 2, discount: false },
  ],
  [
    { type: 'topup', nominal: 10000, discount: false },
    { type: 'transact', quantity: 4, discount: false },
    { type: 'topup', nominal: 19.83, discount: false },
    { type: 'transact', quantity: 1, discount: true },
    { type: 'topup', nominal: 12345.67, discount: false },
    { type: 'transact', quantity: 2, discount: true },
    { type: 'topup', nominal: 1000.25, discount: false },
    { type: 'transact', quantity: 3, discount: false },
    { type: 'topup', nominal: 500.5, discount: false },
    { type: 'transact', quantity: 1, discount: false },
    { type: 'topup', nominal: 2345.67, discount: false },
    { type: 'transact', quantity: 2, discount: false },
    { type: 'topup', nominal: 1234, discount: false },
    { type: 'transact', quantity: 4, discount: true },
    { type: 'topup', nominal: 100.5, discount: false },
  ],
  [
    { type: 'transact', quantity: 2, discount: false },
    { type: 'transact', quantity: 1, discount: true },
    { type: 'topup', nominal: 1234, discount: false },
    { type: 'topup', nominal: 10000, discount: false },
    { type: 'transact', quantity: 3, discount: true },
    { type: 'topup', nominal: 500.5, discount: false },
    { type: 'transact', quantity: 1, discount: false },
    { type: 'topup', nominal: 12345.67, discount: false },
    { type: 'transact', quantity: 2, discount: true },
    { type: 'topup', nominal: 19.83, discount: false },
    { type: 'transact', quantity: 4, discount: false },
    { type: 'topup', nominal: 1000.25, discount: false },
    { type: 'transact', quantity: 1, discount: true },
    { type: 'topup', nominal: 2345.67, discount: false },
    { type: 'transact', quantity: 2, discount: false },
  ],
]

interface Fraction {
  numerator: bigint
  denominator: bigint
}

function gcd(a: bigint, b: bigint): bigint {
  let left = a < 0n ? -a : a
  let right = b < 0n ? -b : b
  while (right !== 0n) {
    const remainder = left % right
    left = right
    right = remainder
  }
  return left
}

function fraction(numerator: bigint, denominator = 1n): Fraction {
  if (denominator === 0n) throw new Error('Zero fraction denominator')
  if (denominator < 0n) {
    numerator = -numerator
    denominator = -denominator
  }
  const divisor = gcd(numerator, denominator)
  return {
    numerator: numerator / divisor,
    denominator: denominator / divisor,
  }
}

function fractionFromDecimal(value: number): Fraction {
  const text = value.toString()
  if (text.includes('e')) {
    return fraction(BigInt(Math.round(value * 1_000_000_000_000).toString()), 1_000_000_000_000n)
  }
  const [whole, decimal = ''] = text.split('.')
  const digits = (whole || '0') + decimal
  return fraction(
    BigInt(digits),
    10n ** BigInt(decimal.length)
  )
}

function addFractions(a: Fraction, b: Fraction): Fraction {
  return fraction(
    a.numerator * b.denominator + b.numerator * a.denominator,
    a.denominator * b.denominator
  )
}

function subtractFractions(a: Fraction, b: Fraction): Fraction {
  return fraction(
    a.numerator * b.denominator - b.numerator * a.denominator,
    a.denominator * b.denominator
  )
}

function multiplyFractions(a: Fraction, b: Fraction): Fraction {
  return fraction(
    a.numerator * b.numerator,
    a.denominator * b.denominator
  )
}

function fractionToDecimalString(value: Fraction): string {
  if (value.denominator === 1n) return value.numerator.toString()

  const sign = value.numerator < 0n ? '-' : ''
  const absolute = value.numerator < 0n ? -value.numerator : value.numerator
  const whole = absolute / value.denominator
  let remainder = absolute % value.denominator
  let decimals = ''

  for (let i = 0; i < 12 && remainder !== 0n; i++) {
    remainder *= 10n
    decimals += (remainder / value.denominator).toString()
    remainder %= value.denominator
  }

  return decimals
    ? `${sign}${whole}.${decimals}`
    : `${sign}${whole}`
}

function fractionToNumber(value: Fraction): number {
  return Number(value.numerator) / Number(value.denominator)
}

interface AccuracyRow {
  profile: CkksProfileId
  sequence: number
  operationCount: number
  operationIndex: number
  operation: 'topup' | 'transact-no-discount' | 'transact-discount'
  decryptedRaw: number
  referenceExact: string
  absoluteError: number
  relativeError: number | null
}

interface AccuracyOutput {
  metadata: {
    tolerance: number
    runsPerSequence: number
  }
  operationCounts: Record<string, number>
  rows: AccuracyRow[]
  largestAbsoluteError: Record<CkksProfileId, number>
  sequenceSummaries: Array<{
    profile: CkksProfileId
    sequence: number
    largestAbsoluteError: number
    lastOperationAbsoluteError: number
  }>
}

describe.skipIf(!process.env.RUN_BENCH)(
  'evaluator transaction accuracy benchmark',
  () => {
    it('measures five sequential operation sequences per profile', async () => {
      const rows: AccuracyRow[] = []
      const largestAbsoluteError: Record<CkksProfileId, number> = {
        standard_8192: 0,
        high_precision_16384: 0,
      }
      const operationCounts: Record<string, number> = {}
      const sequenceSummaries: AccuracyOutput['sequenceSummaries'] = []

      for (const profileId of PROFILE_IDS) {
        const bundle = await generateClientAccountBundle('alice', profileId)
        const evaluatorContext = await loadEvaluatorContext(
          bundle.params_b64,
          bundle.public_key_b64,
          bundle.relin_key_b64
        )

        try {
          for (let sequenceIndex = 0; sequenceIndex < SEQUENCES.length; sequenceIndex++) {
            const operations = SEQUENCES[sequenceIndex]
            const balanceResult = await encryptScalar(bundle, 100000)
            let balanceB64 = balanceResult.ciphertextBase64
            let reference = fraction(100000n)
            let sequenceLargestError = 0
            let lastOperationError = 0

            operationCounts[
              `${profileId}-sequence-${sequenceIndex + 1}`
            ] = operations.length

            for (let operationIndex = 0; operationIndex < operations.length; operationIndex++) {
              const operation = operations[operationIndex]

              if (operation.type === 'topup') {
                const nominal = operation.nominal as number
                const nominalCipher = await encryptScalar(bundle, nominal)
                balanceB64 = await evaluateTopup(
                  evaluatorContext,
                  balanceB64,
                  nominalCipher.ciphertextBase64
                )
                reference = addFractions(
                  reference,
                  fractionFromDecimal(nominal)
                )

                const decrypted = await decryptScalar(bundle, balanceB64)
                const referenceNumber = fractionToNumber(reference)
                const absoluteError =
                  Math.abs(decrypted.rawValue - referenceNumber)
                const relativeError =
                  referenceNumber === 0
                    ? null
                    : absoluteError / Math.abs(referenceNumber)

                rows.push({
                  profile: profileId,
                  sequence: sequenceIndex + 1,
                  operationCount: operations.length,
                  operationIndex: operationIndex + 1,
                  operation: 'topup',
                  decryptedRaw: decrypted.rawValue,
                  referenceExact: fractionToDecimalString(reference),
                  absoluteError,
                  relativeError,
                })
                largestAbsoluteError[profileId] =
                  Math.max(largestAbsoluteError[profileId], absoluteError)
                sequenceLargestError =
                  Math.max(sequenceLargestError, absoluteError)
                lastOperationError = absoluteError
              } else {
                const quantity = operation.quantity as number
                const quantityCipher = await encryptScalar(bundle, quantity)
                const discount = operation.discount
                const d = discount ? 0.1 : 0
                const result = evaluateTransact(
                  evaluatorContext,
                  balanceB64,
                  quantityCipher.ciphertextBase64,
                  12500,
                  d,
                  500
                )
                balanceB64 = result.balanceB64

                const quantityFraction =
                  fractionFromDecimal(quantity)
                const discountFactor = discount
                  ? fraction(9n, 10n)
                  : fraction(1n)
                const noDiscountBill = multiplyFractions(
                  fraction(12500n),
                  quantityFraction
                )
                const bill = subtractFractions(
                  multiplyFractions(noDiscountBill, discountFactor),
                  fraction(500n)
                )
                reference = subtractFractions(reference, bill)

                const decrypted = await decryptScalar(bundle, balanceB64)
                const referenceNumber = fractionToNumber(reference)
                const absoluteError =
                  Math.abs(decrypted.rawValue - referenceNumber)
                const relativeError =
                  referenceNumber === 0
                    ? null
                    : absoluteError / Math.abs(referenceNumber)

                rows.push({
                  profile: profileId,
                  sequence: sequenceIndex + 1,
                  operationCount: operations.length,
                  operationIndex: operationIndex + 1,
                  operation: discount
                    ? 'transact-discount'
                    : 'transact-no-discount',
                  decryptedRaw: decrypted.rawValue,
                  referenceExact: fractionToDecimalString(reference),
                  absoluteError,
                  relativeError,
                })
                largestAbsoluteError[profileId] =
                  Math.max(largestAbsoluteError[profileId], absoluteError)
                sequenceLargestError =
                  Math.max(sequenceLargestError, absoluteError)
                lastOperationError = absoluteError
              }
            }

            sequenceSummaries.push({
              profile: profileId,
              sequence: sequenceIndex + 1,
              largestAbsoluteError: sequenceLargestError,
              lastOperationAbsoluteError: lastOperationError,
            })
          }
        } finally {
          evaluatorContext.dispose()
        }
      }

      const benchDir = dirname(fileURLToPath(import.meta.url))
      const resultsDir = join(benchDir, 'results')
      mkdirSync(resultsDir, { recursive: true })
      const output: AccuracyOutput = {
        metadata: {
          tolerance: TOLERANCE,
          runsPerSequence: 1,
        },
        operationCounts,
        rows,
        largestAbsoluteError,
        sequenceSummaries,
      }
      writeFileSync(
        join(resultsDir, 'accuracy.json'),
        JSON.stringify(output, null, 2),
        'utf8'
      )

      console.log(
        `accuracy standard_8192 largest absolute error: ` +
        `${largestAbsoluteError.standard_8192}`
      )
      console.log(
        `accuracy high_precision_16384 largest absolute error: ` +
        `${largestAbsoluteError.high_precision_16384}`
      )
      for (const summary of sequenceSummaries) {
        console.log(
          `accuracy ${summary.profile} sequence ${summary.sequence}: ` +
          `largest absolute error=${summary.largestAbsoluteError}, ` +
          `last operation absolute error=${summary.lastOperationAbsoluteError}`
        )
      }

      for (const profileId of PROFILE_IDS) {
        const profileSummaries = sequenceSummaries.filter(
          (summary) => summary.profile === profileId
        )
        const largestSequenceError = Math.max(
          ...profileSummaries.map(
            (summary) => summary.largestAbsoluteError
          )
        )
        const lastErrors = profileSummaries.map(
          (summary) => summary.lastOperationAbsoluteError
        )
        const firstToLastTrend =
          lastErrors[lastErrors.length - 1] > lastErrors[0]
            ? 'naik'
            : lastErrors[lastErrors.length - 1] < lastErrors[0]
              ? 'turun'
              : 'tetap'

        console.log(
          `accuracy ${profileId} ringkasan: galat terbesar rangkaian=` +
          `${largestSequenceError}, tren galat operasi terakhir ` +
          `${lastErrors[0]} -> ${lastErrors[lastErrors.length - 1]} ` +
          `(${firstToLastTrend})`
        )
      }
      expect(rows).toHaveLength(
        PROFILE_IDS.length * SEQUENCES.reduce(
          (total, sequence) => total + sequence.length,
          0
        )
      )
    }, 300000)
  }
)
