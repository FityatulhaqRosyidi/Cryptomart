import type { CipherText } from 'node-seal/implementation/cipher-text'
import type { EvaluatorContext } from './evaluatorContext'
import { alignCiphertexts } from './alignCiphertexts'

export async function evaluateTopup(
  evaluatorContext: EvaluatorContext,
  balanceB64: string,
  nominalB64: string
): Promise<string> {
  const balance: CipherText = evaluatorContext.seal.CipherText()
  const nominal: CipherText = evaluatorContext.seal.CipherText()
  let aligned:
    | { first: CipherText; second: CipherText }
    | null = null
  let sum: CipherText | null = null

  try {
    balance.load(evaluatorContext.context, balanceB64)
    nominal.load(evaluatorContext.context, nominalB64)

    aligned = alignCiphertexts(
      evaluatorContext.context,
      evaluatorContext.evaluator,
      balance,
      nominal
    )
    sum = evaluatorContext.seal.CipherText()
    evaluatorContext.evaluator.add(aligned.first, aligned.second, sum)

    return sum.save(evaluatorContext.seal.ComprModeType.zstd)
  } finally {
    if (aligned) {
      aligned.first.delete()
      aligned.second.delete()
    }
    if (sum) sum.delete()
    nominal.delete()
    balance.delete()
  }
}
