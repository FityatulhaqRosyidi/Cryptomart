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
    }, 60000)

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
    }, 60000)

    it('rejects malformed inputs without corrupting the evaluator context', async () => {
      const bundle = await generateClientAccountBundle('alice', profileId)
      const evaluatorContext = await loadEvaluatorContext(
        bundle.params_b64,
        bundle.public_key_b64,
        bundle.relin_key_b64
      )

      try {
        const balance = await encryptScalar(bundle, 50000)
        const nominal = await encryptScalar(bundle, 12345.67)
        const malformedB64 = 'definitely-not-valid-seal-ciphertext'

        await expect(
          evaluateTopup(
            evaluatorContext,
            balance.ciphertextBase64,
            malformedB64
          )
        ).rejects.toThrow()

        await expect(
          evaluateTopup(
            evaluatorContext,
            malformedB64,
            nominal.ciphertextBase64
          )
        ).rejects.toThrow()

        // A ciphertext can be structurally Base64-valid but truncated; node-seal
        // load behavior is observed here and may differ from format-only validation.
        const truncatedNominal =
          nominal.ciphertextBase64.slice(0, -128)
        try {
          await evaluateTopup(
            evaluatorContext,
            balance.ciphertextBase64,
            truncatedNominal
          )
          // U08: node-seal load accepted the Base64-valid truncated payload.
          console.log(`${profileId} truncated topup payload: load accepted`)
        } catch {
          // U08: node-seal load rejected the Base64-valid truncated payload.
          console.log(`${profileId} truncated topup payload: load rejected`)
        }

        // U08: distribute 20 character mutations across the nominal ciphertext.
        // Count load acceptance separately, then measure whether accepted payloads
        // produce a wrong top-up result after evaluation and frontend decryption.
        let rejectedMutations = 0
        let acceptedMutations = 0
        let wrongAcceptedResults = 0
        let largestAcceptedError = 0

        for (let i = 0; i < 20; i++) {
          const mutatedChars = nominal.ciphertextBase64.split('')
          const mutationIndex = Math.floor(
            (i + 0.5) * mutatedChars.length / 20
          )
          mutatedChars[mutationIndex] =
            mutatedChars[mutationIndex] === 'A' ? 'B' : 'A'
          const mutatedNominal = mutatedChars.join('')

          const loadedMutation =
            evaluatorContext.seal.CipherText()
          let acceptedByLoad = false
          try {
            loadedMutation.load(
              evaluatorContext.context,
              mutatedNominal
            )
            acceptedByLoad = true
          } catch {
            rejectedMutations++
          } finally {
            loadedMutation.delete()
          }

          if (!acceptedByLoad) continue

          acceptedMutations++
          try {
            const mutatedResult = await evaluateTopup(
              evaluatorContext,
              balance.ciphertextBase64,
              mutatedNominal
            )
            const decryptedMutated =
              await decryptScalar(bundle, mutatedResult)
            const mutatedError =
              Math.abs(decryptedMutated.rawValue - 62345.67)
            largestAcceptedError =
              Math.max(largestAcceptedError, mutatedError)
            if (mutatedError >= MONETARY_ERROR_TOLERANCE) {
              wrongAcceptedResults++
            }
          } catch {
            // load accepted, but evaluation could fail later; it is not counted
            // as a wrong plaintext result.
          }
        }

        console.log(
          `${profileId}: 20 mutasi, ${rejectedMutations} ditolak, ` +
          `${acceptedMutations} diterima, ${wrongAcceptedResults} menghasilkan nilai salah, ` +
          `selisih terbesar ${largestAcceptedError}`
        )
        expect(rejectedMutations + acceptedMutations).toBe(20)

        const validResult = await evaluateTopup(
          evaluatorContext,
          balance.ciphertextBase64,
          nominal.ciphertextBase64
        )
        const decrypted = await decryptScalar(bundle, validResult)
        expect(
          Math.abs(decrypted.rawValue - 62345.67)
        ).toBeLessThan(MONETARY_ERROR_TOLERANCE)
      } finally {
        evaluatorContext.dispose()
      }
    }, 60000)
  }
)
