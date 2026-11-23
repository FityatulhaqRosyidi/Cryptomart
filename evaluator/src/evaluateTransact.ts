import type { CipherText } from 'node-seal/implementation/cipher-text'
import type { PlainText } from 'node-seal/implementation/plain-text'
import type { EvaluatorContext } from './evaluatorContext'
import { alignCiphertexts } from './alignCiphertexts'
import {
  EvaluatorInputError,
  getEvaluatorErrorMessage,
  isEvaluatorScaleOrLevelError,
} from './evaluatorInputError'

export interface TransactResult {
  billB64: string
  balanceB64: string
}

function getLastCoeffPrime(
  context: EvaluatorContext['context'],
  parmsId: CipherText['parmsId']
): number {
  const coeffModulus =
    context.getContextData(parmsId).parms.coeffModulus
  const prime = coeffModulus[coeffModulus.length - 1]
  return typeof prime === 'bigint' ? Number(prime) : prime
}

export function evaluateTransact(
  evaluatorContext: EvaluatorContext,
  balanceB64: string,
  quantityB64: string,
  p: number,
  d: number,
  k: number
): TransactResult {
  const balance: CipherText = evaluatorContext.seal.CipherText()
  const quantity: CipherText = evaluatorContext.seal.CipherText()
  const cP: CipherText = evaluatorContext.seal.CipherText()
  const cDiscount: CipherText = evaluatorContext.seal.CipherText()
  const cK: CipherText = evaluatorContext.seal.CipherText()
  const plainP: PlainText = evaluatorContext.seal.PlainText()
  const plainDiscount: PlainText = evaluatorContext.seal.PlainText()
  const plainK: PlainText = evaluatorContext.seal.PlainText()

  let cU: CipherText | null = null
  let cV: CipherText | null = null
  let cT: CipherText | null = null
  let cB: CipherText | null = null
  let alignedK: { first: CipherText; second: CipherText } | null = null
  let alignedBalance: { first: CipherText; second: CipherText } | null = null

  try {
    try {
      balance.load(evaluatorContext.context, balanceB64)
      quantity.load(evaluatorContext.context, quantityB64)
    } catch (error) {
      throw new EvaluatorInputError(
        `Invalid Base64 ciphertext: ${getEvaluatorErrorMessage(error)}`
      )
    }
    const scale = quantity.scale
    const q1 = getLastCoeffPrime(
      evaluatorContext.context,
      quantity.parmsId
    )

    evaluatorContext.encoder.encode(
      Float64Array.from([p]),
      q1,
      plainP
    )
    evaluatorContext.encryptor.encrypt(plainP, cP)

    cU = evaluatorContext.seal.CipherText()
    evaluatorContext.evaluator.multiply(cP, quantity, cU)
    evaluatorContext.evaluator.relinearize(
      cU,
      evaluatorContext.relinKeys,
      cU
    )
    evaluatorContext.evaluator.rescaleToNext(cU, cU)
    const q2 = getLastCoeffPrime(
      evaluatorContext.context,
      cU.parmsId
    )

    evaluatorContext.encoder.encode(
      Float64Array.from([1 - d]),
      q2,
      plainDiscount
    )
    evaluatorContext.encryptor.encrypt(plainDiscount, cDiscount)
    evaluatorContext.evaluator.cipherModSwitchTo(
      cDiscount,
      cU.parmsId,
      cDiscount
    )

    cV = evaluatorContext.seal.CipherText()
    evaluatorContext.evaluator.multiply(
      cU,
      cDiscount,
      cV
    )
    evaluatorContext.evaluator.relinearize(
      cV,
      evaluatorContext.relinKeys,
      cV
    )
    evaluatorContext.evaluator.rescaleToNext(cV, cV)

    evaluatorContext.encoder.encode(
      Float64Array.from([k]),
      scale,
      plainK
    )
    evaluatorContext.encryptor.encrypt(plainK, cK)
    evaluatorContext.evaluator.cipherModSwitchTo(
      cK,
      cV.parmsId,
      cK
    )

    alignedK = alignCiphertexts(
      evaluatorContext.context,
      evaluatorContext.evaluator,
      cV,
      cK,
      false
    )
    cT = evaluatorContext.seal.CipherText()
    evaluatorContext.evaluator.sub(
      alignedK.first,
      alignedK.second,
      cT
    )

    alignedBalance = alignCiphertexts(
      evaluatorContext.context,
      evaluatorContext.evaluator,
      balance,
      cT,
      false
    )
    cB = evaluatorContext.seal.CipherText()
    evaluatorContext.evaluator.sub(
      alignedBalance.first,
      alignedBalance.second,
      cB
    )

    return {
      billB64: cT.save(evaluatorContext.seal.ComprModeType.zstd),
      balanceB64: cB.save(evaluatorContext.seal.ComprModeType.zstd),
    }
  } catch (error) {
    if (error instanceof EvaluatorInputError) throw error
    if (isEvaluatorScaleOrLevelError(error)) {
      throw new EvaluatorInputError(
        `Ciphertext scale or level mismatch: ${getEvaluatorErrorMessage(error)}`
      )
    }
    throw error
  } finally {
    if (alignedBalance) {
      alignedBalance.first.delete()
      alignedBalance.second.delete()
    }
    if (alignedK) {
      alignedK.first.delete()
      alignedK.second.delete()
    }
    if (cB) cB.delete()
    if (cT) cT.delete()
    if (cV) cV.delete()
    if (cU) cU.delete()
    plainK.delete()
    plainDiscount.delete()
    plainP.delete()
    cK.delete()
    cDiscount.delete()
    cP.delete()
    quantity.delete()
    balance.delete()
  }
}
