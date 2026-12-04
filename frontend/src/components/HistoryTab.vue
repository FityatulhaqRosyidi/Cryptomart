<script setup lang="ts">
import { RefreshCw, History, Lock, Cloud } from 'lucide-vue-next'
import { useCryptomartStore } from '../composables/useCryptomartStore'

const store = useCryptomartStore()
</script>

<template>
  <section class="cv-panel">
    <div class="cv-panel-head" style="margin-bottom: 14px;">
      <div>
        <div class="row-gap" style="margin-bottom: 4px;">
          <span class="cv-overline">Encrypted Ledger</span>
          <span class="cv-badge client"><Lock :size="10" /> DECRYPTED LOCALLY</span>
          <span class="cv-badge cloud"><Cloud :size="10" /> GET /api/transactions</span>
        </div>
        <h2>Transaction Ledger (GetTransact)</h2>
        <p class="cv-subtitle" style="margin: 4px 0 0;">
          Fetches encrypted metadata <code>[prod_id, qty, disc_id]</code> and encrypted bills from
          the server, then decrypts and recovers catalog IDs locally using your secret key.
        </p>
      </div>
      <button
        class="cv-btn cv-btn-primary"
        :disabled="store.state.busy || !store.activeAccount.value"
        @click="store.fetchTransactions"
      >
        <RefreshCw :size="15" />
        Fetch & Decrypt History
      </button>
    </div>

    <div v-if="store.state.transactions.length === 0" class="cv-empty">
      <History :size="30" style="color: var(--cv-cloud-solid); opacity: 0.7;" />
      <div>No encrypted transactions loaded for this user_id yet. Click "Fetch & Decrypt History".</div>
    </div>

    <div v-else class="cv-table-wrap">
      <table>
        <thead>
          <tr>
            <th>Tx ID & Time (Open)</th>
            <th>Item & Qty (Decrypted)</th>
            <th>Total Bill (Decrypted)</th>
            <th>Metadata Ciphertext</th>
            <th>Bill Ciphertext</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="tx in store.state.transactions" :key="tx.transaction_id">
            <td>
              <div class="cv-num small" style="color: var(--cv-text-primary); font-weight: 600;">
                {{ tx.transaction_id }}
              </div>
              <div class="subtle small">{{ new Date(tx.timestamp).toLocaleString() }}</div>
            </td>
            <td>
              <div style="font-weight: 600; color: var(--cv-text-primary);">
                {{ tx.decrypted_metadata.productName }}
                <span class="subtle small cv-num">({{ tx.decrypted_metadata.productId }})</span>
              </div>
              <div class="small muted" style="margin-top: 2px;">
                Qty: <strong class="cv-num" style="color: var(--cv-text-primary);">{{ tx.decrypted_metadata.quantityRounded }}</strong>
                · Discount: <span class="cv-num">{{ tx.decrypted_metadata.discountCode }}</span>
              </div>
              <div class="cv-num small subtle" style="margin-top: 3px;">
                Raw vec: [{{ tx.decrypted_metadata.productNumericIdRaw.toFixed(4) }},
                {{ tx.decrypted_metadata.quantityRaw.toFixed(4) }},
                {{ tx.decrypted_metadata.discountNumericIdRaw.toFixed(4) }}]
              </div>
              <span
                class="cv-pill cv-num"
                :class="tx.decrypted_metadata.withinTolerance ? 'client' : 'warning'"
                style="margin-top: 6px; font-size: 0.68rem;"
              >
                ID err: {{ tx.decrypted_metadata.maxIdRoundingError.toExponential(2) }}
              </span>
            </td>
            <td>
              <div class="cv-num" style="font-weight: 700; font-size: 0.94rem; color: var(--cv-text-primary);">
                {{ tx.decrypted_bill.roundedDisplay }}
              </div>
              <div class="cv-num small subtle">
                Raw: {{ tx.decrypted_bill.rawValue.toFixed(8) }}
              </div>
            </td>
            <td>
              <div class="cv-ct-pill" style="max-width: 220px;">
                <Lock :size="11" style="flex-shrink: 0;" />
                <span class="cv-ct-pill-text cv-mono-ct">{{ tx.metadata_preview }}</span>
              </div>
            </td>
            <td>
              <div class="cv-ct-pill" style="max-width: 220px;">
                <Lock :size="11" style="flex-shrink: 0;" />
                <span class="cv-ct-pill-text cv-mono-ct">{{ tx.bill_preview }}</span>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
