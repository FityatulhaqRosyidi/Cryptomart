import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  decryptScalar,
  encryptScalar,
  generateClientAccountBundle,
  validateAndMeasureImportedBundle,
} from '../../frontend/src/services/ckksService'

describe('CKKS evaluator fixture', () => {
  it('creates and reloads the alice fixture JSON', async () => {
    const fixturePath = fileURLToPath(new URL('./fixture.json', import.meta.url))

    if (!existsSync(fixturePath)) {
      const bundle = await generateClientAccountBundle('alice', 'standard_8192')
      const zeroCiphertext = await encryptScalar(bundle, 0)
      const fiftyThousandCiphertext = await encryptScalar(bundle, 50000)
      const fixture = {
        user_id: bundle.user_id,
        profile_id: bundle.profile_id,
        params_b64: bundle.params_b64,
        public_key_b64: bundle.public_key_b64,
        relin_key_b64: bundle.relin_key_b64,
        secret_key_b64: bundle.secret_key_b64,
        ciphertext_0_b64: zeroCiphertext.ciphertextBase64,
        ciphertext_50000_b64: fiftyThousandCiphertext.ciphertextBase64,
      }
      writeFileSync(fixturePath, JSON.stringify(fixture, null, 2), 'utf8')
    }

    const reloaded = JSON.parse(readFileSync(fixturePath, 'utf8'))
    expect(reloaded.user_id).toBe('alice')
    expect(reloaded.profile_id).toBe('standard_8192')
    expect(reloaded.params_b64).toBeTruthy()
    expect(reloaded.public_key_b64).toBeTruthy()
    expect(reloaded.relin_key_b64).toBeTruthy()
    expect(reloaded.secret_key_b64).toBeTruthy()
    expect(reloaded.ciphertext_0_b64).toBeTruthy()
    expect(reloaded.ciphertext_50000_b64).toBeTruthy()

    const restoredBundle = await validateAndMeasureImportedBundle(
      reloaded.user_id,
      reloaded.profile_id,
      reloaded.params_b64,
      reloaded.secret_key_b64,
      reloaded.public_key_b64,
      reloaded.relin_key_b64
    )
    const decryptedZero = await decryptScalar(restoredBundle, reloaded.ciphertext_0_b64)
    const decryptedFiftyThousand = await decryptScalar(
      restoredBundle,
      reloaded.ciphertext_50000_b64
    )

    expect(Math.abs(decryptedZero.rawValue)).toBeLessThan(0.05)
    expect(Math.abs(decryptedFiftyThousand.rawValue - 50000)).toBeLessThan(0.05)
  }, 20000)
})