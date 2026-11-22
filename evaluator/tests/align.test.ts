import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { alignCiphertexts } from '../src/alignCiphertexts'
import { loadEvaluatorContext } from '../src/evaluatorContext'
import {
  decryptScalar,
  encryptScalar,
  validateAndMeasureImportedBundle,
} from '../../frontend/src/services/ckksService'

describe('CKKS ciphertext alignment', () => {
  it('aligns different modulus levels and scales before addition', async () => {
    const fixturePath = fileURLToPath(new URL('./fixture.json', import.meta.url))
    const fixture = JSON.parse(readFileSync(fixturePath, 'utf8'))

    const evaluatorContext = await loadEvaluatorContext(
      fixture.params_b64,
      fixture.public_key_b64,
      fixture.relin_key_b64
    )

    const highLevelCiphertext = evaluatorContext.seal.CipherText()
    const loweredCiphertext = evaluatorContext.seal.CipherText()
    const directSum = evaluatorContext.seal.CipherText()
    let alignedCiphertexts: ReturnType<typeof alignCiphertexts> | null = null
    let alignedSum: ReturnType<typeof evaluatorContext.seal.CipherText> | null = null

    try {
      highLevelCiphertext.load(
        evaluatorContext.context,
        fixture.ciphertext_50000_b64
      )
      evaluatorContext.evaluator.cipherModSwitchToNext(
        highLevelCiphertext,
        loweredCiphertext
      )

      const frontendBundle = await validateAndMeasureImportedBundle(
        fixture.user_id,
        fixture.profile_id,
        fixture.params_b64,
        fixture.secret_key_b64,
        fixture.public_key_b64,
        fixture.relin_key_b64
      )
      const otherCiphertext = await encryptScalar(frontendBundle, 12345.67)
      const otherLoadedCiphertext = evaluatorContext.seal.CipherText()

      try {
        otherLoadedCiphertext.load(
          evaluatorContext.context,
          otherCiphertext.ciphertextBase64
        )

        expect(() => {
          evaluatorContext.evaluator.add(
            loweredCiphertext,
            otherLoadedCiphertext,
            directSum
          )
        }).toThrow()

        alignedCiphertexts = alignCiphertexts(
          evaluatorContext.context,
          evaluatorContext.evaluator,
          loweredCiphertext,
          otherLoadedCiphertext
        )
        alignedSum = evaluatorContext.seal.CipherText()
        evaluatorContext.evaluator.add(
          alignedCiphertexts.first,
          alignedCiphertexts.second,
          alignedSum
        )

        const sumBase64 = alignedSum.save(
          evaluatorContext.seal.ComprModeType.zstd
        )
        const restoredBundle = await validateAndMeasureImportedBundle(
          fixture.user_id,
          fixture.profile_id,
          fixture.params_b64,
          fixture.secret_key_b64,
          fixture.public_key_b64,
          fixture.relin_key_b64
        )
        const decrypted = await decryptScalar(restoredBundle, sumBase64)

        expect(Math.abs(decrypted.rawValue - 62345.67)).toBeLessThan(0.05)
      } finally {
        if (alignedCiphertexts) {
          alignedCiphertexts.first.delete()
          alignedCiphertexts.second.delete()
        }
        if (alignedSum) alignedSum.delete()
        otherLoadedCiphertext.delete()
      }
    } finally {
      directSum.delete()
      loweredCiphertext.delete()
      highLevelCiphertext.delete()
      evaluatorContext.dispose()
    }
  }, 20000)
})
