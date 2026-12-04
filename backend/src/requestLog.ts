// Format log permintaan dari klien. Hanya nilai yang memang publik atau berupa
// Base64 panjang yang dicetak. Nilai lain disembunyikan agar plaintext tidak
// pernah tercatat, termasuk bila klien keliru mengirimnya.

const CIPHERTEXT_FIELDS = new Set([
    'initial_balance_ct_b64',
    'amount_ct_b64',
    'quantity_ct_b64',
    'metadata_ct_b64',
    'quantities_ct_b64',
])
const PUBLIC_ARTIFACT_FIELDS = new Set(['params_b64', 'public_key_b64', 'relin_key_b64'])
const PUBLIC_VALUE_FIELDS = new Set([
    'user_id',
    'ckks_profile',
    'product_id',
    'discount_code',
    'batch_size',
    'slot_index',
])

const HIDDEN = '[nilai disembunyikan]'

function isLongBase64(value: unknown): value is string {
    return typeof value === 'string' && value.length >= 64 && /^[A-Za-z0-9+/]+={0,2}$/.test(value)
}

function preview(value: string) {
    return value.length <= 40 ? value : `${value.slice(0, 24)}...${value.slice(-12)}`
}

function row(name: string, kind: string, detail: string) {
    return `  ${name.padEnd(30)} ${kind.padEnd(14)} ${detail}`
}

function describeField(name: string, value: unknown, prefix = ''): string[] {
    const label = `${prefix}${name}`
    if (name === 'items' && Array.isArray(value)) {
        return value.flatMap((entry, index) => describeBody(entry, `items[${index}].`))
    }

    const isCiphertext = CIPHERTEXT_FIELDS.has(name)
    if (isCiphertext || PUBLIC_ARTIFACT_FIELDS.has(name)) {
        const kind = isCiphertext ? 'ciphertext' : 'publik (kunci)'
        if (!isLongBase64(value)) return [row(label, 'tidak valid', HIDDEN)]
        const size = `${String(value.length).padStart(8)} karakter`
        return [row(label, kind, `${size}  ${preview(value)}`)]
    }

    if (PUBLIC_VALUE_FIELDS.has(name) && (typeof value === 'string' || typeof value === 'number')) {
        const shown = typeof value === 'string' ? JSON.stringify(value.slice(0, 64)) : String(value)
        return [row(label, 'publik', shown)]
    }

    return [row(label.slice(0, 30), 'tidak dikenal', HIDDEN)]
}

function describeBody(body: unknown, prefix = ''): string[] {
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
        return [row(`${prefix}(body)`, 'tidak dikenal', HIDDEN)]
    }
    return Object.entries(body).flatMap(([name, value]) => describeField(name, value, prefix))
}

export function formatRequestLog(
    method: string,
    url: string,
    body: unknown,
    status: number,
    time = new Date(),
): string {
    const path = url.split('?')[0]
    const header = `[${time.toISOString()}] ${method} ${path} -> ${status}`
    const lines = body === undefined ? ['  (tanpa body)'] : describeBody(body)
    return [header, ...lines].join('\n')
}
