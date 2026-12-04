<script setup lang="ts">
import { ref } from 'vue'
import {
  Wallet,
  KeyRound,
  PlusCircle,
  RefreshCw,
  AlertTriangle,
  Lock,
  Cloud,
  Eye,
  EyeOff,
} from 'lucide-vue-next'
import type { CkksProfileId } from '../types/cryptomart'
import { CKKS_PROFILES, DEFAULT_CKKS_PROFILE_ID } from '../config/ckksProfiles'
import { useCryptomartStore } from '../composables/useCryptomartStore'

const store = useCryptomartStore()

const newUserId = ref('alice')
const selectedProfileId = ref<CkksProfileId>(DEFAULT_CKKS_PROFILE_ID)
const topupAmount = ref<number>(100000)
const maskBalance = ref(false)

const topupPresets = [
  { label: '+Rp 25.000', value: 25000 },
  { label: '+Rp 50.000', value: 50000 },
  { label: '+Rp 100.000', value: 100000 },
  { label: '+12500.75 (Decimal)', value: 12500.75 },
]

async function handleActivate() {
  await store.createAndActivateAccount(newUserId.value, selectedProfileId.value)
}

async function handleTopup() {
  await store.topup(topupAmount.value)
}
</script>

<template>
  <div style="display: grid; gap: 20px;">
    <!-- DualLensBalanceCard (Full-width Hero when account is active) -->
    <div
      v-if="store.activeAccount.value"
      class="cv-dual-lens"
      :class="{ overdraft: store.isNegativeBalance.value }"
    >
      <div class="cv-lens-client">
        <div>
          <div class="row-between" style="margin-bottom: 10px;">
            <div class="row-gap">
              <span class="cv-overline">Decrypted Balance</span>
              <span class="cv-badge client">
                <Lock :size="10" />
                CLIENT LOCAL · SK ISOLATED
              </span>
            </div>
            <div class="row-gap">
              <button
                class="cv-icon-btn"
                style="width: 28px; height: 28px;"
                :aria-label="maskBalance ? 'Reveal balance' : 'Mask balance'"
                @click="maskBalance = !maskBalance"
              >
                <EyeOff v-if="maskBalance" :size="14" />
                <Eye v-else :size="14" />
              </button>
              <button
                class="cv-btn cv-btn-secondary cv-btn-sm"
                :disabled="store.state.busy"
                @click="store.checkBalance"
              >
                <RefreshCw :size="13" />
                CheckBalance
              </button>
            </div>
          </div>

          <div v-if="store.state.latestBalanceResult">
            <div
              class="cv-balance-hero"
              :class="{ negative: store.isNegativeBalance.value }"
            >
              {{ maskBalance ? 'Rp ••••••••' : store.state.latestBalanceResult.roundedDisplay }}
            </div>

            <div class="row-gap" style="margin-top: 10px;">
              <span class="cv-pill cv-num">
                Raw: {{ maskBalance ? '••••••' : store.state.latestBalanceResult.rawValue.toFixed(10) }}
              </span>
              <span
                v-if="store.activeAccount.value.reference_balance !== undefined"
                class="cv-pill warning cv-num"
              >
                Ref {{ store.activeAccount.value.reference_balance }} · |y - ŷ| =
                {{
                  Math.abs(
                    store.activeAccount.value.reference_balance -
                      store.state.latestBalanceResult.rawValue
                  ).toExponential(2)
                }}
              </span>
            </div>
          </div>
          <div v-else class="muted small" style="padding: 8px 0;">
            Click <strong>CheckBalance</strong> to fetch and locally decrypt your current on-server
            CKKS balance ciphertext.
          </div>
        </div>

        <div
          v-if="store.isNegativeBalance.value"
          class="cv-banner error"
          style="margin: 6px 0 0; padding: 10px 12px;"
        >
          <div class="row-gap">
            <AlertTriangle :size="16" />
            <span>
              <strong>Overdraft Detected:</strong> Negative balance after decryption (server cannot
              verify balance homomorphically). Top up below to restore positive balance.
            </span>
          </div>
        </div>
      </div>

      <div class="cv-lens-server">
        <div class="row-between">
          <span class="cv-overline">Server Ciphertext State</span>
          <span class="cv-badge cloud">
            <Cloud :size="10" />
            CLOUD FHE
          </span>
        </div>

        <div v-if="store.state.latestBalanceResult" style="display: grid; gap: 8px;">
          <div class="cv-ct-pill">
            <Lock :size="12" style="flex-shrink: 0;" />
            <span class="cv-ct-pill-text cv-mono-ct">
              {{ store.state.latestBalanceResult.ciphertextPreview }}
            </span>
          </div>
          <div class="row-between small subtle cv-num">
            <span>{{ store.state.latestBalanceResult.ciphertextBinaryBytes }} B bin</span>
            <span>{{ (store.state.latestBalanceResult.ciphertextBase64Bytes / 1024).toFixed(1) }} KiB Base64</span>
          </div>
        </div>
        <div v-else class="subtle small">No balance ciphertext fetched yet.</div>

        <div class="row-between small muted" style="padding-top: 8px; border-top: 1px solid var(--cv-border-subtle);">
          <span>User: <strong class="cv-num" style="color: var(--cv-text-primary);">{{ store.activeAccount.value.user_id }}</strong></span>
          <span class="cv-num">{{ CKKS_PROFILES[store.activeAccount.value.profile_id].id }}</span>
        </div>
      </div>
    </div>

    <div class="cv-grid-2">
      <!-- Activate Account Card -->
      <section class="cv-panel">
        <div class="cv-panel-head">
          <div>
            <div class="cv-overline">Onboarding · Keygen</div>
            <h2>1. Activate Account (Activate)</h2>
          </div>
          <span class="cv-badge client">
            <Lock :size="10" />
            LOCAL KEYGEN
          </span>
        </div>
        <p class="cv-subtitle">
          Generates <code>sk</code>, <code>pk</code>, <code>rk</code>, and CKKS parameters in browser
          WASM, encrypts initial balance <code>0.0</code>, and sends only public artifacts to
          <code>POST /api/activate</code>.
        </p>

        <div class="cv-form-group">
          <label for="act-uid">User ID</label>
          <input
            id="act-uid"
            v-model="newUserId"
            type="text"
            class="cv-input"
            placeholder="e.g., alice or bob"
          />
        </div>

        <div class="cv-form-group">
          <label for="act-profile">CKKS Parameter Profile</label>
          <select id="act-profile" v-model="selectedProfileId" class="cv-select">
            <option v-for="prof in Object.values(CKKS_PROFILES)" :key="prof.id" :value="prof.id">
              {{ prof.name }}
            </option>
          </select>
          <p class="muted small" style="margin: 8px 0 10px;">
            {{ CKKS_PROFILES[selectedProfileId].description }}
          </p>
          <div class="cv-spec-grid">
            <div class="cv-spec-tile">
              <span>Poly Degree N</span>
              <strong class="cv-num">{{ CKKS_PROFILES[selectedProfileId].polyModulusDegree }}</strong>
            </div>
            <div class="cv-spec-tile">
              <span>Scale Δ</span>
              <strong class="cv-num">2^{{ CKKS_PROFILES[selectedProfileId].scaleBits }}</strong>
            </div>
            <div class="cv-spec-tile">
              <span>Security</span>
              <strong class="cv-num">{{ CKKS_PROFILES[selectedProfileId].securityLevel }}</strong>
            </div>
            <div class="cv-spec-tile">
              <span>ModChain</span>
              <strong class="cv-num">
                [{{ CKKS_PROFILES[selectedProfileId].coeffModulusBitSizes.join(', ') }}]
              </strong>
            </div>
          </div>
        </div>

        <button
          class="cv-btn cv-btn-primary"
          style="width: 100%;"
          :disabled="store.state.busy"
          @click="handleActivate"
        >
          <KeyRound :size="16" />
          Generate Keys Locally & Activate Account
        </button>
      </section>

      <!-- Top-Up Action Card -->
      <section class="cv-panel">
        <div class="cv-panel-head">
          <div>
            <div class="cv-overline">Homomorphic Addition</div>
            <h2>2. Encrypted Wallet Top-Up (Topup)</h2>
          </div>
          <span class="cv-badge cloud">
            <Cloud :size="10" />
            c_b ⊕ c_topup
          </span>
        </div>
        <p class="cv-subtitle">
          Encrypts your nominal locally with <code>pk</code> and sends only ciphertext to
          <code>POST /api/topup</code>. Supports integers and fractional decimals.
        </p>

        <div v-if="!store.activeAccount.value" class="cv-empty">
          <Wallet :size="28" style="color: var(--cv-brand-primary); opacity: 0.7;" />
          <div>
            No active account selected. Activate a new account on the left or import keys in Key
            Vault.
          </div>
        </div>

        <template v-else>
          <div class="cv-form-group">
            <label>Quick Presets</label>
            <div class="cv-chip-row">
              <button
                v-for="preset in topupPresets"
                :key="preset.value"
                type="button"
                class="cv-chip cv-num"
                @click="topupAmount = preset.value"
              >
                {{ preset.label }}
              </button>
            </div>
          </div>

          <div class="cv-form-group">
            <label for="topup-amt">
              <span>Top-Up Nominal</span>
              <span class="cv-pill client" style="padding: 1px 7px; font-size: 0.68rem;">
                <Lock :size="10" /> Encrypted locally
              </span>
            </label>
            <input
              id="topup-amt"
              v-model.number="topupAmount"
              type="number"
              step="any"
              min="0.01"
              class="cv-input cv-num"
            />
          </div>

          <div class="cv-inset-box" style="margin-bottom: 16px;">
            <div class="cv-overline" style="margin-bottom: 4px;">Before Sending Preview</div>
            <div class="small muted">
              Plaintext <strong class="cv-num" style="color: var(--cv-text-primary);">{{ topupAmount || 0 }}</strong>
              will be encoded &amp; encrypted as <code>Enc(pk, nominal)</code> locally, then
              homomorphically added (<code>c_b' = c_b ⊕ c_topup</code>) on the server.
            </div>
          </div>

          <button
            class="cv-btn cv-btn-client"
            style="width: 100%;"
            :disabled="store.state.busy"
            @click="handleTopup"
          >
            <PlusCircle :size="16" />
            Encrypt & Top Up
          </button>
        </template>
      </section>
    </div>
  </div>
</template>
