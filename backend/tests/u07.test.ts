import { afterAll, describe, expect, it } from 'vitest'
import { saveRecords, type ScenarioRecord } from './system/record'
import { loadEvaluatorContext } from '../src/evaluatorContext'
import {
  decryptScalar,
  encryptScalar,
  generateClientAccountBundle,
} from '../../frontend/src/services/ckksService'
import type { CkksProfileId } from '../../frontend/src/types/cryptomart'
import type { CipherText } from 'node-seal/implementation/cipher-text'

const MONETARY_ERROR_TOLERANCE = 0.05
const PROFILE_IDS: CkksProfileId[] = [
  'standard_8192',
  'high_precision_16384',
]

interface DepthRow {
  stage: number
  chainIndex: number | null
  log2Scale: number | null
  value: number | null
  error: number | null
  result: 'success' | 'library-error'
  message?: string
}

const RECORDS: ScenarioRecord[] = []

afterAll(() => {
  saveRecords(
    'u07-kedalaman',
    RECORDS,
    `Perkalian beruntun pada evaluator tanpa bootstrapping, nilai awal 1,5 dikalikan 1,1 tiap tahap. Batas galat absolut ${MONETARY_ERROR_TOLERANCE}.`
  )
})

function getLastCoeffPrime(
  context: Awaited<ReturnType<typeof loadEvaluatorContext>>['context'],
  parmsId: CipherText['parmsId']
): number {
  const coeffModulus =
    context.getContextData(parmsId).parms.coeffModulus
  const prime = coeffModulus[coeffModulus.length - 1]
  return typeof prime === 'bigint' ? Number(prime) : prime
}

describe.each(PROFILE_IDS)(
  'U07 multiplicative depth on %s',
  (profileId) => {
    it('measures the supported multiplication depth', async () => {
      const bundle = await generateClientAccountBundle('alice', profileId)
      const evaluatorContext = await loadEvaluatorContext(
        bundle.params_b64,
        bundle.public_key_b64,
        bundle.relin_key_b64
      )
      const rows: DepthRow[] = []
      let ct = evaluatorContext.seal.CipherText()

      try {
        const initial = await encryptScalar(bundle, 1.5)
        ct.load(evaluatorContext.context, initial.ciphertextBase64)

        for (let stage = 1; stage <= 4; stage++) {
          let fresh = evaluatorContext.seal.CipherText()
          try {
            const factor = await encryptScalar(bundle, 1.1)
            fresh.load(evaluatorContext.context, factor.ciphertextBase64)

            const q = getLastCoeffPrime(
              evaluatorContext.context,
              ct.parmsId
            )
            evaluatorContext.evaluator.cipherModSwitchTo(
              fresh,
              ct.parmsId,
              fresh
            )
            fresh.setScale(q)

            evaluatorContext.evaluator.multiply(ct, fresh, ct)
            evaluatorContext.evaluator.relinearize(
              ct,
              evaluatorContext.relinKeys,
              ct
            )
            evaluatorContext.evaluator.rescaleToNext(ct, ct)

            const chainIndex =
              evaluatorContext.context.getContextData(ct.parmsId).chainIndex
            const log2Scale = Math.log2(ct.scale)
            const ctB64 = ct.save(
              evaluatorContext.seal.ComprModeType.zstd
            )
            const decrypted = await decryptScalar(bundle, ctB64)
            const reference = 1.5 * Math.pow(1.1, stage)
            const error = Math.abs(decrypted.rawValue - reference)

            rows.push({
              stage,
              chainIndex,
              log2Scale,
              value: decrypted.rawValue,
              error,
              result: 'success',
            })
          } catch (error) {
            let chainIndex: number | null = null
            let log2Scale: number | null = null
            try {
              chainIndex =
                evaluatorContext.context.getContextData(ct.parmsId).chainIndex
              log2Scale = Math.log2(ct.scale)
            } catch {
              // Context data may be unavailable after a library exception.
            }
            const message =
              error instanceof Error ? error.message : String(error)
            rows.push({
              stage,
              chainIndex,
              log2Scale,
              value: null,
              error: null,
              result: 'library-error',
              message,
            })
          } finally {
            fresh.delete()
          }
        }

        console.log(`\nU07 ${profileId}`)
        console.log(
          'stage\tchainIndex\tlog2Scale\tvalue\terror\tresult'
        )
        for (const row of rows) {
          console.log(
            [
              row.stage,
              row.chainIndex ?? '-',
              row.log2Scale?.toFixed(6) ?? '-',
              row.value?.toPrecision(12) ?? '-',
              row.error?.toPrecision(12) ?? '-',
              row.result,
              row.message ?? '',
            ].join('\t')
          )
        }

        const stageThree = rows.find((row) => row.stage === 3)
        const stageFour = rows.find((row) => row.stage === 4)

        for (const row of rows) {
          RECORDS.push({
            skenario: 'U07',
            profil: profileId,
            masukan: `Perkalian ke-${row.stage}`,
            langkah: 'Multiply, relinearize, rescale',
            diharapkan: 'Level dan skala tercatat, penolakan pustaka atau galat melampaui batas saat kapasitas habis',
            aktual:
              `level ${row.chainIndex ?? '-'}, log2 skala ${row.log2Scale?.toFixed(6) ?? '-'}, ` +
              (row.result === 'success'
                ? `nilai ${row.value}, galat ${row.error?.toExponential(2)}`
                : `ditolak pustaka: ${row.message}`),
            status: 'Tercatat',
          })
        }

        if (profileId === 'standard_8192') {
          expect(
            stageThree?.result === 'success' &&
            stageThree.error !== null &&
            stageThree.error < MONETARY_ERROR_TOLERANCE
          ).toBe(false)
        } else {
          expect(stageThree?.result).toBe('success')
          expect(stageThree?.error).not.toBeNull()
          if (stageThree?.error !== null && stageThree?.error !== undefined) {
            expect(stageThree.error).toBeLessThan(
              MONETARY_ERROR_TOLERANCE
            )
          }
          expect(stageFour?.result).not.toBe('success')
        }
      } finally {
        ct.delete()
        evaluatorContext.dispose()
      }
    }, 60000)
  }
)
