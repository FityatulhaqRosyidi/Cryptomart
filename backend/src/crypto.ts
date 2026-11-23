import {
    EvaluatorInputError,
    loadEvaluatorContext,
    type EvaluatorContext,
} from '../../evaluator/src'
import {
    DEFAULT_PRODUCTS,
    DEFAULT_DISCOUNTS,
} from '../../frontend/src/config/catalogDefaults'
import {
    HttpError,
    type Keys,
} from './store'
import profiles from '../../evaluator/profiles.json'


export const catalog = {
    products: DEFAULT_PRODUCTS,
    discounts: DEFAULT_DISCOUNTS,
}

export function pricing(item: { product_id: string, discount_code: string}) {
    const product = catalog.products.find(p => p.product_id === item.product_id)
    const promo = catalog.discounts.find(d => d.discount_code === item.discount_code)

    if (!product || !promo) {
        throw new HttpError(400, 'Produk atau diskon tidak dikenal.')
   }
   return {
        price: product.unit_price,
        discount: promo.percentage_discount,
        cut: promo.fixed_cut,
   }
}

export async function withContext<T>(
    keys: Keys,
    work: (ctx: EvaluatorContext) => T | Promise<T>,
) {
    const ctx = await loadEvaluatorContext(
        keys.params_b64,
        keys.public_key_b64,
        keys.relin_key_b64,
    )

    try {
        return await work(ctx)
    } finally {
        ctx.dispose()
    }
}

function readCipher(ctx: EvaluatorContext, b64: string) {
    const ct = ctx.seal.CipherText()
    try {
        ct.load(ctx.context, b64)
        return ct 
    } catch {
        ct.delete() 
        throw new EvaluatorInputError("Ciphertext rusak atau parameter CKKS berbeda.")
    }
}

export function validateCipher(ctx: EvaluatorContext, b64: string) {
    readCipher(ctx, b64).delete()
}

export function profileFor(ctx: EvaluatorContext) {
    const profile = profiles.find(p => p.polyModulusDegree === ctx.params.polyModulusDegree)
    if (!profile) throw new HttpError(400, 'Profil CKKS tidak dikenal.')
    return profile
}

export function batchBill(
    ctx: EvaluatorContext,
    quantities: string,
    rows: ReturnType<typeof pricing>[],
) {
    const { evaluator, encoder, encryptor, seal } = ctx 
    const bill = readCipher(ctx, quantities)
    const plain = seal.PlainText()
    const factor = seal.CipherText()

    try {
        const primes = ctx.params.coeffModulus
        const scale = 2 ** profileFor(ctx).scaleBits

        if (bill.scale != scale || bill.coeffModulusSize !== primes.length - 1) {
            throw new HttpError(400, 'Level atau skala ciphertext kuantitas tidak sesuai profil.')
        }

        function encryptAtBillLevel(values: number[], encodingScale: number) {
            encoder.encode(Float64Array.from(values), encodingScale, plain)
            encryptor.encrypt(plain, factor)

            const level = bill.parmsId
            try {
                evaluator.cipherModSwitchTo(factor, level, factor)
            } finally {
                level.delete()
            }
        }

        const prices = rows.map(row => row.price)
        const discountFactors = rows.map(row => 1 - row.discount)

        for (const values of [prices, discountFactors]) {
            const lastPrime = Number(primes[bill.coeffModulusSize - 1])
            encryptAtBillLevel(values, lastPrime)
            evaluator.multiply(bill, factor, bill)
            evaluator.relinearize(bill, ctx.relinKeys, bill)
            evaluator.rescaleToNext(bill, bill) 
        }

        encryptAtBillLevel(rows.map(row => row.cut), bill.scale)
        evaluator.sub(bill, factor, bill)
        return bill.save(seal.ComprModeType.zstd)
    } finally {
        factor.delete()
        plain.delete()
        bill.delete()
    }
}