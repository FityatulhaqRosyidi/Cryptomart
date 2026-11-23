import { describe, expect, it } from 'vitest'
import { evaluateTopup } from '../src/evaluateTopup'
import { evaluateTransact } from '../src/evaluateTransact'
import { loadEvaluatorContext } from '../src/evaluatorContext'
import {
  decryptScalar,
  encryptScalar,
  generateClientAccountBundle,
} from '../../frontend/src/services/ckksService'

const MONETARY_ERROR_TOLERANCE = 0.05

describe('tamper resistance of encrypted balances', () => {
  it('allows a dishonest server to shift a balance by an encrypted constant', async () => {
    const alice = await generateClientAccountBundle(
      'alice',
      'standard_8192'
    )
    const evaluatorContext = await loadEvaluatorContext(
      alice.params_b64,
      alice.public_key_b64,
      alice.relin_key_b64
    )

    try {
      const balance = await encryptScalar(alice, 80000)
      const serverConstant = await encryptScalar(alice, 5000)
      const shiftedB64 = await evaluateTopup(
        evaluatorContext,
        balance.ciphertextBase64,
        serverConstant.ciphertextBase64
      )
      const decrypted = await decryptScalar(alice, shiftedB64)
      const error = Math.abs(decrypted.rawValue - 85000)

      console.log(
        `tamper balance shift: decrypted=${decrypted.rawValue}, ` +
        `reference=85000, error=${error}`
      )
      expect(error).toBeLessThan(MONETARY_ERROR_TOLERANCE)
    } finally {
      evaluatorContext.dispose()
    }
  }, 30000)

  it('allows a dishonest server to replay an older balance after a transaction', async () => {
    const alice = await generateClientAccountBundle(
      'alice',
      'standard_8192'
    )
    const evaluatorContext = await loadEvaluatorContext(
      alice.params_b64,
      alice.public_key_b64,
      alice.relin_key_b64
    )

    try {
      const balance = await encryptScalar(alice, 80000)
      const serverTopup = await encryptScalar(alice, 5000)
      const B0 = await evaluateTopup(
        evaluatorContext,
        balance.ciphertextBase64,
        serverTopup.ciphertextBase64
      )
      const quantity = await encryptScalar(alice, 2)

      const transaction = evaluateTransact(
        evaluatorContext,
        B0,
        quantity.ciphertextBase64,
        12500,
        0.1,
        500
      )
      const latestBalance = await decryptScalar(
        alice,
        transaction.balanceB64
      )
      const replayedBalance = await decryptScalar(alice, B0)
      const latestError = Math.abs(latestBalance.rawValue - 63000)
      const replayError = Math.abs(replayedBalance.rawValue - 85000)

      console.log(
        `tamper rollback: latest=${latestBalance.rawValue}, ` +
        `reference=63000, error=${latestError}; ` +
        `replayed=${replayedBalance.rawValue}, reference=85000, ` +
        `error=${replayError}`
      )
      expect(latestError).toBeLessThan(MONETARY_ERROR_TOLERANCE)
      expect(replayError).toBeLessThan(MONETARY_ERROR_TOLERANCE)
      expect(replayedBalance.rawValue).not.toBe(latestBalance.rawValue)
    } finally {
      evaluatorContext.dispose()
    }
  }, 30000)
})
