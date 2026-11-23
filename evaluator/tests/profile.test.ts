import SEAL from 'node-seal'
import { describe, expect, it } from 'vitest'
import { loadEvaluatorContext } from '../src/evaluatorContext'
import { generateClientAccountBundle } from '../../frontend/src/services/ckksService'

describe('allowed CKKS profiles', () => {
  it.each([
    'standard_8192',
    'high_precision_16384',
  ] as const)('accepts %s parameters', async (profileId) => {
    const bundle = await generateClientAccountBundle('alice', profileId)

    const context = await loadEvaluatorContext(
      bundle.params_b64,
      bundle.public_key_b64,
      bundle.relin_key_b64
    )
    const polyModulusDegree = context.params.polyModulusDegree
    context.dispose()

    expect(polyModulusDegree).toBe(
      profileId === 'standard_8192' ? 8192 : 16384
    )
  }, 60000)

  it('rejects a safe parameter set outside the profile allowlist', async () => {
    const seal = await SEAL()
    const params = seal.EncryptionParameters(seal.SchemeType.ckks)
    params.setPolyModulusDegree(8192)
    const coeffModulus = seal.CoeffModulus.Create(
      8192,
      Int32Array.from([50, 40, 40, 50])
    )
    params.setCoeffModulus(coeffModulus)
    coeffModulus.delete()

    const paramsB64 = params.save(seal.ComprModeType.zstd)
    params.delete()

    await expect(
      loadEvaluatorContext(paramsB64, '', '')
    ).rejects.toThrow(/allowed profile/i)
  })

  it('rejects parameters that fail tc128 security validation', async () => {
    const seal = await SEAL()
    const params = seal.EncryptionParameters(seal.SchemeType.ckks)
    params.setPolyModulusDegree(4096)
    const coeffModulus = seal.CoeffModulus.Create(
      4096,
      Int32Array.from([60, 40, 40, 50])
    )
    params.setCoeffModulus(coeffModulus)
    coeffModulus.delete()

    const paramsB64 = params.save(seal.ComprModeType.zstd)
    params.delete()

    await expect(
      loadEvaluatorContext(paramsB64, '', '')
    ).rejects.toThrow(/security or parameter validation/i)
  })
})
