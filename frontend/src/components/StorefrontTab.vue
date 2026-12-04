<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  ShoppingCart,
  ShieldCheck,
  AlertTriangle,
  Calculator,
  Lock,
  Cloud,
  Eye,
} from 'lucide-vue-next'
import { useCryptomartStore } from '../composables/useCryptomartStore'
import { formatCurrency } from '../services/ckksService'

const store = useCryptomartStore()

const selectedProductId = ref(store.state.products[0]?.product_id ?? 'CAKE-STRW')
const quantity = ref<number>(2)
const selectedDiscountCode = ref<string>('REF10_500')

const lastTxResult = ref<Awaited<ReturnType<typeof store.executeTransaction>>>(null)

const selectedProduct = computed(() =>
  store.state.products.find((p) => p.product_id === selectedProductId.value) ??
  store.state.products[0]
)

const selectedDiscount = computed(() =>
  store.state.discounts.find((d) => d.discount_code === selectedDiscountCode.value) ??
  store.state.discounts[0]
)

const referenceBill = computed(() => {
  if (!selectedProduct.value || !selectedDiscount.value) return 0
  return (
    selectedProduct.value.unit_price *
      quantity.value *
      (1 - selectedDiscount.value.percentage_discount) -
    selectedDiscount.value.fixed_cut
  )
})

const preflightOverdraft = computed(() => {
  const bal = store.state.latestBalanceResult
  if (!bal) return false
  return referenceBill.value > bal.rawValue
})

async function handleCheckout() {
  if (!selectedProduct.value || !selectedDiscount.value) return
  const res = await store.executeTransaction(
    selectedProduct.value.product_id,
    quantity.value,
    selectedDiscount.value.discount_code
  )
  if (res) {
    lastTxResult.value = res
  }
}
</script>

<template>
  <div class="cv-grid-store">
    <!-- Left Column: Product Catalog + Last Encrypted Receipt -->
    <div style="display: grid; gap: 20px;">
      <section class="cv-panel">
        <div class="cv-panel-head">
          <div>
            <div class="cv-overline">Open Catalog</div>
            <h2>Storefront Products</h2>
          </div>
          <div class="row-gap">
            <span class="cv-badge warning">
              <Eye :size="10" />
              CATALOG OPEN PRICE
            </span>
            <span class="cv-pill cloud">Source: {{ store.state.catalogSource }}</span>
          </div>
        </div>
        <p class="cv-subtitle">
          Select an item for homomorphic checkout. Unit prices are public catalog values; your
          quantity <code>q</code> and metadata vector are encrypted locally before transmission.
        </p>

        <div class="cv-grid-products">
          <div
            v-for="prod in store.state.products"
            :key="prod.product_id"
            class="cv-product-card"
            :class="{ selected: prod.product_id === selectedProductId }"
            @click="selectedProductId = prod.product_id"
          >
            <div>
              <div class="row-between">
                <span class="cv-overline" style="color: var(--cv-cloud-text);">{{ prod.category }}</span>
                <span class="cv-pill cv-num" style="font-size: 0.68rem; padding: 1px 6px;">
                  ID #{{ prod.numeric_id }}
                </span>
              </div>
              <div class="cv-product-name">{{ prod.name }}</div>
              <div class="subtle small" style="margin-top: 4px; line-height: 1.4;">
                {{ prod.description }}
              </div>
            </div>
            <div
              class="row-between"
              style="padding-top: 8px; border-top: 1px solid var(--cv-border-subtle);"
            >
              <span class="cv-num subtle" style="font-size: 0.72rem;">{{ prod.product_id }}</span>
              <span class="cv-product-price cv-num">{{ formatCurrency(prod.unit_price) }}</span>
            </div>
          </div>
        </div>
      </section>

      <!-- Last Encrypted Transaction Receipt -->
      <section class="cv-panel">
        <div class="cv-panel-head">
          <div>
            <div class="cv-overline">Side-by-Side Receipt</div>
            <h2>Last Encrypted Transaction Output</h2>
          </div>
          <span v-if="lastTxResult" class="cv-pill cloud cv-num">
            {{ lastTxResult.transaction_id }}
          </span>
        </div>
        <p class="cv-subtitle">
          Server evaluates two ciphertext×ciphertext multiplications (<code>relinearize</code> +
          <code>rescale</code>) without knowing <code>q</code> or <code>sk</code>.
        </p>

        <div
          v-if="store.isNegativeBalance.value"
          class="cv-banner error"
          style="margin-bottom: 14px;"
        >
          <div class="row-gap">
            <AlertTriangle :size="16" />
            <span>
              <strong>Negative Balance Warning:</strong> Decrypted balance is below zero (overdraft
              permitted by spec U06; client detected negative balance after decryption).
            </span>
          </div>
        </div>

        <div v-if="lastTxResult" style="display: grid; gap: 14px;">
          <div class="cv-inset-box">
            <div class="row-between" style="margin-bottom: 6px;">
              <span class="cv-overline">Sent Encrypted Inputs (Client → Server)</span>
              <span class="cv-badge cloud"><Cloud :size="10" /> BASE64 PAYLOAD</span>
            </div>
            <div class="cv-mono-ct" style="color: var(--cv-cloud-text); word-break: break-all;">
              <div><strong>quantity_ct_b64:</strong> {{ lastTxResult.quantityCtPreview }}</div>
              <div><strong>metadata_ct_b64:</strong> {{ lastTxResult.metadataCtPreview }}</div>
            </div>
          </div>

          <div class="cv-cipher-pair">
            <div>
              <div class="cv-overline" style="margin-bottom: 6px;">Bill Ciphertext (Server)</div>
              <div class="cv-ct-pill">
                <Lock :size="12" style="flex-shrink: 0;" />
                <span class="cv-ct-pill-text cv-mono-ct">
                  {{ lastTxResult.decBill.ciphertextPreview }}
                </span>
              </div>
              <div class="subtle small cv-num" style="margin-top: 6px;">
                {{ lastTxResult.decBill.ciphertextBinaryBytes }} B bin /
                {{ lastTxResult.decBill.ciphertextBase64Bytes }} B Base64
              </div>
            </div>
            <div>
              <div class="cv-overline" style="margin-bottom: 6px;">Decrypted Bill (Client sk)</div>
              <div class="cv-num" style="font-size: 1.25rem; font-weight: 700; color: var(--cv-text-primary);">
                {{ lastTxResult.decBill.roundedDisplay }}
              </div>
              <div class="cv-num small muted">
                Raw float: {{ lastTxResult.decBill.rawValue.toFixed(8) }}
              </div>
              <div class="cv-num small subtle">
                e_abs: {{ lastTxResult.billAbsError.toExponential(3) }}
                <span v-if="lastTxResult.billRelError !== null">
                  · e_rel: {{ lastTxResult.billRelError.toExponential(3) }}
                </span>
              </div>
            </div>
          </div>

          <div class="cv-cipher-pair">
            <div>
              <div class="cv-overline" style="margin-bottom: 6px;">Updated Balance Ciphertext</div>
              <div class="cv-ct-pill">
                <Lock :size="12" style="flex-shrink: 0;" />
                <span class="cv-ct-pill-text cv-mono-ct">
                  {{ lastTxResult.decBalance.ciphertextPreview }}
                </span>
              </div>
              <div class="subtle small cv-num" style="margin-top: 6px;">
                {{ lastTxResult.decBalance.ciphertextBinaryBytes }} B bin /
                {{ lastTxResult.decBalance.ciphertextBase64Bytes }} B Base64
              </div>
            </div>
            <div>
              <div class="cv-overline" style="margin-bottom: 6px;">Decrypted Balance (Client sk)</div>
              <div
                class="cv-num"
                style="font-size: 1.25rem; font-weight: 700;"
                :style="{
                  color:
                    lastTxResult.decBalance.rawValue < -0.0001
                      ? 'var(--cv-danger-text)'
                      : 'var(--cv-client-text)',
                }"
              >
                {{ lastTxResult.decBalance.roundedDisplay }}
              </div>
              <div class="cv-num small muted">
                Raw float: {{ lastTxResult.decBalance.rawValue.toFixed(8) }}
              </div>
            </div>
          </div>
        </div>

        <div v-else class="cv-empty">
          <ShieldCheck :size="30" style="color: var(--cv-client-solid); opacity: 0.7;" />
          <div>No checkout run in this session yet. Select a product and run a transaction.</div>
        </div>
      </section>
    </div>

    <!-- Right Column: Sticky Encrypted Checkout Drawer -->
    <aside class="cv-panel cv-panel-sticky">
      <div class="cv-panel-head">
        <div>
          <div class="cv-overline">Encrypted Checkout</div>
          <h2>Transact Configuration</h2>
        </div>
        <span class="cv-badge client">
          <Lock :size="10" />
          E2E ENCRYPTED
        </span>
      </div>
      <p class="cv-subtitle" style="margin-bottom: 14px;">
        Selected: <strong style="color: var(--cv-text-primary);">{{ selectedProduct?.name }}</strong>
        ({{ formatCurrency(selectedProduct?.unit_price ?? 0) }})
      </p>

      <!-- Privacy Split Disclosure -->
      <div class="cv-privacy-split">
        <div class="cv-privacy-col cloud">
          <div class="cv-overline" style="color: var(--cv-cloud-text); margin-bottom: 4px;">
            Server Sees (Open)
          </div>
          <div class="muted" style="line-height: 1.4;">
            <code>user_id</code>, <code>product_id</code>, <code>discount_code</code>, catalog
            <code>p, d, k</code>
          </div>
        </div>
        <div class="cv-privacy-col client">
          <div class="cv-overline" style="color: var(--cv-client-text); margin-bottom: 4px;">
            Stays Encrypted
          </div>
          <div class="muted" style="line-height: 1.4;">
            <code>Enc(q)</code>, <code>Enc(meta)</code>, <code>Enc(bill)</code>,
            <code>Enc(balance)</code>
          </div>
        </div>
      </div>

      <!-- Formula Preview -->
      <div class="cv-formula-box">
        <div class="row-between" style="margin-bottom: 6px;">
          <span class="cv-overline">Homomorphic Circuit</span>
          <span class="cv-badge cloud">2 Mult Levels · Relin + Rescale</span>
        </div>
        <div class="cv-num small" style="color: var(--cv-text-primary);">
          Enc(t) = (Enc(p) ⊗ Enc(q) ⊗ Enc(1 - d)) ⊖ Enc(k)
        </div>
      </div>

      <div class="cv-form-group">
        <label for="tx-qty">
          <span>Quantity (q)</span>
          <span class="cv-pill client" style="padding: 1px 7px; font-size: 0.68rem;">
            <Lock :size="10" /> Encrypted before sending
          </span>
        </label>
        <input
          id="tx-qty"
          v-model.number="quantity"
          type="number"
          step="any"
          min="0.01"
          class="cv-input cv-num"
        />
      </div>

      <div class="cv-form-group">
        <label for="tx-discount">Discount Rule</label>
        <select id="tx-discount" v-model="selectedDiscountCode" class="cv-select">
          <option
            v-for="disc in store.state.discounts"
            :key="disc.discount_code"
            :value="disc.discount_code"
          >
            {{ disc.discount_code }} (#{{ disc.numeric_id }}) — {{ disc.label }}
          </option>
        </select>
      </div>

      <!-- Client Pre-Flight Estimate -->
      <div class="cv-inset-box" style="margin-bottom: 14px;">
        <div class="row-between" style="margin-bottom: 6px;">
          <span class="row-gap small" style="color: var(--cv-text-secondary); font-weight: 600;">
            <Calculator :size="14" style="color: var(--cv-cloud-text);" />
            Client Reference Estimate
          </span>
          <strong class="cv-num" style="font-size: 1.05rem; color: var(--cv-text-primary);">
            {{ formatCurrency(referenceBill) }}
          </strong>
        </div>
        <div class="cv-num small subtle">
          ({{ selectedProduct?.unit_price }} × {{ quantity }} × (1 -
          {{ selectedDiscount?.percentage_discount }})) - {{ selectedDiscount?.fixed_cut }}
          <span class="muted">(raw: {{ referenceBill }})</span>
        </div>
      </div>

      <div
        v-if="preflightOverdraft"
        class="cv-banner warning"
        style="margin-bottom: 14px; padding: 10px 12px; font-size: 0.78rem;"
      >
        <div class="row-gap">
          <AlertTriangle :size="15" />
          <span>
            <strong>Pre-Flight Overdraft Notice:</strong> Reference bill exceeds current balance.
            Server will still evaluate homomorphically and yield a negative balance (U06).
          </span>
        </div>
      </div>

      <button
        class="cv-btn cv-btn-primary"
        style="width: 100%; padding: 11px 16px;"
        :disabled="store.state.busy || !store.activeAccount.value"
        @click="handleCheckout"
      >
        <ShoppingCart :size="16" />
        {{
          store.activeAccount.value
            ? 'Encrypt & Confirm Homomorphic Transact'
            : 'Activate or Import an Account First'
        }}
      </button>
    </aside>
  </div>
</template>
