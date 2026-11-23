import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { cpus, platform, release, totalmem } from 'node:os'
import { describe, expect, it } from 'vitest'
import { loadEvaluatorContext } from '../src/evaluatorContext'
import { evaluateTopup } from '../src/evaluateTopup'
import { evaluateTransact } from '../src/evaluateTransact'
import { alignCiphertexts } from '../src/alignCiphertexts'
import {
  encryptScalar,
  generateClientAccountBundle,
} from '../../frontend/src/services/ckksService'
import type { CkksProfileId } from '../../frontend/src/types/cryptomart'
import type { CipherText } from 'node-seal/implementation/cipher-text'

const WARMUP_RUNS = 5
const MEASURED_RUNS = 30
const PROFILE_IDS: CkksProfileId[] = [
  'standard_8192',
  'high_precision_16384',
]

interface RawRow {
  profile: CkksProfileId
  case: string
  repetition: number
  durationNs: string
  durationMs: number
}

interface Summary {
  profile: CkksProfileId
  case: string
  runs: number
  medianMs: number
  p95Ms: number
}

function nearestRankP95(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const position = Math.ceil(0.95 * sorted.length)
  return sorted[position - 1]
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle]
}

function summarize(
  profile: CkksProfileId,
  caseName: string,
  durationsMs: number[]
): Summary {
  return {
    profile,
    case: caseName,
    runs: durationsMs.length,
    medianMs: median(durationsMs),
    p95Ms: nearestRankP95(durationsMs),
  }
}

async function measureAsync(
  operation: () => Promise<void>,
  warmup = WARMUP_RUNS,
  measured = MEASURED_RUNS
): Promise<number[]> {
  for (let i = 0; i < warmup; i++) await operation()

  const durations: number[] = []
  for (let i = 0; i < measured; i++) {
    const start = process.hrtime.bigint()
    await operation()
    const durationNs = process.hrtime.bigint() - start
    durations.push(Number(durationNs) / 1_000_000)
  }
  return durations
}

function measureSync(
  operation: () => void,
  warmup = WARMUP_RUNS,
  measured = MEASURED_RUNS
): number[] {
  for (let i = 0; i < warmup; i++) operation()

  const durations: number[] = []
  for (let i = 0; i < measured; i++) {
    const start = process.hrtime.bigint()
    operation()
    const durationNs = process.hrtime.bigint() - start
    durations.push(Number(durationNs) / 1_000_000)
  }
  return durations
}

function measureRescale(
  createSource: () => CipherText,
  rescale: (source: CipherText) => void,
  warmup = WARMUP_RUNS,
  measured = MEASURED_RUNS
): number[] {
  for (let i = 0; i < warmup; i++) {
    const source = createSource()
    try {
      rescale(source)
    } finally {
      source.delete()
    }
  }

  const durations: number[] = []
  for (let i = 0; i < measured; i++) {
    const source = createSource()
    try {
      const start = process.hrtime.bigint()
      rescale(source)
      const durationNs = process.hrtime.bigint() - start
      durations.push(Number(durationNs) / 1_000_000)
    } finally {
      source.delete()
    }
  }
  return durations
}

function getLastCoeffPrime(
  context: Awaited<ReturnType<typeof loadEvaluatorContext>>['context'],
  parmsId: CipherText['parmsId']
): number {
  const coeffModulus =
    context.getContextData(parmsId).parms.coeffModulus
  const prime = coeffModulus[coeffModulus.length - 1]
  return typeof prime === 'bigint' ? Number(prime) : prime
}

function artifactSize(
  seal: Awaited<ReturnType<typeof loadEvaluatorContext>>['seal'],
  b64: string,
  loaded: { saveArray: (compression?: any) => Uint8Array }
) {
  return {
    binaryBytes: loaded.saveArray(seal.ComprModeType.zstd).byteLength,
    base64Bytes: new TextEncoder().encode(b64).byteLength,
  }
}

describe.skipIf(!process.env.RUN_BENCH)(
  'evaluator server benchmarks',
  () => {
    it('measures both profiles and writes raw results', async () => {
      const benchDir = dirname(fileURLToPath(import.meta.url))
      const resultsDir = join(benchDir, 'results')
      mkdirSync(resultsDir, { recursive: true })

      const sealPackage = JSON.parse(
        readFileSync(
          join(benchDir, '..', 'node_modules', 'node-seal', 'package.json'),
          'utf8'
        )
      ) as { version: string }

      const metadata = {
        nodeVersion: process.version,
        nodeSealVersion: sealPackage.version,
        platform: platform(),
        osRelease: release(),
        cpuModel: cpus()[0]?.model ?? 'unknown',
        cpuCount: cpus().length,
        totalMemoryBytes: totalmem(),
        warmupRuns: WARMUP_RUNS,
        measuredRuns: MEASURED_RUNS,
      }

      const rawRows: RawRow[] = []
      const summaries: Summary[] = []

      for (const profileId of PROFILE_IDS) {
        const bundle = await generateClientAccountBundle('alice', profileId)
        const evaluatorContext = await loadEvaluatorContext(
          bundle.params_b64,
          bundle.public_key_b64,
          bundle.relin_key_b64
        )

        try {
          const balance = await encryptScalar(bundle, 100000)
          const nominal = await encryptScalar(bundle, 12345.67)
          const quantity = await encryptScalar(bundle, 2)

          const fullCases: Array<{ name: string; run: () => Promise<void> }> = [
            {
              name: 'evaluateTopup',
              run: async () => {
                await evaluateTopup(
                  evaluatorContext,
                  balance.ciphertextBase64,
                  nominal.ciphertextBase64
                )
              },
            },
            {
              name: 'evaluateTransact',
              run: async () => {
                evaluateTransact(
                  evaluatorContext,
                  balance.ciphertextBase64,
                  quantity.ciphertextBase64,
                  12500,
                  0.1,
                  500
                )
              },
            },
          ]

          for (const fullCase of fullCases) {
            const durationsMs = await measureAsync(fullCase.run)
            durationsMs.forEach((durationMs, index) => {
              rawRows.push({
                profile: profileId,
                case: fullCase.name,
                repetition: index + 1,
                durationNs: String(Math.round(durationMs * 1_000_000)),
                durationMs,
              })
            })
            summaries.push(
              summarize(profileId, fullCase.name, durationsMs)
            )
          }

          const balanceCipher = evaluatorContext.seal.CipherText()
          const nominalCipher = evaluatorContext.seal.CipherText()
          const quantityCipher = evaluatorContext.seal.CipherText()
          const plainP = evaluatorContext.seal.PlainText()
          const pCipher = evaluatorContext.seal.CipherText()

          try {
            balanceCipher.load(
              evaluatorContext.context,
              balance.ciphertextBase64
            )
            nominalCipher.load(
              evaluatorContext.context,
              nominal.ciphertextBase64
            )
            quantityCipher.load(
              evaluatorContext.context,
              quantity.ciphertextBase64
            )

            const q1 = getLastCoeffPrime(
              evaluatorContext.context,
              quantityCipher.parmsId
            )
            evaluatorContext.encoder.encode(
              Float64Array.from([12500]),
              q1,
              plainP
            )
            evaluatorContext.encryptor.encrypt(plainP, pCipher)

            const preparedForAdd = alignCiphertexts(
              evaluatorContext.context,
              evaluatorContext.evaluator,
              balanceCipher,
              nominalCipher
            )

            const multipliedSource =
              evaluatorContext.seal.CipherText()
            evaluatorContext.evaluator.multiply(
              pCipher,
              quantityCipher,
              multipliedSource
            )
            const relinearizedSource =
              evaluatorContext.seal.CipherText()
            evaluatorContext.evaluator.relinearize(
              multipliedSource,
              evaluatorContext.relinKeys,
              relinearizedSource
            )

            const addDestination = evaluatorContext.seal.CipherText()
            const subDestination = evaluatorContext.seal.CipherText()
            const multiplyDestination = evaluatorContext.seal.CipherText()
            const relinearizeDestination =
              evaluatorContext.seal.CipherText()

            const operationCases: Array<{
              name: string
              run: () => void
            }> = [
              {
                name: 'add',
                run: () => {
                  evaluatorContext.evaluator.add(
                    preparedForAdd.first,
                    preparedForAdd.second,
                    addDestination
                  )
                },
              },
              {
                name: 'sub',
                run: () => {
                  evaluatorContext.evaluator.sub(
                    preparedForAdd.first,
                    preparedForAdd.second,
                    subDestination
                  )
                },
              },
              {
                name: 'multiply',
                run: () => {
                  evaluatorContext.evaluator.multiply(
                    pCipher,
                    quantityCipher,
                    multiplyDestination
                  )
                },
              },
              {
                name: 'relinearize',
                run: () => {
                  evaluatorContext.evaluator.relinearize(
                    multipliedSource,
                    evaluatorContext.relinKeys,
                    relinearizeDestination
                  )
                },
              },
            ]

            for (const operationCase of operationCases) {
              const durationsMs = measureSync(operationCase.run)
              durationsMs.forEach((durationMs, index) => {
                rawRows.push({
                  profile: profileId,
                  case: operationCase.name,
                  repetition: index + 1,
                  durationNs: String(
                    Math.round(durationMs * 1_000_000)
                  ),
                  durationMs,
                })
              })
              summaries.push(
                summarize(profileId, operationCase.name, durationsMs)
              )
            }

            const rescaleDurationsMs = measureRescale(
              () => relinearizedSource.clone(),
              (source) => {
                evaluatorContext.evaluator.rescaleToNext(
                  source,
                  source
                )
              }
            )
            rescaleDurationsMs.forEach((durationMs, index) => {
              rawRows.push({
                profile: profileId,
                case: 'rescaleToNext',
                repetition: index + 1,
                durationNs: String(
                  Math.round(durationMs * 1_000_000)
                ),
                durationMs,
              })
            })
            summaries.push(
              summarize(
                profileId,
                'rescaleToNext',
                rescaleDurationsMs
              )
            )

            relinearizeDestination.delete()
            multiplyDestination.delete()
            subDestination.delete()
            addDestination.delete()
            relinearizedSource.delete()
            multipliedSource.delete()
            preparedForAdd.first.delete()
            preparedForAdd.second.delete()
          } finally {
            plainP.delete()
            pCipher.delete()
            quantityCipher.delete()
            nominalCipher.delete()
            balanceCipher.delete()
          }

          const params = evaluatorContext.seal.EncryptionParameters(
            evaluatorContext.seal.SchemeType.ckks
          )
          const balanceCipherForArtifact =
            evaluatorContext.seal.CipherText()
          try {
            params.load(bundle.params_b64)
            balanceCipherForArtifact.load(
              evaluatorContext.context,
              balance.ciphertextBase64
            )
            const transaction = evaluateTransact(
              evaluatorContext,
              balance.ciphertextBase64,
              quantity.ciphertextBase64,
              12500,
              0.1,
              500
            )
            const transactionCipher = evaluatorContext.seal.CipherText()
            try {
              transactionCipher.load(
                evaluatorContext.context,
                transaction.billB64
              )

              const artifactSizes = {
                params: artifactSize(
                  evaluatorContext.seal,
                  bundle.params_b64,
                  params
                ),
                publicKey: artifactSize(
                  evaluatorContext.seal,
                  bundle.public_key_b64,
                  evaluatorContext.publicKey
                ),
                relinKey: artifactSize(
                  evaluatorContext.seal,
                  bundle.relin_key_b64,
                  evaluatorContext.relinKeys
                ),
                balanceCiphertext: artifactSize(
                  evaluatorContext.seal,
                  balance.ciphertextBase64,
                  balanceCipherForArtifact
                ),
                transactionCiphertext: artifactSize(
                  evaluatorContext.seal,
                  transaction.billB64,
                  transactionCipher
                ),
              }

              writeFileSync(
                join(resultsDir, `${profileId}-artifacts.json`),
                JSON.stringify(artifactSizes, null, 2),
                'utf8'
              )
            } finally {
              transactionCipher.delete()
            }
          } finally {
            balanceCipherForArtifact.delete()
            params.delete()
          }
        } finally {
          evaluatorContext.dispose()
        }
      }

      writeFileSync(
        join(resultsDir, 'raw.json'),
        JSON.stringify(rawRows, null, 2),
        'utf8'
      )
      writeFileSync(
        join(resultsDir, 'summary.json'),
        JSON.stringify({ metadata, summaries }, null, 2),
        'utf8'
      )

      expect(rawRows.length).toBe(
        PROFILE_IDS.length *
        (2 + 5) *
        MEASURED_RUNS
      )
    }, 300000)
  }
)
