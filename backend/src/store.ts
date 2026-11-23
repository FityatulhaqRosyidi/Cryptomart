import { DatabaseSync } from "node:sqlite";
import type {
    ActivateRequest,
    TransactionHistoryItem,
} from '../../frontend/src/types/cryptomart'

export class HttpError extends Error {
    constructor(readonly statusCode: number, message: string) {super(message)}
} 

const db = new DatabaseSync(process.env.DB_PATH ?? 'cryptomart.sqlite')

db.exec(`

PRAGMA busy_timeout = 5000;
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS accounts (
    user_id TEXT PRIMARY KEY,
    ckks_profile TEXT NOT NULL,
    params_b64 TEXT NOT NULL,
    public_key_b64 TEXT NOT NULL,
    relin_key_b64 TEXT NOT NULL,
    balance_ct_b64 TEXT NOT NULL,
    revision INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS transactions (
    transaction_id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    timestamp TEXT NOT NULL, 
    metadata_ct_b64 TEXT NOT NULL,
    bill_ct_b64 TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS transaction_user ON transactions(user_id);

`)

type Balance = {
    balance_ct_b64: string
    ckks_profile: string
    revision: number
}

export type Keys = Pick<ActivateRequest, 'params_b64' | 'public_key_b64' | 'relin_key_b64'>

type Change = {
    balance_ct_b64: string 
    transaction?: TransactionHistoryItem
}

export function createAccount(account: ActivateRequest) {
    const result = db.prepare(`
        INSERT INTO accounts (
            user_id, 
            ckks_profile, 
            params_b64,
            public_key_b64,
            relin_key_b64,
            balance_ct_b64
        ) VALUES (?, ?, ?, ?, ?, ?) 
         ON CONFLICT(user_id) DO NOTHING
        `).run(
            account.user_id,
            account.ckks_profile,
            account.params_b64,
            account.public_key_b64,
            account.relin_key_b64,
            account.initial_balance_ct_b64,
        )
    
    if (!result.changes) throw new HttpError(409, 'Akun sudah aktif.')
}

export function getBalance(id: string): Balance {
    const row = db.prepare(`
        SELECT 
            balance_ct_b64, 
            ckks_profile, 
            revision
        FROM accounts 
        WHERE user_id = ?
    `).get(id)
    if (!row) throw new HttpError(404, 'Akun belum aktif.')
    return row as Balance
}

export function getKeys(id: string): Keys {
    const row = db.prepare(`
        SELECT 
            params_b64,
            public_key_b64,
            relin_key_b64
        FROM accounts
        WHERE user_id = ?    
    `).get(id)
    if (!row) throw new HttpError(404, 'Akun belum aktif.')
    return row as Keys
}

export function history(id: string) {
    const exists = db.prepare(`SELECT 1 FROM accounts WHERE user_id = ?`).get(id)
    if (!exists) throw new HttpError(404, 'Akun belum aktif.')

    return db.prepare(`
        SELECT 
            transaction_id,
            timestamp,
            metadata_ct_b64,
            bill_ct_b64
        FROM transactions
        WHERE user_id = ?
        ORDER BY rowid
    `).all(id)
}

export async function changeBalance<T extends Change>(
    id: string,
    evaluate: (balance: string) => T | Promise<T>,
): Promise<T> {
    for (;;) {
        const snapshot = getBalance(id)
        const change = await evaluate(snapshot.balance_ct_b64)

        db.exec('BEGIN IMMEDIATE')
        try {
            const updated = db.prepare(`
                UPDATE accounts
                SET balance_ct_b64 = ?, revision = revision + 1
                WHERE user_id = ? AND revision = ?
            `).run(change.balance_ct_b64, id, snapshot.revision)

            if (!updated.changes) {db.exec('ROLLBACK'); continue}
            
            const t = change.transaction
            if (t) {
                db.prepare(`
                    INSERT INTO transactions (
                        transaction_id,
                        user_id,
                        timestamp,
                        metadata_ct_b64,
                        bill_ct_b64
                    ) VALUES (?, ?, ?, ?, ?)
                `).run(t.transaction_id, id, t.timestamp, t.metadata_ct_b64, t.bill_ct_b64)
            }

            db.exec('COMMIT')
            return change
        } catch (error) {
            db.exec('ROLLBACK')
            throw error
        } 
    }
}