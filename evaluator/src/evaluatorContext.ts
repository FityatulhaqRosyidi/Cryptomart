import SEAL from 'node-seal'
import type { SEALLibrary } from 'node-seal/implementation/seal'
import type { CKKSEncoder } from 'node-seal/implementation/ckks-encoder'
import type { Context } from 'node-seal/implementation/context'
import type { EncryptionParameters } from 'node-seal/implementation/encryption-parameters'
import type { Encryptor } from 'node-seal/implementation/encryptor'
import type { Evaluator } from 'node-seal/implementation/evaluator'
import type { PublicKey } from 'node-seal/implementation/public-key'
import type { RelinKeys } from 'node-seal/implementation/relin-keys'
import allowedProfiles from '../profiles.json'
import {
  EvaluatorInputError,
  getEvaluatorErrorMessage,
} from './evaluatorInputError'

export interface EvaluatorContext {
  seal: SEALLibrary
  params: EncryptionParameters
  publicKey: PublicKey
  relinKeys: RelinKeys
  context: Context
  encryptor: Encryptor
  evaluator: Evaluator
  encoder: CKKSEncoder
  dispose: () => void
}

interface AllowedCkksProfile {
  id: string
  polyModulusDegree: number
  coeffModulusBitSizes: number[]
  scaleBits: number
}

function matchesAllowedProfile(
  seal: SEALLibrary,
  params: EncryptionParameters
): boolean {
  for (const profile of allowedProfiles as AllowedCkksProfile[]) {
    if (params.polyModulusDegree !== profile.polyModulusDegree) continue

    const coeffModulus = seal.CoeffModulus.Create(
      profile.polyModulusDegree,
      Int32Array.from(profile.coeffModulusBitSizes)
    )
    try {
      const allowedPrimes = coeffModulus.toArray() as BigUint64Array
      if (allowedPrimes.length !== params.coeffModulus.length) continue

      let matches = true
      for (let i = 0; i < allowedPrimes.length; i++) {
        const allowedPrime = allowedPrimes[i]
        const loadedPrime = params.coeffModulus[i]
        if (allowedPrime.toString() !== loadedPrime.toString()) {
          matches = false
          break
        }
      }
      if (matches) return true
    } finally {
      coeffModulus.delete()
    }
  }

  return false
}

export async function loadEvaluatorContext(
  paramsB64: string,
  publicKeyB64: string,
  relinKeyB64: string
): Promise<EvaluatorContext> {
  const seal = await SEAL()
  const params = seal.EncryptionParameters(seal.SchemeType.ckks)
  try {
    params.load(paramsB64)
  } catch (error) {
    params.delete()
    throw new EvaluatorInputError(
      `Invalid Base64 encryption parameters: ${getEvaluatorErrorMessage(error)}`
    )
  }

  let context
  try {
    context = seal.Context(params, true, seal.SecurityLevel.tc128)
  } catch (error) {
    params.delete()
    throw new EvaluatorInputError(
      `Invalid CKKS encryption parameters: ${getEvaluatorErrorMessage(error)}`
    )
  }
  if (!context.parametersSet()) {
    params.delete()
    context.delete()
    throw new EvaluatorInputError(
      'Invalid CKKS encryption parameters: security or parameter validation failed.'
    )
  }
  if (!matchesAllowedProfile(seal, params)) {
    params.delete()
    context.delete()
    throw new EvaluatorInputError(
      'CKKS encryption parameters are outside the allowed profile list.'
    )
  }

  const publicKey = seal.PublicKey()
  const relinKeys = seal.RelinKeys()

  try {
    publicKey.load(context, publicKeyB64)
    relinKeys.load(context, relinKeyB64)
  } catch (error) {
    publicKey.delete()
    relinKeys.delete()
    context.delete()
    params.delete()
    throw new EvaluatorInputError(
      `Invalid public key or relinearization key: ${getEvaluatorErrorMessage(error)}`
    )
  }

  const encryptor = seal.Encryptor(context, publicKey)
  const evaluator = seal.Evaluator(context)
  const encoder = seal.CKKSEncoder(context)

  let disposed = false
  return {
    seal,
    params,
    publicKey,
    relinKeys,
    context,
    encryptor,
    evaluator,
    encoder,
    dispose: () => {
      if (disposed) return
      disposed = true
      encoder.delete()
      evaluator.delete()
      encryptor.delete()
      relinKeys.delete()
      publicKey.delete()
      context.delete()
      params.delete()
    },
  }
}
