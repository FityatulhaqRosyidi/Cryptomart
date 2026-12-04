import type { ClientAccountBundle } from '../types/cryptomart'

// Kunci akun disimpan di IndexedDB. localStorage tidak dipakai karena kapasitasnya
// sekitar 5 juta karakter per origin, sedangkan satu akun berukuran jutaan karakter.
const DB_NAME = 'cryptomart_client'
const DB_VERSION = 1
const STORE_NAME = 'accounts'
const LEGACY_STORAGE_KEY = 'cryptomart_client_accounts_v1'

let dbPromise: Promise<IDBDatabase> | null = null

function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION)
      request.onupgradeneeded = () => {
        request.result.createObjectStore(STORE_NAME, { keyPath: 'user_id' })
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => {
        dbPromise = null
        reject(request.error)
      }
    })
  }
  return dbPromise
}

// Janji baru selesai setelah transaksi benar-benar tersimpan.
async function runTransaction<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const db = await openDb()
  return new Promise<T>((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, mode)
    const request = run(transaction.objectStore(STORE_NAME))
    transaction.oncomplete = () => resolve(request.result)
    transaction.onerror = () => reject(transaction.error)
    transaction.onabort = () => reject(transaction.error)
  })
}

export async function saveAccount(bundle: ClientAccountBundle): Promise<void> {
  // Salinan biasa diperlukan karena proxy reaktif Vue tidak dapat disalin IndexedDB.
  const plain = JSON.parse(JSON.stringify(bundle)) as ClientAccountBundle
  await runTransaction('readwrite', (store) => store.put(plain))
}

export async function deleteAccount(userId: string): Promise<void> {
  await runTransaction('readwrite', (store) => store.delete(userId))
}

export async function clearAccounts(): Promise<void> {
  localStorage.removeItem(LEGACY_STORAGE_KEY)
  await runTransaction('readwrite', (store) => store.clear())
}

// Akun yang masih tersimpan di localStorage dari versi sebelumnya dipindahkan,
// dan baru dihapus dari sana setelah semuanya tersimpan di IndexedDB.
async function migrateLegacyAccounts(): Promise<void> {
  const raw = localStorage.getItem(LEGACY_STORAGE_KEY)
  if (!raw) return
  let legacy: Record<string, ClientAccountBundle>
  try {
    legacy = JSON.parse(raw) as Record<string, ClientAccountBundle>
  } catch {
    return
  }
  for (const bundle of Object.values(legacy)) {
    await saveAccount(bundle)
  }
  localStorage.removeItem(LEGACY_STORAGE_KEY)
}

export async function loadAccounts(): Promise<Record<string, ClientAccountBundle>> {
  await migrateLegacyAccounts()
  const rows = await runTransaction<ClientAccountBundle[]>('readonly', (store) => store.getAll())
  return Object.fromEntries(rows.map((bundle) => [bundle.user_id, bundle]))
}
