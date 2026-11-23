import { describe, expect, it } from 'vitest'
import { evaluateTransact } from '../src/evaluateTransact'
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
  'evaluateTransact on %s',
  (profileId) => {
    it('calculates bill 22000 and remaining balance 78000', async () => {
      const bundle = await generateClientAccountBundle('alice', profileId)
      const evaluatorContext = await loadEvaluatorContext(
        bundle.params_b64,
        bundle.public_key_b64,
        bundle.relin_key_b64
      )

      try {
        const balance = await encryptScalar(bundle, 100000)
        const quantity = await encryptScalar(bundle, 2)
        const result = evaluateTransact(
          evaluatorContext,
          balance.ciphertextBase64,
          quantity.ciphertextBase64,
          12500,
          0.1,
          500
        )
        const decryptedBill = await decryptScalar(bundle, result.billB64)
        const decryptedBalance = await decryptScalar(bundle, result.balanceB64)
        const billError = Math.abs(decryptedBill.rawValue - 22000)
        const balanceError = Math.abs(decryptedBalance.rawValue - 78000)

        console.log(
          `${profileId} transact reference errors: bill=${billError}, balance=${balanceError}`
        )
        expect(billError).toBeLessThan(MONETARY_ERROR_TOLERANCE)
        expect(balanceError).toBeLessThan(MONETARY_ERROR_TOLERANCE)
      } finally {
        evaluatorContext.dispose()
      }
    }, 60000)

    it('allows a negative balance when the bill exceeds the balance', async () => {
      const bundle = await generateClientAccountBundle('alice', profileId)
      const evaluatorContext = await loadEvaluatorContext(
        bundle.params_b64,
        bundle.public_key_b64,
        bundle.relin_key_b64
      )

      try {
        const balance = await encryptScalar(bundle, 100000)
        const quantity = await encryptScalar(bundle, 10)
        const result = evaluateTransact(
          evaluatorContext,
          balance.ciphertextBase64,
          quantity.ciphertextBase64,
          12500,
          0,
          500
        )
        const decryptedBill = await decryptScalar(bundle, result.billB64)
        const decryptedBalance = await decryptScalar(bundle, result.balanceB64)
        const billError = Math.abs(decryptedBill.rawValue - 124500)
        const balanceError = Math.abs(decryptedBalance.rawValue - -24500)

        console.log(
          `${profileId} overdraft reference errors: bill=${billError}, balance=${balanceError}`
        )
        expect(decryptedBalance.rawValue).toBeLessThan(0)
        expect(billError).toBeLessThan(MONETARY_ERROR_TOLERANCE)
        expect(balanceError).toBeLessThan(MONETARY_ERROR_TOLERANCE)
      } finally {
        evaluatorContext.dispose()
      }
    }, 60000)

    it('rejects malformed quantity and balance without corrupting the context', async () => {
      const bundle = await generateClientAccountBundle('alice', profileId)
      const evaluatorContext = await loadEvaluatorContext(
        bundle.params_b64,
        bundle.public_key_b64,
        bundle.relin_key_b64
      )

      try {
        const balance = await encryptScalar(bundle, 100000)
        const quantity = await encryptScalar(bundle, 2)
        const malformedB64 = 'definitely-not-valid-seal-ciphertext'

        expect(() =>
          evaluateTransact(
            evaluatorContext,
            balance.ciphertextBase64,
            malformedB64,
            12500,
            0.1,
            500
          )
        ).toThrow()

        expect(() =>
          evaluateTransact(
            evaluatorContext,
            malformedB64,
            quantity.ciphertextBase64,
            12500,
            0.1,
            500
          )
        ).toThrow()

        // Base64-valid but truncated quantity: the test records whether node-seal
        // load rejects it or accepts a malformed serialized payload.
        const truncatedQuantity =
          quantity.ciphertextBase64.slice(0, -128)
        try {
          evaluateTransact(
            evaluatorContext,
            balance.ciphertextBase64,
            truncatedQuantity,
            12500,
            0.1,
            500
          )
          // U08: node-seal load accepted the Base64-valid truncated payload.
          console.log(`${profileId} truncated quantity payload: load accepted`)
        } catch {
          // U08: node-seal load rejected the Base64-valid truncated payload.
          console.log(`${profileId} truncated quantity payload: load rejected`)
        }

        const mutatedChars = quantity.ciphertextBase64.split('')
        const mutationIndex = Math.floor(mutatedChars.length / 2)
        mutatedChars[mutationIndex] =
          mutatedChars[mutationIndex] === 'A' ? 'B' : 'A'
        try {
          evaluateTransact(
            evaluatorContext,
            balance.ciphertextBase64,
            mutatedChars.join(''),
            12500,
            0.1,
            500
          )
          // U08: Base64 syntax and node-seal loading are separate from
          // cryptographic integrity detection; record the observed behavior.
          console.log(`${profileId} mutated quantity payload: load accepted`)
        } catch {
          console.log(`${profileId} mutated quantity payload: load rejected`)
        }

        const validResult = evaluateTransact(
          evaluatorContext,
          balance.ciphertextBase64,
          quantity.ciphertextBase64,
          12500,
          0.1,
          500
        )
        const decryptedBill = await decryptScalar(
          bundle,
          validResult.billB64
        )
        const decryptedBalance = await decryptScalar(
          bundle,
          validResult.balanceB64
        )
        expect(
          Math.abs(decryptedBill.rawValue - 22000)
        ).toBeLessThan(MONETARY_ERROR_TOLERANCE)
        expect(
          Math.abs(decryptedBalance.rawValue - 78000)
        ).toBeLessThan(MONETARY_ERROR_TOLERANCE)
      } finally {
        evaluatorContext.dispose()
      }
    }, 60000)
  }
)
