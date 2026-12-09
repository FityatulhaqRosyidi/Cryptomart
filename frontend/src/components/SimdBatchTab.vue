<script setup lang="ts">
import { ref } from 'vue'
import { Layers, Plus, Trash2, Play } from 'lucide-vue-next'
import { useCryptomartStore } from '../composables/useCryptomartStore'
import { formatCurrency } from '../services/ckksService'

const store = useCryptomartStore()

const defaultEightRows = () => [
  { product_id: 'CAKE-STRW', quantity: 2, discount_code: 'REF10_500' },
  { product_id: 'CAKE-CHOC', quantity: 1, discount_code: 'NONE' },
  { product_id: 'CAKE-MTC', quantity: 3, discount_code: 'PERCENT15' },
  { product_id: 'COFF-ESP', quantity: 2, discount_code: 'FLAT2500' },
  { product_id: 'TEA-EARL', quantity: 4, discount_code: 'VIP20_1000' },
  { product_id: 'CAKE-STRW', quantity: 5, discount_code: 'PERCENT15' },
  { product_id: 'CAKE-CHOC', quantity: 2, discount_code: 'REF10_500' },
  { product_id: 'TEA-EARL', quantity: 1, discount_code: 'NONE' },
]

const batchRows = ref(defaultEightRows())
const batchResult = ref<Awaited<ReturnType<typeof store.runSimdBatch>>>(null)

function loadPreset(count: 2 | 8) {
  batchRows.value = count === 2 ? defaultEightRows().slice(0, 2) : defaultEightRows()
}

function addRow() {
  batchRows.value.push({
    product_id: store.state.products[0]?.product_id || 'CAKE-STRW',
    quantity: 1,
    discount_code: 'NONE',
  })
}

function removeRow(idx: number) {
  if (batchRows.value.length > 1) {
    batchRows.value.splice(idx, 1)
  }
}

async function handleRunBatch() {
  const res = await store.runSimdBatch(batchRows.value)
  if (res) {
    batchResult.value = res
  }
}
</script>

<template>
  <div class="cv-grid-2">
    <section class="cv-section">
      <div class="row-between" style="margin-bottom: 4px;">
        <h2>Multi-Item Instant Quote</h2>
        <span class="cv-pill primary">{{ batchRows.length }} items queued</span>
      </div>
      <p class="cv-lead">
        Estimate multiple orders at once without touching your balance — customize your list below and run a quote.
      </p>

      <div class="cv-slot-strip">
        <span v-for="(row, idx) in batchRows" :key="idx" class="cv-slot-block">
          #{{ idx + 1 }} ×{{ row.quantity }}
        </span>
        <span class="cv-slot-pad">
          {{ store.activeProfile.value.slotCount - batchRows.length }} free capacity
        </span>
      </div>

      <div class="cv-chip-row" style="margin-bottom: 12px;">
        <button type="button" class="cv-chip" @click="loadPreset(2)">Quick 2-Item Sample</button>
        <button type="button" class="cv-chip" @click="loadPreset(8)">Full 8-Item Sample</button>
      </div>

      <div style="display: grid; gap: 6px; margin-bottom: 14px;">
        <div v-for="(row, idx) in batchRows" :key="idx" class="cv-batch-row">
          <span class="cv-pill tertiary cv-num" style="justify-content: center;">#{{ idx + 1 }}</span>
          <select v-model="row.product_id" class="cv-select">
            <option v-for="p in store.state.products" :key="p.product_id" :value="p.product_id">
              {{ p.name }}
            </option>
          </select>
          <input
            v-model.number="row.quantity"
            type="number"
            step="any"
            min="0.1"
            class="cv-input cv-num"
          />
          <select v-model="row.discount_code" class="cv-select">
            <option v-for="d in store.state.discounts" :key="d.discount_code" :value="d.discount_code">
              {{ d.discount_code }}
            </option>
          </select>
          <button
            class="cv-btn cv-btn-danger cv-btn-sm"
            aria-label="Remove item"
            @click="removeRow(idx)"
          >
            <Trash2 :size="13" />
          </button>
        </div>
      </div>

      <div class="row-gap">
        <button class="cv-btn cv-btn-secondary" @click="addRow">
          <Plus :size="15" /> Add Item
        </button>
        <button
          class="cv-btn cv-btn-primary"
          style="flex: 1;"
          :disabled="store.state.busy || !store.activeAccount.value"
          @click="handleRunBatch"
        >
          <Play :size="15" /> Calculate {{ batchRows.length }} Quotes
        </button>
      </div>
    </section>

    <section class="cv-section">
      <h2>Quote Breakdown</h2>
      <p class="cv-lead">
        Compare each item's quoted price side by side — ready whenever you run a batch quote.
      </p>

      <div v-if="batchResult" class="cv-stack" style="gap: 12px;">
        <div class="cv-spec-grid">
          <div class="cv-spec-tile">
            <span>Total Time</span>
            <strong class="cv-num">{{ batchResult.endToEndMs.toFixed(1) }} ms</strong>
          </div>
          <div class="cv-spec-tile">
            <span>Device</span>
            <strong class="cv-num">{{ batchResult.clientCryptoMs.toFixed(1) }} ms</strong>
          </div>
          <div v-if="batchResult.serverEvalMs !== undefined" class="cv-spec-tile">
            <span>Server</span>
            <strong class="cv-num">{{ batchResult.serverEvalMs.toFixed(1) }} ms</strong>
          </div>
          <div class="cv-spec-tile">
            <span>Transfer</span>
            <strong class="cv-num">{{ (batchResult.ciphertextBase64Bytes / 1024).toFixed(1) }} KiB</strong>
          </div>
        </div>

        <div class="cv-table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Item &amp; Promo</th>
                <th>Expected</th>
                <th>Quoted</th>
                <th>Variance</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="s in batchResult.slotResults" :key="s.slot">
                <td class="cv-num subtle">#{{ s.slot + 1 }}</td>
                <td>
                  <div style="font-weight: 600;">
                    {{ s.product_name }} <span class="cv-num muted">× {{ s.quantity }}</span>
                  </div>
                  <div class="subtle small cv-num">{{ s.discount_code }}</div>
                </td>
                <td class="cv-num">{{ formatCurrency(s.reference_bill) }}</td>
                <td class="cv-num" style="font-weight: 600;">
                  {{ formatCurrency(s.decrypted_bill) }}
                </td>
                <td class="cv-num small subtle">{{ s.abs_error.toExponential(2) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div v-else class="cv-empty">
        <Layers :size="26" class="subtle" />
        <div>Run a multi-item quote on the left to see every item's total here.</div>
      </div>
    </section>
  </div>
</template>
