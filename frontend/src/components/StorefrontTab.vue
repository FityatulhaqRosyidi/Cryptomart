<script setup lang="ts">
import { computed, ref } from 'vue'
import { ShoppingCart, ShieldCheck, AlertTriangle, Calculator } from 'lucide-vue-next'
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
  <div class="grid-storefront">
    <section class="card">
      <div class="row-between" style="margin-bottom: 6px;">
        <div>
          <div class="section-eyebrow">E-Commerce Catalog</div>
          <h2 style="margin-bottom: 0;">Catalog & Encrypted Checkout (Transact)</h2>
        </div>
        <span class="pill accent">Source: {{ store.state.catalogSource }}</span>
      </div>
      <p class="card-subtitle">
        Quantity <code>q</code> and metadata vector <code>[prod_id, q, disc_id]</code> are
        encrypted client-side with CKKS before calling <code>POST /api/transact</code>.
      </p>

      <div class="form-group">
        <label>Select Product</label>
        <div class="grid-products">
          <div
            v-for="prod in store.state.products"
            :key="prod.product_id"
            class="product-card"
            :class="{ selected: prod.product_id === selectedProductId }"
            @click="selectedProductId = prod.product_id"
          >
            <div>
              <div class="product-card-top">
                <span class="product-category">{{ prod.category }}</span>
                <span
                  class="pill mono"
                  :class="prod.product_id === selectedProductId ? 'accent' : ''"
                >
                  {{ prod.product_id }} (#{{ prod.numeric_id }})
                </span>
              </div>
              <div class="product-name">{{ prod.name }}</div>
              <div class="muted small" style="margin-top: 4px;">
                {{ prod.description }}
              </div>
            </div>
            <div class="row-between" style="padding-top: 8px; border-top: 1px solid var(--line);">
              <span class="small muted">Unit Price</span>
              <span class="product-price mono">{{ formatCurrency(prod.unit_price) }}</span>
            </div>
          </div>
        </div>
      </div>

      <div class="grid-2" style="gap: 14px;">
        <div class="form-group">
          <label for="tx-qty">Quantity (q)</label>
          <input
            id="tx-qty"
            v-model.number="quantity"
            type="number"
            step="any"
            min="0.01"
            class="input mono"
          />
        </div>

        <div class="form-group">
          <label for="tx-discount">Discount Rule</label>
          <select id="tx-discount" v-model="selectedDiscountCode" class="select">
            <option
              v-for="disc in store.state.discounts"
              :key="disc.discount_code"
              :value="disc.discount_code"
            >
              {{ disc.discount_code }} (#{{ disc.numeric_id }}) — {{ disc.label }}
            </option>
          </select>
        </div>
      </div>

      <div class="summary-box">
        <div class="row-between" style="margin-bottom: 6px;">
          <div class="row-gap">
            <Calculator :size="15" style="color: var(--blue);" />
            <strong style="color: var(--navy); font-size: 0.86rem;">
              Client-Side Reference Calculation (Validation Only)
            </strong>
          </div>
          <span class="summary-total mono">{{ formatCurrency(referenceBill) }}</span>
        </div>
        <div class="small muted">
          Formula: <code>t = (p × q × (1 - d)) - k</code>
        </div>
        <div class="mono small" style="margin-top: 6px; color: var(--slate);">
          ({{ selectedProduct?.unit_price }} × {{ quantity }} × (1 -
          {{ selectedDiscount?.percentage_discount }})) - {{ selectedDiscount?.fixed_cut }} =
          <strong>{{ formatCurrency(referenceBill) }}</strong>
          <span class="muted"> (raw: {{ referenceBill }})</span>
        </div>
      </div>

      <button
        class="btn btn-cta"
        style="width: 100%;"
        :disabled="store.state.busy || !store.activeAccount.value"
        @click="handleCheckout"
      >
        <ShoppingCart :size="17" />
        {{
          store.activeAccount.value
            ? 'Encrypt Quantity & Metadata → Checkout (POST /api/transact)'
            : 'Activate or Import an Account First'
        }}
      </button>
    </section>

    <aside class="card card-sticky">
      <div class="section-eyebrow">Homomorphic Receipt</div>
      <h2>Last Encrypted Transaction Output</h2>
      <p class="card-subtitle">
        Server evaluates two ciphertext×ciphertext multiplications (<code>relinearize</code> +
        <code>rescale</code>) without knowing <code>q</code> or <code>sk</code>.
      </p>

      <div
        v-if="store.isNegativeBalance.value"
        class="banner warning"
        style="margin-bottom: 16px;"
      >
        <div class="row-gap">
          <AlertTriangle :size="18" />
          <span>
            <strong>Negative Balance Warning:</strong> Decrypted balance is below zero (overdraft
            permitted by spec U06; client detected negative balance after decryption).
          </span>
        </div>
      </div>

      <div v-if="lastTxResult" style="display: grid; gap: 14px;">
        <div class="row-between">
          <span class="muted small" style="font-weight: 700;">Transaction ID</span>
          <span class="pill accent mono">{{ lastTxResult.transaction_id }}</span>
        </div>

        <div>
          <div class="cipher-box-label">Sent Encrypted Inputs (Client → Server)</div>
          <div class="cipher-snippet">
            <div><strong>quantity_ct_b64:</strong> {{ lastTxResult.quantityCtPreview }}</div>
            <div><strong>metadata_ct_b64:</strong> {{ lastTxResult.metadataCtPreview }}</div>
          </div>
        </div>

        <div class="cipher-pair">
          <div>
            <div class="cipher-box-label">Bill Ciphertext (Base64 Preview)</div>
            <div class="cipher-snippet">{{ lastTxResult.decBill.ciphertextPreview }}</div>
            <div class="muted small mono" style="margin-top: 6px;">
              {{ lastTxResult.decBill.ciphertextBinaryBytes }} B bin /
              {{ lastTxResult.decBill.ciphertextBase64Bytes }} B Base64
            </div>
          </div>
          <div>
            <div class="cipher-box-label">Decrypted Bill (Client sk)</div>
            <div class="mono" style="font-size: 1.25rem; font-weight: 800; color: var(--navy);">
              {{ lastTxResult.decBill.roundedDisplay }}
            </div>
            <div class="mono small muted">
              Raw float: {{ lastTxResult.decBill.rawValue.toFixed(8) }}
            </div>
            <div class="mono small muted">
              e_abs: {{ lastTxResult.billAbsError.toExponential(3) }}
              <span v-if="lastTxResult.billRelError !== null">
                | e_rel: {{ lastTxResult.billRelError.toExponential(3) }}
              </span>
            </div>
          </div>
        </div>

        <div class="cipher-pair">
          <div>
            <div class="cipher-box-label">Updated Balance Ciphertext (Base64)</div>
            <div class="cipher-snippet">{{ lastTxResult.decBalance.ciphertextPreview }}</div>
            <div class="muted small mono" style="margin-top: 6px;">
              {{ lastTxResult.decBalance.ciphertextBinaryBytes }} B bin /
              {{ lastTxResult.decBalance.ciphertextBase64Bytes }} B Base64
            </div>
          </div>
          <div>
            <div class="cipher-box-label">Decrypted Balance (Client sk)</div>
            <div
              class="mono"
              style="font-size: 1.25rem; font-weight: 800;"
              :style="{
                color: lastTxResult.decBalance.rawValue < -0.0001 ? 'var(--danger)' : 'var(--success)',
              }"
            >
              {{ lastTxResult.decBalance.roundedDisplay }}
            </div>
            <div class="mono small muted">
              Raw float: {{ lastTxResult.decBalance.rawValue.toFixed(8) }}
            </div>
          </div>
        </div>
      </div>

      <div v-else class="empty-state">
        <ShieldCheck :size="32" />
        <div>No checkout run in this session yet. Select a product and run a transaction.</div>
      </div>
    </aside>
  </div>
</template>
