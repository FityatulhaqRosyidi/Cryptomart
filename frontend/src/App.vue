<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  Shield,
  ShoppingBag,
  Wallet,
  History,
  KeyRound,
  Layers,
  Activity,
  Server,
  X,
  Sun,
  Moon,
  Lock,
  Cloud,
} from 'lucide-vue-next'
import { useCryptomartStore } from './composables/useCryptomartStore'
import StorefrontTab from './components/StorefrontTab.vue'
import WalletTab from './components/WalletTab.vue'
import HistoryTab from './components/HistoryTab.vue'
import KeyVaultTab from './components/KeyVaultTab.vue'
import SimdBatchTab from './components/SimdBatchTab.vue'
import MetricsApiTab from './components/MetricsApiTab.vue'

type TabId = 'store' | 'wallet' | 'history' | 'vault' | 'simd' | 'metrics'

const store = useCryptomartStore()
const activeTab = ref<TabId>('wallet')
const apiBaseInput = ref(store.state.apiBaseUrl)
const theme = ref<'dark' | 'light'>('dark')

const latestMetric = computed(() => store.state.metrics[0] ?? null)

function applyTheme(next: 'dark' | 'light') {
  theme.value = next
  document.documentElement.setAttribute('data-theme', next)
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) {
    meta.setAttribute('content', next === 'dark' ? '#090B10' : '#F6F8FC')
  }
  try {
    localStorage.setItem('cv_theme', next)
  } catch {
    // ignore storage errors
  }
}

function toggleTheme() {
  applyTheme(theme.value === 'dark' ? 'light' : 'dark')
}

onMounted(() => {
  try {
    const saved = localStorage.getItem('cv_theme')
    if (saved === 'light' || saved === 'dark') {
      applyTheme(saved)
    }
  } catch {
    // ignore
  }
  store.loadStoredAccounts()
  store.refreshCatalog()
})

function handleAccountChange(event: Event) {
  const val = (event.target as HTMLSelectElement).value
  store.updateSettings({ activeUserId: val })
}

function applyApiUrl() {
  store.updateSettings({ apiBaseUrl: apiBaseInput.value.trim() })
  store.refreshCatalog()
}
</script>

<template>
  <div class="cv-shell">
    <div class="cv-header-wrap">
      <header class="cv-topbar">
        <div class="cv-brand">
          <div class="cv-brand-mark" aria-hidden="true">
            <Shield :size="19" />
          </div>
          <div>
            <div class="cv-brand-title">
              <h1>Cryptomart</h1>
              <span class="cv-pill cloud cv-num">
                N={{ store.activeProfile.value.polyModulusDegree }} · Δ=2^{{
                  store.activeProfile.value.scaleBits
                }}
              </span>
            </div>
            <p class="cv-brand-sub">
              CipherVault CKKS FHE Commerce · Secret Key Never Leaves Browser
            </p>
          </div>
        </div>

        <div class="cv-topbar-controls">
          <span class="cv-badge client">
            <Lock :size="11" />
            CLIENT LOCAL · SK ISOLATED
          </span>
          <span class="cv-badge cloud">
            <Cloud :size="11" />
            CLOUD FHE · CIPHERTEXT ONLY
          </span>

          <div class="cv-control-pill">
            <label for="active-account-select">Vault</label>
            <select
              id="active-account-select"
              class="cv-control-select"
              :value="store.state.activeUserId"
              @change="handleAccountChange"
            >
              <option value="" disabled>-- None --</option>
              <option
                v-for="acct in store.accountList.value"
                :key="acct.user_id"
                :value="acct.user_id"
              >
                {{ acct.user_id }} ({{ acct.profile_id === 'standard_8192' ? 'N=8192' : 'N=16384' }})
              </option>
            </select>
          </div>

          <div class="cv-control-pill">
            <Server :size="13" class="subtle" style="margin-left: 4px;" />
            <input
              v-model="apiBaseInput"
              type="text"
              class="cv-control-input cv-num"
              aria-label="Backend API URL"
              @keyup.enter="applyApiUrl"
            />
            <button class="cv-btn cv-btn-secondary cv-btn-sm" @click="applyApiUrl">
              Set API
            </button>
          </div>

          <button
            class="cv-icon-btn"
            :aria-label="theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'"
            :title="theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'"
            @click="toggleTheme"
          >
            <Sun v-if="theme === 'dark'" :size="16" />
            <Moon v-else :size="16" />
          </button>
        </div>
      </header>

      <div class="cv-nav-bar">
        <nav class="cv-nav-inner" aria-label="Primary navigation">
          <button
            class="cv-nav-tab"
            :class="{ active: activeTab === 'wallet' }"
            @click="activeTab = 'wallet'"
          >
            <Wallet :size="15" />
            <span>Encrypted Wallet</span>
          </button>
          <button
            class="cv-nav-tab"
            :class="{ active: activeTab === 'store' }"
            @click="activeTab = 'store'"
          >
            <ShoppingBag :size="15" />
            <span>Storefront & Checkout</span>
          </button>
          <button
            class="cv-nav-tab"
            :class="{ active: activeTab === 'history' }"
            @click="activeTab = 'history'"
          >
            <History :size="15" />
            <span>Transaction Ledger</span>
            <span v-if="store.state.transactions.length > 0" class="cv-nav-count">
              {{ store.state.transactions.length }}
            </span>
          </button>

          <span class="cv-nav-divider" aria-hidden="true" />

          <button
            class="cv-nav-tab"
            :class="{ active: activeTab === 'vault' }"
            @click="activeTab = 'vault'"
          >
            <KeyRound :size="15" />
            <span>Key Vault & Sessions</span>
          </button>
          <button
            class="cv-nav-tab"
            :class="{ active: activeTab === 'simd' }"
            @click="activeTab = 'simd'"
          >
            <Layers :size="15" />
            <span>SIMD Batch Lab</span>
            <span class="cv-nav-badge">Bonus</span>
          </button>
          <button
            class="cv-nav-tab"
            :class="{ active: activeTab === 'metrics' }"
            @click="activeTab = 'metrics'"
          >
            <Activity :size="15" />
            <span>Metrics & Inspector</span>
            <span v-if="store.state.apiLogs.length > 0" class="cv-nav-count">
              {{ store.state.apiLogs.length }}
            </span>
          </button>
        </nav>
      </div>

      <div class="cv-pulse-track" :class="{ active: store.state.busy }" aria-hidden="true" />
    </div>

    <main class="cv-main">
      <div
        v-if="store.state.statusBanner"
        class="cv-banner"
        :class="store.state.statusBanner.type"
        role="status"
      >
        <span>{{ store.state.statusBanner.message }}</span>
        <button
          class="cv-banner-close"
          aria-label="Dismiss status message"
          @click="store.state.statusBanner = null"
        >
          <X :size="15" />
        </button>
      </div>

      <WalletTab v-if="activeTab === 'wallet'" />
      <StorefrontTab v-else-if="activeTab === 'store'" />
      <HistoryTab v-else-if="activeTab === 'history'" />
      <KeyVaultTab v-else-if="activeTab === 'vault'" />
      <SimdBatchTab v-else-if="activeTab === 'simd'" />
      <MetricsApiTab v-else-if="activeTab === 'metrics'" />
    </main>

    <footer class="cv-telemetry-footer">
      <div class="cv-telemetry-inner">
        <div class="row-gap">
          <span class="cv-overline">Crypto Telemetry</span>
          <span v-if="latestMetric" class="cv-pill cloud cv-num">
            {{ latestMetric.operation }}
          </span>
          <span v-else class="subtle">Idle — waiting for CKKS operation</span>
        </div>

        <div v-if="latestMetric" class="cv-telemetry-metrics cv-num">
          <span class="cv-telemetry-item">
            Client: <strong>{{ latestMetric.clientCryptoMs.toFixed(1) }} ms</strong>
          </span>
          <span v-if="latestMetric.serverEvalMs !== undefined" class="cv-telemetry-item">
            Server Eval: <strong>{{ latestMetric.serverEvalMs.toFixed(1) }} ms</strong>
          </span>
          <span class="cv-telemetry-item">
            End-to-End: <strong>{{ latestMetric.endToEndMs.toFixed(1) }} ms</strong>
          </span>
          <span v-if="latestMetric.ciphertextBase64Bytes" class="cv-telemetry-item">
            Payload:
            <strong>{{ (latestMetric.ciphertextBase64Bytes / 1024).toFixed(1) }} KiB</strong>
          </span>
        </div>
        <div v-else class="cv-num subtle">
          Security: {{ store.activeProfile.value.securityLevel }} · Slots:
          {{ store.activeProfile.value.slotCount }}
        </div>
      </div>
    </footer>
  </div>
</template>
