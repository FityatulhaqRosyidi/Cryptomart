import { afterAll, describe, expect, it } from 'vitest'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { evaluateTopup } from '../src/evaluateTopup'
import { evaluateTransact } from '../src/evaluateTransact'
import { loadEvaluatorContext } from '../src/evaluatorContext'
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
const VALUE_LIST = [1e5, 1e9, 2e9, 3e9, 4e9, 1e10, 1e11, 1e13, 1e15]
const TOLERANCE = 0.05

interface RangeRow {
  value: number
  largestError: number
  passed: boolean
}

interface ValueRangeResult {
  profile: CkksProfileId
  case: 'Transact' | 'Topup'
  value: number
  largestError: number
  passed: boolean
}

const VALUE_RANGE_RESULTS: ValueRangeResult[] = []

function writeValueRangeResults() {
  const testDir = dirname(fileURLToPath(import.meta.url))
  const resultsDir = join(testDir, '..', 'bench', 'results')
  mkdirSync(resultsDir, { recursive: true })
  writeFileSync(
    join(resultsDir, 'value-range.json'),
    JSON.stringify(VALUE_RANGE_RESULTS, null, 2),
    'utf8'
  )
}

function printTable(
  profileId: CkksProfileId,
  caseName: string,
  rows: RangeRow[]
) {
  console.log(`\nVALUE RANGE ${profileId} ${caseName}`)
  console.log('nilai\tgalat terbesar\tlolos')
  for (const row of rows) {
    console.log(
      `${row.value}\t${row.largestError}\t${row.passed ? 'lolos' : 'gagal'}`
    )
  }
}

function summarize(
  rows: RangeRow[]
): { largestPass: number | null; smallestFail: number | null } {
  const passing = rows.filter((row) => row.passed)
  const failing = rows.filter((row) => !row.passed)
  return {
    largestPass:
      passing.length > 0
        ? Math.max(...passing.map((row) => row.value))
        : null,
    smallestFail:
      failing.length > 0
        ? Math.min(...failing.map((row) => row.value))
        : null,
  }
}

afterAll(() => {
  if (process.env.RUN_BENCH) {
    writeValueRangeResults()
  }
})

describe.each(PROFILE_IDS)(
  'value range on %s',
  (profileId) => {
    it('measures Transact at the given balance values', async () => {
      const bundle = await generateClientAccountBundle('alice', profileId)
      const evaluatorContext = await loadEvaluatorContext(
        bundle.params_b64,
        bundle.public_key_b64,
        bundle.relin_key_b64
      )
      const rows: RangeRow[] = []

      try {
        for (const initialBalance of VALUE_LIST) {
          let largestError = 0
          let passed = true

          for (let repetition = 0; repetition < 1; repetition++) {
            const balance = await encryptScalar(
              bundle,
              initialBalance
            )
            const quantity = await encryptScalar(bundle, 1)
            const result = evaluateTransact(
              evaluatorContext,
              balance.ciphertextBase64,
              quantity.ciphertextBase64,
              1000,
              0,
              0
            )

            const decryptedBill = await decryptScalar(
              bundle,
              result.billB64
            )
            const decryptedBalance = await decryptScalar(
              bundle,
              result.balanceB64
            )
            const billError =
              Math.abs(decryptedBill.rawValue - 1000)
            const balanceError =
              Math.abs(
                decryptedBalance.rawValue -
                (initialBalance - 1000)
              )
            const runError = Math.max(billError, balanceError)

            largestError = Math.max(largestError, runError)
          }

          passed = largestError < TOLERANCE
          rows.push({
            value: initialBalance,
            largestError,
            passed,
          })
        }

        printTable(profileId, 'Transact', rows)
        for (const row of rows) {
          VALUE_RANGE_RESULTS.push({
            profile: profileId,
            case: 'Transact',
            value: row.value,
            largestError: row.largestError,
            passed: row.passed,
          })
        }
        const summary = summarize(rows)
        console.log(
          `${profileId} Transact ringkasan: terbesar lolos=${summary.largestPass}, terkecil gagal=${summary.smallestFail}`
        )

        const row100k = rows.find((row) => row.value === 1e5)
        expect(row100k?.passed).toBe(true)
      } finally {
        evaluatorContext.dispose()
      }
    }, 120000)

    it('measures Topup at the given nominal values', async () => {
      const bundle = await generateClientAccountBundle('alice', profileId)
      const evaluatorContext = await loadEvaluatorContext(
        bundle.params_b64,
        bundle.public_key_b64,
        bundle.relin_key_b64
      )
      const rows: RangeRow[] = []

      try {
        for (const nominalValue of VALUE_LIST) {
          let largestError = 0
          let passed = true

          for (let repetition = 0; repetition < 1; repetition++) {
            const initialBalance = await encryptScalar(bundle, 0)
            const nominal = await encryptScalar(
              bundle,
              nominalValue
            )
            const result = await evaluateTopup(
              evaluatorContext,
              initialBalance.ciphertextBase64,
              nominal.ciphertextBase64
            )
            const decrypted = await decryptScalar(bundle, result)
            const error =
              Math.abs(decrypted.rawValue - nominalValue)
            largestError = Math.max(largestError, error)
          }

          passed = largestError < TOLERANCE
          rows.push({
            value: nominalValue,
            largestError,
            passed,
          })
        }

        printTable(profileId, 'Topup', rows)
        for (const row of rows) {
          VALUE_RANGE_RESULTS.push({
            profile: profileId,
            case: 'Topup',
            value: row.value,
            largestError: row.largestError,
            passed: row.passed,
          })
        }
        const summary = summarize(rows)
        console.log(
          `${profileId} Topup ringkasan: terbesar lolos=${summary.largestPass}, terkecil gagal=${summary.smallestFail}`
        )

        const row100k = rows.find((row) => row.value === 1e5)
        expect(row100k?.passed).toBe(true)
      } finally {
        evaluatorContext.dispose()
      }
    }, 120000)
  }
)
