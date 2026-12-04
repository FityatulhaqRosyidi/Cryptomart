<script setup lang="ts">
import { RefreshCw, History } from 'lucide-vue-next'
import { useCryptomartStore } from '../composables/useCryptomartStore'

const store = useCryptomartStore()
</script>

<template>
  <section class="card">
    <div class="row-between" style="margin-bottom: 16px;">
      <div>
        <div class="section-eyebrow">Order Ledger</div>
        <h2 style="margin-bottom: 4px;">Encrypted Transaction History (GetTransact)</h2>
        <p class="card-subtitle" style="margin: 0;">
          Fetches encrypted metadata <code>[prod_id, qty, disc_id]</code> and encrypted bills via
          <code>GET /api/transactions/:userId</code>, then decrypts and recovers IDs locally.
        </p>
      </div>
      <button
        class="btn btn-primary"
        :disabled="store.state.busy || !store.activeAccount.value"
        @click="store.fetchTransactions"
      >
        <RefreshCw :size="15" />
        Fetch & Decrypt History
      </button>
    </div>

    <div v-if="store.state.transactions.length === 0" class="empty-state">
      <History :size="30" />
      <div>No decrypted transactions loaded. Click "Fetch & Decrypt History" above.</div>
    </div>

    <div v-else class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Transaction ID & Time</th>
            <th>Metadata Ciphertext (Base64)</th>
            <th>Decrypted Metadata Vector</th>
            <th>Bill Ciphertext (Base64)</th>
            <th>Decrypted Bill</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="tx in store.state.transactions" :key="tx.transaction_id">
            <td>
              <div class="mono small" style="color: var(--navy);">
                <strong>{{ tx.transaction_id }}</strong>
              </div>
              <div class="muted small">{{ new Date(tx.timestamp).toLocaleString() }}</div>
            </td>
            <td>
              <div class="cipher-snippet">{{ tx.metadata_preview }}</div>
            </td>
            <td>
              <div>
                <strong style="color: var(--navy);">{{ tx.decrypted_metadata.productName }}</strong>
                <span class="muted small"> ({{ tx.decrypted_metadata.productId }})</span>
              </div>
              <div class="small" style="margin-top: 2px;">
                Qty: <strong class="mono">{{ tx.decrypted_metadata.quantityRounded }}</strong> |
                Discount: <span class="mono">{{ tx.decrypted_metadata.discountCode }}</span>
              </div>
              <div class="mono small muted" style="margin-top: 2px;">
                Raw vec: [{{ tx.decrypted_metadata.productNumericIdRaw.toFixed(4) }},
                {{ tx.decrypted_metadata.quantityRaw.toFixed(4) }},
                {{ tx.decrypted_metadata.discountNumericIdRaw.toFixed(4) }}]
              </div>
              <span
                class="pill"
                :class="tx.decrypted_metadata.withinTolerance ? 'success' : 'danger'"
                style="margin-top: 6px;"
              >
                ID err: {{ tx.decrypted_metadata.maxIdRoundingError.toExponential(2) }}
              </span>
            </td>
            <td>
              <div class="cipher-snippet">{{ tx.bill_preview }}</div>
            </td>
            <td>
              <div class="mono" style="font-weight: 800; color: var(--navy);">
                {{ tx.decrypted_bill.roundedDisplay }}
              </div>
              <div class="mono small muted">
                Raw: {{ tx.decrypted_bill.rawValue.toFixed(8) }}
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
