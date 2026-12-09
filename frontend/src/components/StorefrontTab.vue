<script setup lang="ts">
import { computed, ref } from 'vue'
import { ShoppingCart, CheckCircle2, AlertTriangle } from 'lucide-vue-next'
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
    <!-- Product Catalog -->
    <section class="cv-section">
      <div class="row-between" style="margin-bottom: 4px;">
        <h2>Shop Featured Items</h2>
        <span class="cv-pill tertiary">{{ store.state.products.length }} items available</span>
      </div>
      <p class="cv-lead">
        Choose your favorite item below and adjust your order on the right to check out in one click.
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
              <span class="cv-overline">{{ prod.category }}</span>
              <span
                v-if="prod.product_id === selectedProductId"
                class="cv-pill primary"
                style="padding: 1px 7px; font-size: 0.66rem;"
              >
                Selected
              </span>
            </div>
            <div class="cv-product-name">{{ prod.name }}</div>
            <div class="subtle small" style="margin-top: 4px; line-height: 1.4;">
              {{ prod.description }}
            </div>
          </div>
          <div class="row-between" style="padding-top: 6px;">
            <span class="cv-num subtle" style="font-size: 0.7rem;">{{ prod.product_id }}</span>
            <span class="cv-product-price cv-num">{{ formatCurrency(prod.unit_price) }}</span>
          </div>
        </div>
      </div>
    </section>

    <!-- Sticky Checkout & Instant Receipt -->
    <aside class="cv-section cv-section-sticky">
      <h2>Order Summary</h2>
      <p class="cv-lead">
        Confirm your quantity and promo code — your purchase total is applied automatically.
      </p>

      <div class="cv-inset" style="margin-bottom: 14px;">
        <div class="row-between">
          <div>
            <div style="font-weight: 600;">{{ selectedProduct?.name }}</div>
            <div class="small subtle cv-num">{{ formatCurrency(selectedProduct?.unit_price ?? 0) }} each</div>
          </div>
          <span class="cv-pill tertiary cv-num">{{ selectedProduct?.product_id }}</span>
        </div>
      </div>

      <div class="cv-grid-2" style="gap: 10px;">
        <div class="cv-form-group">
          <label for="tx-qty">Quantity</label>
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
          <label for="tx-discount">Promo Code</label>
          <select id="tx-discount" v-model="selectedDiscountCode" class="cv-select">
            <option
              v-for="disc in store.state.discounts"
              :key="disc.discount_code"
              :value="disc.discount_code"
            >
              {{ disc.discount_code }} — {{ disc.label }}
            </option>
          </select>
        </div>
      </div>

      <div class="cv-inset" style="margin-bottom: 14px;">
        <div class="row-between">
          <span class="small muted">Estimated Total</span>
          <strong class="cv-num" style="font-size: 1.15rem; text-align: right; max-width: 100%;">
            {{ formatCurrency(referenceBill) }}
          </strong>
        </div>
      </div>

      <div
        v-if="preflightOverdraft"
        class="cv-banner warning"
        style="margin-bottom: 14px; padding: 9px 12px; font-size: 0.78rem;"
      >
        <div class="row-gap">
          <AlertTriangle :size="15" />
          <span>This order exceeds your current balance — you can still complete it or top up first.</span>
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
            ? 'Place Private Order'
            : 'Activate Your Account First (Menu → Account)'
        }}
      </button>

      <!-- Compact Latest Order Receipt -->
      <div
        v-if="lastTxResult"
        class="cv-inset"
        style="margin-top: 16px; display: flex; flex-direction: column; gap: 10px;"
      >
        <div class="row-between" style="min-width: 0;">
          <span class="row-gap small" style="font-weight: 600; color: var(--cv-primary-text); flex-shrink: 0;">
            <CheckCircle2 :size="15" /> Order Confirmed
          </span>
          <span
            class="cv-pill tertiary cv-num"
            style="max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;"
          >
            {{ lastTxResult.transaction_id }}
          </span>
        </div>
        <div class="row-between small" style="min-width: 0;">
          <span class="muted" style="flex-shrink: 0;">Final Bill</span>
          <strong class="cv-num" style="text-align: right; min-width: 0; max-width: 100%;">
            {{ lastTxResult.decBill.roundedDisplay }}
          </strong>
        </div>
        <div class="row-between small" style="min-width: 0;">
          <span class="muted" style="flex-shrink: 0;">Remaining Balance</span>
          <strong
            class="cv-num"
            style="text-align: right; min-width: 0; max-width: 100%;"
            :style="{
              color:
                lastTxResult.decBalance.rawValue < -0.0001
                  ? 'var(--cv-danger-text)'
                  : 'var(--cv-primary-text)',
            }"
          >
            {{ lastTxResult.decBalance.roundedDisplay }}
          </strong>
        </div>
        <div class="cv-ct-pill" style="background: var(--cv-panel);" :title="lastTxResult.decBill.ciphertextPreview">
          <span class="cv-ct-pill-text">Receipt: {{ lastTxResult.decBill.ciphertextPreview }}</span>
        </div>
      </div>
    </aside>
  </div>
</template>
