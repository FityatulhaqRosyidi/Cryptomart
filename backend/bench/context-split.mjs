// Memisahkan waktu pembangunan konteks SEAL, pemuatan kunci publik, dan enkripsi
// pada sisi klien (median 30 ulangan setelah 5 pemanasan).
// Dijalankan dari folder backend dengan: node bench/context-split.mjs
import { writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
const require = createRequire(new URL('../../frontend/package.json', import.meta.url))
const mod = await import(pathToFileURL(require.resolve('node-seal')).href)
const SEAL = typeof mod.default === 'function' ? mod.default : mod.default.default
const seal = await SEAL()
const profiles = [['standard_8192', 8192, [60, 40, 40, 60], 40], ['high_precision_16384', 16384, [60, 45, 45, 45, 60], 45]]
const median = (v) => { const s = [...v].sort((a, b) => a - b); return (s[s.length / 2 - 1] + s[s.length / 2]) / 2 }
const results = []
for (const [name, n, bits, scale] of profiles) {
  const p0 = seal.EncryptionParameters(seal.SchemeType.ckks)
  p0.setPolyModulusDegree(n)
  p0.setCoeffModulus(seal.CoeffModulus.Create(n, Int32Array.from(bits)))
  const c0 = seal.Context(p0, true, seal.SecurityLevel.tc128)
  const kg = seal.KeyGenerator(c0)
  const compr = seal.ComprModeType.zstd
  const paramsB64 = p0.save(compr)
  const pkB64 = kg.createPublicKey().save(compr)
  const ctx = [], key = [], enc = []
  for (let i = 0; i < 35; i++) {
    let t = performance.now()
    const params = seal.EncryptionParameters(seal.SchemeType.ckks)
    params.load(paramsB64)
    const context = seal.Context(params, true, seal.SecurityLevel.tc128)
    const a = performance.now() - t
    t = performance.now()
    const pk = seal.PublicKey()
    pk.load(context, pkB64)
    const b = performance.now() - t
    t = performance.now()
    const encoder = seal.CKKSEncoder(context), plain = seal.PlainText(), ct = seal.CipherText()
    const encryptor = seal.Encryptor(context, pk)
    encoder.encode(Float64Array.from([100000]), 2 ** scale, plain)
    encryptor.encrypt(plain, ct)
    ct.save(compr)
    const c = performance.now() - t
    for (const o of [encryptor, ct, plain, encoder, pk, context, params]) o.delete()
    if (i >= 5) { ctx.push(a); key.push(b); enc.push(c) }
  }
  const row = { profile: name, runs: ctx.length, contextMedianMs: median(ctx), loadPublicKeyMedianMs: median(key), encryptMedianMs: median(enc) }
  results.push(row)
  console.log(row)
}
const out = { nodeVersion: process.version, warmupRuns: 5, results }
writeFileSync(new URL('./results/context-split.json', import.meta.url), JSON.stringify(out, null, 2) + String.fromCharCode(10))
