import type { CipherText } from 'node-seal/implementation/cipher-text'
import type { Context } from 'node-seal/implementation/context'
import type { Evaluator } from 'node-seal/implementation/evaluator'

export interface AlignedCiphertexts {
  first: CipherText
  second: CipherText
}

export function alignCiphertexts(
  context: Context,
  evaluator: Evaluator,
  first: CipherText,
  second: CipherText,
  alignScales = true
): AlignedCiphertexts {
  const firstChainIndex = context.getContextData(first.parmsId).chainIndex
  const secondChainIndex = context.getContextData(second.parmsId).chainIndex
  const targetChainIndex = Math.min(firstChainIndex, secondChainIndex)

  const alignedFirst = first.clone()
  const alignedSecond = second.clone()

  try {
    if (firstChainIndex > targetChainIndex) {
      evaluator.cipherModSwitchTo(
        alignedFirst,
        context.getContextData(alignedSecond.parmsId).parmsId,
        alignedFirst
      )
    }

    if (secondChainIndex > targetChainIndex) {
      const targetParmsId = context.getContextData(alignedFirst.parmsId).parmsId
      evaluator.cipherModSwitchTo(
        alignedSecond,
        targetParmsId,
        alignedSecond
      )
    }

    if (alignScales) {
      const targetScale = Math.min(alignedFirst.scale, alignedSecond.scale)
      alignedFirst.setScale(targetScale)
      alignedSecond.setScale(targetScale)
    }

    return { first: alignedFirst, second: alignedSecond }
  } catch (error) {
    alignedFirst.delete()
    alignedSecond.delete()
    throw error
  }
}
