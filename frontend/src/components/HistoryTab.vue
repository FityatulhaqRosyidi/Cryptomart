<script setup lang="ts">
import { RefreshCw, History } from 'lucide-vue-next'
import { useCryptomartStore } from '../composables/useCryptomartStore'

const store = useCryptomartStore()
</script>

<template>
  <section class="cv-section">
    <div class="row-between" style="margin-bottom: 14px;">
      <div>
        <h2>Your Order History</h2>
        <p class="cv-lead" style="margin-bottom: 0;">
          Review every purchase you have made — refresh anytime to load your latest receipts.
        </p>
      </div>
      <button
        class="cv-btn cv-btn-primary"
        :disabled="store.state.busy || !store.activeAccount.value"
        @click="store.fetchTransactions"
      >
        <RefreshCw :size="15" />
        Load Orders
      </button>
    </div>

    <div v-if="store.state.transactions.length === 0" class="cv-empty">
      <History :size="26" class="subtle" />
      <div>No orders loaded yet. Tap <strong>Load Orders</strong> to view your past purchases.</div>
    </div>

    <div v-else class="cv-table-wrap">
      <table>
        <thead>
          <tr>
            <th>Order ID</th>
            <th>Item &amp; Quantity</th>
            <th>Total Paid</th>
            <th>Receipt Reference</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="tx in store.state.transactions" :key="tx.transaction_id">
            <td>
              <div class="cv-num small" style="font-weight: 600;">{{ tx.transaction_id }}</div>
              <div class="subtle small">{{ new Date(tx.timestamp).toLocaleString() }}</div>
            </td>
            <td>
              <div style="font-weight: 600;">
                {{ tx.decrypted_metadata.productName }}
                <span class="subtle small cv-num">({{ tx.decrypted_metadata.productId }})</span>
              </div>
              <div class="small muted" style="margin-top: 2px;">
                Qty <strong class="cv-num">{{ tx.decrypted_metadata.quantityRounded }}</strong>
                · Promo <span class="cv-num">{{ tx.decrypted_metadata.discountCode }}</span>
              </div>
              <span
                v-if="!tx.decrypted_metadata.withinTolerance"
                class="cv-pill warning"
                style="margin-top: 4px;"
              >
                Account key mismatch
              </span>
            </td>
            <td>
              <div class="cv-num" style="font-weight: 700;">
                {{ tx.decrypted_bill.roundedDisplay }}
              </div>
              <div class="cv-num small subtle">
                Exact: {{ tx.decrypted_bill.rawValue.toFixed(4) }}
              </div>
            </td>
            <td>
              <div class="cv-ct-pill" style="max-width: 210px;">
                <span class="cv-ct-pill-text">{{ tx.bill_preview }}</span>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
