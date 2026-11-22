import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { loadEvaluatorContext } from '../src/evaluatorContext'
import {
  decryptScalar,
  validateAndMeasureImportedBundle,
} from '../../frontend/src/services/ckksService'

describe('CKKS frontend/evaluator compatibility', () => {
  it('adds a frontend ciphertext and decrypts the result with frontend code', async () => {
    const fixturePath = fileURLToPath(new URL('./fixture.json', import.meta.url))
    const fixture = JSON.parse(readFileSync(fixturePath, 'utf8'))

    const evaluatorContext = await loadEvaluatorContext(
      fixture.params_b64,
      fixture.public_key_b64,
      fixture.relin_key_b64
    )

    const sourceCiphertext = evaluatorContext.seal.CipherText()
    const sumCiphertext = evaluatorContext.seal.CipherText()

    try {
      sourceCiphertext.load(evaluatorContext.context, fixture.ciphertext_50000_b64)
      evaluatorContext.evaluator.add(
        sourceCiphertext,
        sourceCiphertext,
        sumCiphertext
      )

      const sumBase64 = sumCiphertext.save(evaluatorContext.seal.ComprModeType.zstd)

      const restoredBundle = await validateAndMeasureImportedBundle(
        fixture.user_id,
        fixture.profile_id,
        fixture.params_b64,
        fixture.secret_key_b64,
        fixture.public_key_b64,
        fixture.relin_key_b64
      )
      const decrypted = await decryptScalar(restoredBundle, sumBase64)

      expect(Math.abs(decrypted.rawValue - 100000)).toBeLessThan(0.05)
    } finally {
      sumCiphertext.delete()
      sourceCiphertext.delete()
      evaluatorContext.dispose()
    }
  }, 20000)
})
