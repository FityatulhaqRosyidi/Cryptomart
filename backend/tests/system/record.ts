// Menyimpan catatan skenario uji dalam bentuk JSON dan tabel Markdown.
// Berkas hanya ditulis bila SAVE_RESULTS diset agar `npm test` biasa tidak
// mengubah hasil yang sudah tersimpan.

import { mkdirSync, writeFileSync } from 'node:fs'
import { cpus, release, type } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export interface ScenarioRecord {
    skenario: string
    profil: string
    masukan: string
    langkah: string
    diharapkan: string
    aktual: string
    status: 'Lulus' | 'Gagal' | 'Tercatat'
}

const COLUMNS = ['skenario', 'profil', 'masukan', 'langkah', 'diharapkan', 'aktual', 'status'] as const

export function saveRecords(name: string, records: ScenarioRecord[], note: string) {
    if (!process.env.SAVE_RESULTS) return

    const dir = join(dirname(fileURLToPath(import.meta.url)), 'results')
    mkdirSync(dir, { recursive: true })

    const environment = {
        waktu: new Date().toISOString(),
        sistem: `${type()} ${release()}`,
        prosesor: cpus()[0]?.model ?? 'tidak diketahui',
        node: process.version,
        node_seal: '5.1.7',
    }
    const sorted = [...records].sort(
        (a, b) => a.skenario.localeCompare(b.skenario) || b.profil.localeCompare(a.profil),
    )

    writeFileSync(
        join(dir, `${name}.json`),
        JSON.stringify({ lingkungan: environment, catatan: note, hasil: sorted }, null, 2) + '\n',
        'utf8',
    )

    const cell = (value: string) => value.replaceAll('|', '\\|')
    const lines = [
        `# Hasil ${name}`,
        '',
        note,
        '',
        ...Object.entries(environment).map(([key, value]) => `- ${key}: ${value}`),
        '',
        '| Skenario | Profil | Masukan | Langkah | Hasil diharapkan | Hasil aktual | Status |',
        '|---|---|---|---|---|---|---|',
        ...sorted.map(row => `| ${COLUMNS.map(column => cell(row[column])).join(' | ')} |`),
    ]
    writeFileSync(join(dir, `${name}.md`), lines.join('\n') + '\n', 'utf8')
}
