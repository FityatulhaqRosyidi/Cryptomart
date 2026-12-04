import { describe, expect, it } from 'vitest'
import { formatRequestLog } from '../src/requestLog'

const ciphertext = 'A'.repeat(200)

describe('formatRequestLog', () => {
    it('prints public values and only a preview of ciphertext', () => {
        const text = formatRequestLog(
            'POST',
            '/api/topup',
            { user_id: 'alice', amount_ct_b64: ciphertext },
            200,
        )

        expect(text).toContain('POST /api/topup -> 200')
        expect(text).toContain('"alice"')
        expect(text).toContain('200 karakter')
        expect(text).not.toContain(ciphertext)
    })

    it('never prints plaintext sent in the wrong field', () => {
        const text = formatRequestLog(
            'POST',
            '/api/topup?amount=987654',
            {
                user_id: 'alice',
                amount_ct_b64: '987654',
                amount: 987654,
                quantity_ct_b64: 987654,
                items: [{ slot_index: 0, quantity: 987654 }],
            },
            400,
        )

        expect(text).not.toContain('987654')
        expect(text).toContain('nilai disembunyikan')
    })

    it('marks requests without a body', () => {
        expect(formatRequestLog('GET', '/api/balance/alice', undefined, 200)).toContain('(tanpa body)')
    })
})
