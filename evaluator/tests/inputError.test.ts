import SEAL from 'node-seal'
import { describe, expect, it, vi } from 'vitest'
import { EvaluatorInputError } from '../src/evaluatorInputError'
import { loadEvaluatorContext } from '../src/evaluatorContext'
import { evaluateTopup } from '../src/evaluateTopup'
import { evaluateTransact } from '../src/evaluateTransact'
import {
  encryptScalar,
  generateClientAccountBundle,
} from '../../frontend/src/services/ckksService'

describe('EvaluatorInputError classification', () => {
  it('classifies malformed nominal and balance Base64 in topup', async () => {
    const alice = await generateClientAccountBundle(
      'alice',
      'standard_8192'
    )
    const context = await loadEvaluatorContext(
      alice.params_b64,
      alice.public_key_b64,
      alice.relin_key_b64
    )
    const balance = await encryptScalar(alice, 50000)
    const nominal = await encryptScalar(alice, 12345.67)

    try {
      await expect(
        evaluateTopup(
          context,
          balance.ciphertextBase64,
          'not-valid-base64'
        )
      ).rejects.toBeInstanceOf(EvaluatorInputError)

      await expect(
        evaluateTopup(
          context,
          'not-valid-base64',
          nominal.ciphertextBase64
        )
      ).rejects.toBeInstanceOf(EvaluatorInputError)
    } finally {
      context.dispose()
    }
  }, 30000)

  it('classifies malformed params, profile, security, and ciphertext load', async () => {
    await expect(
      loadEvaluatorContext('not-valid-params', '', '')
    ).rejects.toBeInstanceOf(EvaluatorInputError)

    const seal = await SEAL()
    const outsideParams = seal.EncryptionParameters(seal.SchemeType.ckks)
    outsideParams.setPolyModulusDegree(8192)
    const outsideCoeff = seal.CoeffModulus.Create(
      8192,
      Int32Array.from([50, 40, 40, 50])
    )
    outsideParams.setCoeffModulus(outsideCoeff)
    outsideCoeff.delete()
    const outsideParamsB64 = outsideParams.save(
      seal.ComprModeType.zstd
    )
    outsideParams.delete()

    await expect(
      loadEvaluatorContext(outsideParamsB64, '', '')
    ).rejects.toBeInstanceOf(EvaluatorInputError)

    const insecureParams = seal.EncryptionParameters(
      seal.SchemeType.ckks
    )
    insecureParams.setPolyModulusDegree(4096)
    const insecureCoeff = seal.CoeffModulus.Create(
      4096,
      Int32Array.from([60, 40, 40, 50])
    )
    insecureParams.setCoeffModulus(insecureCoeff)
    insecureCoeff.delete()
    const insecureParamsB64 = insecureParams.save(
      seal.ComprModeType.zstd
    )
    insecureParams.delete()

    await expect(
      loadEvaluatorContext(insecureParamsB64, '', '')
    ).rejects.toBeInstanceOf(EvaluatorInputError)

    const alice = await generateClientAccountBundle(
      'alice',
      'standard_8192'
    )
    const context = await loadEvaluatorContext(
      alice.params_b64,
      alice.public_key_b64,
      alice.relin_key_b64
    )
    try {
      expect(() =>
        evaluateTransact(
          context,
          'not-valid-ciphertext',
          'not-valid-ciphertext',
          12500,
          0.1,
          500
        )
      ).toThrow(EvaluatorInputError)
    } finally {
      context.dispose()
    }
  }, 30000)

  it('classifies mismatched ciphertext scales as input errors', async () => {
    const alice = await generateClientAccountBundle(
      'alice',
      'standard_8192'
    )
    const context = await loadEvaluatorContext(
      alice.params_b64,
      alice.public_key_b64,
      alice.relin_key_b64
    )

    try {
      const balance = await encryptScalar(alice, 100000)
      const quantity = await encryptScalar(alice, 2)
      const mismatchCt = context.seal.CipherText()
      try {
        mismatchCt.load(
          context.context,
          balance.ciphertextBase64
        )
        mismatchCt.setScale(mismatchCt.scale / 2)
        const mismatchB64 = mismatchCt.save(
          context.seal.ComprModeType.zstd
        )

        expect(() =>
          evaluateTransact(
            context,
            mismatchB64,
            quantity.ciphertextBase64,
            12500,
            0.1,
            500
          )
        ).toThrow(EvaluatorInputError)
      } finally {
        mismatchCt.delete()
      }
    } finally {
      context.dispose()
    }
  }, 30000)

  it('does not classify an ordinary internal error as input error', async () => {
    const alice = await generateClientAccountBundle(
      'alice',
      'standard_8192'
    )
    const context = await loadEvaluatorContext(
      alice.params_b64,
      alice.public_key_b64,
      alice.relin_key_b64
    )
    const balance = await encryptScalar(alice, 50000)
    const nominal = await encryptScalar(alice, 12345.67)

    try {
      vi.spyOn(context.evaluator, 'add').mockImplementation(() => {
        throw new Error('Internal evaluator failure')
      })

      await expect(
        evaluateTopup(
          context,
          balance.ciphertextBase64,
          nominal.ciphertextBase64
        )
      ).rejects.toEqual(
        expect.objectContaining({
          message: 'Internal evaluator failure',
        })
      )
    } finally {
      vi.restoreAllMocks()
      context.dispose()
    }
  }, 30000)

  it('does not classify a generic error containing level', async () => {
    const genericError =
      new Error('Internal processing level is unavailable')
    const classifierModule = await import(
      '../src/evaluatorInputError'
    )

    expect(
      classifierModule.isEvaluatorScaleOrLevelError(genericError)
    ).toBe(false)
  })

  it('recognizes the exact SEAL scale mismatch message', async () => {
    const alice = await generateClientAccountBundle(
      'alice',
      'standard_8192'
    )
    const context = await loadEvaluatorContext(
      alice.params_b64,
      alice.public_key_b64,
      alice.relin_key_b64
    )

    try {
      const first = context.seal.CipherText()
      const second = context.seal.CipherText()
      try {
        const firstEncrypted = await encryptScalar(alice, 1)
        const secondEncrypted = await encryptScalar(alice, 1)
        first.load(context.context, firstEncrypted.ciphertextBase64)
        second.load(context.context, secondEncrypted.ciphertextBase64)
        second.setScale(second.scale / 2)

        let sealMessage = ''
        try {
          const destination = context.seal.CipherText()
          try {
            context.evaluator.add(first, second, destination)
          } finally {
            destination.delete()
          }
        } catch (error) {
          sealMessage =
            error instanceof Error ? error.message : String(error)
        }

        expect(sealMessage).toBeTruthy()
        const classifierModule = await import(
          '../src/evaluatorInputError'
        )
        expect(
          classifierModule.isEvaluatorScaleOrLevelError(
            new Error(sealMessage)
          )
        ).toBe(true)
        console.log(`SEAL scale mismatch message: ${sealMessage}`)
      } finally {
        second.delete()
        first.delete()
      }
    } finally {
      context.dispose()
    }
  }, 30000)

  it('records exact SEAL parms and depth-boundary messages', async () => {
    const alice = await generateClientAccountBundle(
      'alice',
      'standard_8192'
    )
    const context = await loadEvaluatorContext(
      alice.params_b64,
      alice.public_key_b64,
      alice.relin_key_b64
    )

    try {
      const high = context.seal.CipherText()
      const low = context.seal.CipherText()
      try {
        const highEncrypted = await encryptScalar(alice, 1)
        high.load(context.context, highEncrypted.ciphertextBase64)
        context.evaluator.cipherModSwitchToNext(high, low)

        let parmsMessage = ''
        try {
          const destination = context.seal.CipherText()
          try {
            context.evaluator.add(high, low, destination)
          } finally {
            destination.delete()
          }
        } catch (error) {
          parmsMessage =
            error instanceof Error ? error.message : String(error)
        }
        console.log(`SEAL parms/level mismatch message: ${parmsMessage}`)
      } finally {
        low.delete()
        high.delete()
      }

      const depth = context.seal.CipherText()
      try {
        const first = await encryptScalar(alice, 1.5)
        depth.load(context.context, first.ciphertextBase64)
        let depthMessage = ''
        try {
          for (let stage = 1; stage <= 4; stage++) {
            const freshEncrypted = await encryptScalar(alice, 1.1)
            const fresh = context.seal.CipherText()
            try {
              fresh.load(
                context.context,
                freshEncrypted.ciphertextBase64
              )
              context.evaluator.cipherModSwitchTo(
                fresh,
                depth.parmsId,
                fresh
              )
              context.evaluator.multiply(depth, fresh, depth)
              context.evaluator.relinearize(
                depth,
                context.relinKeys,
                depth
              )
              context.evaluator.rescaleToNext(depth, depth)
            } finally {
              fresh.delete()
            }
          }
        } catch (error) {
          depthMessage =
            error instanceof Error ? error.message : String(error)
        }
        console.log(`SEAL depth-boundary message: ${depthMessage}`)
      } finally {
        depth.delete()
      }
    } finally {
      context.dispose()
    }
  }, 60000)
})
