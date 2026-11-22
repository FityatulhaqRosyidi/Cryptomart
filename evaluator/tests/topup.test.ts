import { describe, expect, it } from 'vitest'
import { evaluateTopup } from '../src/evaluateTopup'
import { loadEvaluatorContext } from '../src/evaluatorContext'
import {
  decryptScalar,
  encryptScalar,
  generateClientAccountBundle,
} from '../../frontend/src/services/ckksService'
import type { CkksProfileId } from '../../frontend/src/types/cryptomart'

const MONETARY_ERROR_TOLERANCE = 0.05
const CKKS_PROFILE_IDS: CkksProfileId[] = [
  'standard_8192',
  'high_precision_16384',
]

describe.each(CKKS_PROFILE_IDS)(
  'evaluateTopup on %s',
  (profileId) => {
    it('adds 50000 and 12345.67 in memory', async () => {
      const bundle = await generateClientAccountBundle('alice', profileId)
      const evaluatorContext = await loadEvaluatorContext(
        bundle.params_b64,
        bundle.public_key_b64,
        bundle.relin_key_b64
      )

      try {
        const initialBalance = await encryptScalar(bundle, 50000)
        const nominal = await encryptScalar(bundle, 12345.67)
        const resultB64 = await evaluateTopup(
          evaluatorContext,
          initialBalance.ciphertextBase64,
          nominal.ciphertextBase64
        )
        const decrypted = await decryptScalar(bundle, resultB64)
        const error = Math.abs(decrypted.rawValue - 62345.67)

        console.log(`${profileId} topup reference error: ${error}`)
        expect(error).toBeLessThan(MONETARY_ERROR_TOLERANCE)
      } finally {
        evaluatorContext.dispose()
      }
    }, 30000)

    it('handles sequential topups in memory', async () => {
      const bundle = await generateClientAccountBundle('alice', profileId)
      const evaluatorContext = await loadEvaluatorContext(
        bundle.params_b64,
        bundle.public_key_b64,
        bundle.relin_key_b64
      )

      try {
        let balanceB64 = (
          await encryptScalar(bundle, 50000)
        ).ciphertextBase64
        let expected = 50000
        const topups = [1000, 2345.67, 500.5, 1234, 19.83]

        for (const topup of topups) {
          const nominal = await encryptScalar(bundle, topup)
          const resultB64 = await evaluateTopup(
            evaluatorContext,
            balanceB64,
            nominal.ciphertextBase64
          )
          balanceB64 = resultB64
          expected += topup
          const decrypted = await decryptScalar(bundle, resultB64)
          const error = Math.abs(decrypted.rawValue - expected)

          console.log(`${profileId} sequential topup error: ${error}`)
          expect(error).toBeLessThan(MONETARY_ERROR_TOLERANCE)
        }
      } finally {
        evaluatorContext.dispose()
      }
    }, 30000)
  }
)
