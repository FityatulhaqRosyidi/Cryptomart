<script setup lang="ts">
import { ref } from 'vue'
import { Layers, Plus, Trash2, Play, Lock, Cloud } from 'lucide-vue-next'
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
    <section class="cv-panel">
      <div class="cv-panel-head">
        <div>
          <div class="cv-overline">Bonus · Vectorized FHE</div>
          <h2>SIMD Batch Bill Evaluation</h2>
        </div>
        <span class="cv-badge cloud">
          <Cloud :size="10" />
          1 PACKED CIPHERTEXT
        </span>
      </div>
      <p class="cv-subtitle">
        Packs <strong class="cv-num">{{ batchRows.length }}</strong> order quantities into a single
        CKKS ciphertext (max <span class="cv-num">{{ store.activeProfile.value.slotCount }}</span>
        slots, unused slots zero-padded) via <code>POST /api/batch-transact</code>.
      </p>

      <!-- CKKS Slot Vector Visualizer -->
      <div style="margin-bottom: 14px;">
        <div class="row-between" style="margin-bottom: 6px;">
          <span class="cv-overline">CKKS Slot Vector Visualizer</span>
          <span class="cv-num small subtle">
            {{ batchRows.length }} / {{ store.activeProfile.value.slotCount }} active slots
          </span>
        </div>
        <div class="cv-slot-strip">
          <span v-for="(row, idx) in batchRows" :key="idx" class="cv-slot-block">
            S{{ idx }}:{{ row.quantity }}
          </span>
          <span class="cv-slot-pad">
            +{{ Math.max(0, store.activeProfile.value.slotCount - batchRows.length) }} zero-padded
          </span>
        </div>
      </div>

      <!-- Preset Buttons -->
      <div class="cv-chip-row" style="margin-bottom: 12px;">
        <button type="button" class="cv-chip" @click="loadPreset(2)">
          Load 2-Item Test
        </button>
        <button type="button" class="cv-chip" @click="loadPreset(8)">
          Load 8-Item Mixed Discount Test
        </button>
      </div>

      <div style="display: grid; gap: 8px; margin-bottom: 14px;">
        <div v-for="(row, idx) in batchRows" :key="idx" class="cv-batch-row">
          <span class="cv-pill cloud cv-num" style="justify-content: center;">#{{ idx }}</span>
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
            aria-label="Remove slot item"
            @click="removeRow(idx)"
          >
            <Trash2 :size="13" />
          </button>
        </div>
      </div>

      <div class="row-gap">
        <button class="cv-btn cv-btn-secondary" @click="addRow">
          <Plus :size="15" /> Add Slot Item
        </button>
        <button
          class="cv-btn cv-btn-primary"
          style="flex: 1;"
          :disabled="store.state.busy || !store.activeAccount.value"
          @click="handleRunBatch"
        >
          <Play :size="15" /> Evaluate {{ batchRows.length }} Bills in 1 Ciphertext
        </button>
      </div>
    </section>

    <section class="cv-panel">
      <div class="cv-panel-head">
        <div>
          <div class="cv-overline">Parallel Slot Output</div>
          <h2>SIMD Batch Results & Accuracy</h2>
        </div>
        <span class="cv-badge client">
          <Lock :size="10" />
          CLIENT DECRYPTED
        </span>
      </div>
      <p class="cv-subtitle">
        Compares each decoded CKKS slot against exact client reference calculation (no balance
        mutation).
      </p>

      <div v-if="batchResult" style="display: grid; gap: 14px;">
        <div class="cv-spec-grid">
          <div class="cv-spec-tile">
            <span>End-to-End</span>
            <strong class="cv-num">{{ batchResult.endToEndMs.toFixed(2) }} ms</strong>
          </div>
          <div class="cv-spec-tile">
            <span>Client Crypto</span>
            <strong class="cv-num">{{ batchResult.clientCryptoMs.toFixed(2) }} ms</strong>
          </div>
          <div v-if="batchResult.serverEvalMs !== undefined" class="cv-spec-tile">
            <span>Server Eval</span>
            <strong class="cv-num">{{ batchResult.serverEvalMs.toFixed(2) }} ms</strong>
          </div>
          <div class="cv-spec-tile">
            <span>Payload Size</span>
            <strong class="cv-num">{{ (batchResult.ciphertextBase64Bytes / 1024).toFixed(1) }} KiB</strong>
          </div>
        </div>

        <div>
          <div class="cv-overline" style="margin-bottom: 6px;">Single Result Ciphertext (Base64)</div>
          <div class="cv-ct-pill">
            <Lock :size="11" style="flex-shrink: 0;" />
            <span class="cv-ct-pill-text cv-mono-ct">{{ batchResult.bills_ct_preview }}</span>
          </div>
          <div class="small subtle cv-num" style="margin-top: 4px;">
            {{ batchResult.ciphertextBinaryBytes }} B bin / {{ batchResult.ciphertextBase64Bytes }} B Base64
          </div>
        </div>

        <div class="cv-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Slot</th>
                <th>Item & Disc</th>
                <th>Reference Bill</th>
                <th>Decrypted Bill</th>
                <th>Abs Error</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="s in batchResult.slotResults" :key="s.slot">
                <td><span class="cv-pill cloud cv-num">#{{ s.slot }}</span></td>
                <td>
                  <div style="font-weight: 600; color: var(--cv-text-primary);">
                    {{ s.product_name }} <span class="cv-num muted">× {{ s.quantity }}</span>
                  </div>
                  <div class="subtle small cv-num">{{ s.discount_code }}</div>
                </td>
                <td class="cv-num">{{ formatCurrency(s.reference_bill) }}</td>
                <td>
                  <div class="cv-num" style="font-weight: 600; color: var(--cv-text-primary);">
                    {{ formatCurrency(s.decrypted_bill) }}
                  </div>
                  <div class="cv-num small subtle">{{ s.decrypted_bill.toFixed(8) }}</div>
                </td>
                <td class="cv-num small">{{ s.abs_error.toExponential(3) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div v-else class="cv-empty">
        <Layers :size="30" style="color: var(--cv-cloud-solid); opacity: 0.7;" />
        <div>Click "Evaluate Bills in 1 Ciphertext" to test SIMD slot packing.</div>
      </div>
    </section>
  </div>
</template>
