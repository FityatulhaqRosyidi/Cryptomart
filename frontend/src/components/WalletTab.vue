<script setup lang="ts">
import { ref } from 'vue'
import {
  KeyRound,
  PlusCircle,
  RefreshCw,
  AlertTriangle,
  Eye,
  EyeOff,
  UserPlus,
} from 'lucide-vue-next'
import type { CkksProfileId } from '../types/cryptomart'
import { CKKS_PROFILES, DEFAULT_CKKS_PROFILE_ID } from '../config/ckksProfiles'
import { useCryptomartStore } from '../composables/useCryptomartStore'

const store = useCryptomartStore()

const newUserId = ref('alice')
const selectedProfileId = ref<CkksProfileId>(DEFAULT_CKKS_PROFILE_ID)
const topupAmount = ref<number>(100000)
const maskBalance = ref(false)
const showCreateForm = ref(false)

const topupPresets = [
  { label: '+25k', value: 25000 },
  { label: '+50k', value: 50000 },
  { label: '+100k', value: 100000 },
  { label: '+12.5k dec', value: 12500.75 },
]

async function handleActivate() {
  await store.createAndActivateAccount(newUserId.value, selectedProfileId.value)
  if (store.activeAccount.value) {
    showCreateForm.value = false
  }
}

async function handleTopup() {
  await store.topup(topupAmount.value)
}
</script>

<template>
  <div class="cv-stack">
    <!-- Active Wallet Strip (Compact Balance + Instant Top-Up) -->
    <section
      v-if="store.activeAccount.value"
      class="cv-wallet-strip"
      :class="{ overdraft: store.isNegativeBalance.value }"
    >
      <div>
        <div class="row-between" style="margin-bottom: 6px;">
          <div class="row-gap">
            <span class="cv-overline">Your Private Balance</span>
            <span class="cv-pill primary">{{ store.activeAccount.value.user_id }}</span>
          </div>
          <div class="row-gap">
            <button
              class="cv-icon-btn"
              style="width: 28px; height: 28px;"
              :aria-label="maskBalance ? 'Show balance' : 'Hide balance'"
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
              Refresh
            </button>
            <button
              class="cv-btn cv-btn-secondary cv-btn-sm"
              @click="showCreateForm = !showCreateForm"
            >
              <UserPlus :size="13" />
              New Account
            </button>
          </div>
        </div>

        <div v-if="store.state.latestBalanceResult">
          <div class="cv-balance-hero" :class="{ negative: store.isNegativeBalance.value }">
            {{ maskBalance ? 'Rp ••••••••' : store.state.latestBalanceResult.roundedDisplay }}
          </div>
          <div class="row-gap" style="margin-top: 6px;">
            <span class="small subtle cv-num">
              Exact: {{ maskBalance ? '••••••' : store.state.latestBalanceResult.rawValue.toFixed(6) }}
            </span>
            <span v-if="store.isNegativeBalance.value" class="cv-pill danger">
              <AlertTriangle :size="11" /> Overdraft — add funds to restore
            </span>
          </div>
        </div>
        <div v-else class="small muted" style="padding: 6px 0;">
          Tap <strong>Refresh</strong> to view your latest balance, or add funds on the right to start shopping.
        </div>
      </div>

      <!-- Compact Quick Top-Up -->
      <div class="cv-inset">
        <div class="row-between" style="margin-bottom: 8px;">
          <span class="cv-overline">Quick Top-Up</span>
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
        <div class="row-gap">
          <input
            id="topup-amt"
            v-model.number="topupAmount"
            type="number"
            step="any"
            min="0.01"
            class="cv-input cv-num"
            style="flex: 1; min-width: 120px; background: var(--cv-panel);"
            aria-label="Top-up amount"
          />
          <button
            class="cv-btn cv-btn-primary"
            :disabled="store.state.busy"
            @click="handleTopup"
          >
            <PlusCircle :size="15" />
            Add Funds
          </button>
        </div>
      </div>
    </section>

    <!-- Account Activation Form (Shown automatically when no account, or toggled via New Account) -->
    <section v-if="!store.activeAccount.value || showCreateForm" class="cv-section">
      <div class="row-between" style="margin-bottom: 4px;">
        <h2>Create Your Private Account</h2>
        <span class="cv-pill primary">Ready in seconds</span>
      </div>
      <p class="cv-lead">
        Set up a personal shopping wallet that keeps your balance and purchase quantities private.
        Pick a username below to get started.
      </p>

      <div class="cv-grid-2" style="gap: 14px;">
        <div class="cv-form-group" style="margin-bottom: 0;">
          <label for="act-uid">Username</label>
          <input
            id="act-uid"
            v-model="newUserId"
            type="text"
            class="cv-input"
            placeholder="e.g., alice or bob"
          />
        </div>

        <div class="cv-form-group" style="margin-bottom: 0;">
          <label for="act-profile">Protection Tier</label>
          <select id="act-profile" v-model="selectedProfileId" class="cv-select">
            <option v-for="prof in Object.values(CKKS_PROFILES)" :key="prof.id" :value="prof.id">
              {{ prof.name }}
            </option>
          </select>
        </div>
      </div>

      <div class="row-between" style="margin-top: 14px;">
        <span class="small subtle">
          Your personal key stays safely on this device — you can back it up anytime in Orders &amp; Vault.
        </span>
        <button
          class="cv-btn cv-btn-primary"
          :disabled="store.state.busy"
          @click="handleActivate"
        >
          <KeyRound :size="15" />
          Activate Account
        </button>
      </div>
    </section>
  </div>
</template>
