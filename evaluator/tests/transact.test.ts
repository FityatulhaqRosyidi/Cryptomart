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
    }, 30000)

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
    }, 30000)
  }
)
