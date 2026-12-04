import { afterAll, describe, expect, it } from 'vitest'
import { saveRecords, type ScenarioRecord } from './system/record'
import { evaluateTransact } from '../src/evaluateTransact'
import { loadEvaluatorContext } from '../src/evaluatorContext'
import {
  decryptScalar,
  encryptScalar,
  generateClientAccountBundle,
} from '../../frontend/src/services/ckksService'
import type { CkksProfileId } from '../../frontend/src/types/cryptomart'

const MONETARY_ERROR_TOLERANCE = 0.05
const PROFILE_IDS: CkksProfileId[] = [
  'standard_8192',
  'high_precision_16384',
]

const RECORDS: ScenarioRecord[] = []

afterAll(() => {
  saveRecords(
    'u09-kunci-evaluasi',
    RECORDS,
    `Evaluasi terisolasi dengan saldo 100000, p 12500, q 2, d 0,1, k 500. Batas galat absolut ${MONETARY_ERROR_TOLERANCE}.`
  )
})

describe.each(PROFILE_IDS)(
  'U09 mismatched relinearization keys on %s',
  (profileId) => {
    it('rejects or detects Bob relin keys with Alice ciphertexts', async () => {
      const alice = await generateClientAccountBundle('alice', profileId)
      const bob = await generateClientAccountBundle('bob', profileId)
      const balance = await encryptScalar(alice, 100000)
      const quantity = await encryptScalar(alice, 2)

      const wrongContext = await loadEvaluatorContext(
        alice.params_b64,
        alice.public_key_b64,
        bob.relin_key_b64
      )
      let wrongThrew = false
      let wrongMessage = ''
      let wrongBillError: number | null = null
      let wrongBalanceError: number | null = null

      try {
        try {
          const wrongResult = evaluateTransact(
            wrongContext,
            balance.ciphertextBase64,
            quantity.ciphertextBase64,
            12500,
            0.1,
            500
          )
          const wrongBill = await decryptScalar(
            alice,
            wrongResult.billB64
          )
          const wrongBalance = await decryptScalar(
            alice,
            wrongResult.balanceB64
          )
          wrongBillError = Math.abs(wrongBill.rawValue - 22000)
          wrongBalanceError =
            Math.abs(wrongBalance.rawValue - 78000)
        } catch (error) {
          wrongThrew = true
          wrongMessage =
            error instanceof Error ? error.message : String(error)
        }
      } finally {
        wrongContext.dispose()
      }

      const rightContext = await loadEvaluatorContext(
        alice.params_b64,
        alice.public_key_b64,
        alice.relin_key_b64
      )
      let rightBillError = 0
      let rightBalanceError = 0

      try {
        const rightResult = evaluateTransact(
          rightContext,
          balance.ciphertextBase64,
          quantity.ciphertextBase64,
          12500,
          0.1,
          500
        )
        const rightBill = await decryptScalar(
          alice,
          rightResult.billB64
        )
        const rightBalance = await decryptScalar(
          alice,
          rightResult.balanceB64
        )
        rightBillError = Math.abs(rightBill.rawValue - 22000)
        rightBalanceError =
          Math.abs(rightBalance.rawValue - 78000)
      } finally {
        rightContext.dispose()
      }

      console.log(
        `U09 ${profileId} wrong relinearization: ` +
        (wrongThrew
          ? `library error: ${wrongMessage}`
          : `bill error=${wrongBillError}, balance error=${wrongBalanceError}`)
      )
      console.log(
        `U09 ${profileId} Alice relinearization: ` +
        `bill error=${rightBillError}, balance error=${rightBalanceError}`
      )

      RECORDS.push({
        skenario: 'U09',
        profil: profileId,
        masukan: 'Ciphertext akun A dengan relinearization key akun B',
        langkah: 'Evaluasi Transact, dekripsi dengan kunci A, bandingkan dengan kunci A yang benar',
        diharapkan: 'Ditolak pustaka atau hasil tidak sesuai acuan',
        aktual:
          (wrongThrew
            ? `Ditolak pustaka: ${wrongMessage}`
            : `Tanpa galat, galat tagihan ${wrongBillError}, galat saldo ${wrongBalanceError}`) +
          `. Dengan kunci yang benar, galat tagihan ${rightBillError}, galat saldo ${rightBalanceError}`,
        status: 'Tercatat',
      })

      expect(rightBillError).toBeLessThan(MONETARY_ERROR_TOLERANCE)
      expect(rightBalanceError).toBeLessThan(MONETARY_ERROR_TOLERANCE)

      if (wrongThrew) {
        expect(wrongThrew).toBe(true)
      } else {
        const maximumWrongError =
          Math.max(
            wrongBillError ?? 0,
            wrongBalanceError ?? 0
          )
        expect(maximumWrongError).toBeGreaterThan(
          MONETARY_ERROR_TOLERANCE
        )
      }
    }, 60000)
  }
)
