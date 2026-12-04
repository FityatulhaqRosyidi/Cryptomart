<script setup lang="ts">
import { onMounted, ref } from 'vue'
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

onMounted(() => {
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
  <div class="app-shell">
    <div class="site-header">
      <header class="topbar">
        <div class="brand">
          <div class="brand-icon" aria-hidden="true">
            <Shield :size="20" />
          </div>
          <div>
            <div class="brand-title-row">
              <h1>Cryptomart</h1>
              <span class="brand-tag">CKKS FHE</span>
            </div>
            <p>Client-side SEAL WASM Encryption • Secret Key Never Leaves Browser</p>
          </div>
        </div>

        <div class="topbar-controls">
          <div class="topbar-control-group">
            <label class="topbar-control-label" for="active-account-select">Account</label>
            <select
              id="active-account-select"
              class="topbar-select"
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

          <div class="topbar-control-group">
            <Server :size="14" class="muted" style="margin-left: 4px;" />
            <input
              v-model="apiBaseInput"
              type="text"
              class="topbar-api-input mono"
              aria-label="Backend API URL"
              @keyup.enter="applyApiUrl"
            />
            <button class="btn btn-secondary btn-sm" @click="applyApiUrl">
              Set Backend API
            </button>
          </div>

          <div class="topbar-badges">
            <span class="pill accent">Eval: Backend REST API</span>
            <span class="pill success">sk: Local Only</span>
          </div>
        </div>
      </header>

      <div class="nav-wrap">
        <nav class="nav-tabs" aria-label="Primary navigation">
          <button
            class="nav-tab"
            :class="{ active: activeTab === 'wallet' }"
            @click="activeTab = 'wallet'"
          >
            <Wallet :size="15" />
            <span>Wallet & Activate</span>
          </button>
          <button
            class="nav-tab"
            :class="{ active: activeTab === 'store' }"
            @click="activeTab = 'store'"
          >
            <ShoppingBag :size="15" />
            <span>Storefront (Transact)</span>
          </button>
          <button
            class="nav-tab"
            :class="{ active: activeTab === 'history' }"
            @click="activeTab = 'history'"
          >
            <History :size="15" />
            <span>History (GetTransact)</span>
            <span v-if="store.state.transactions.length > 0" class="nav-tab-badge">
              {{ store.state.transactions.length }}
            </span>
          </button>

          <span class="nav-divider" aria-hidden="true" />

          <button
            class="nav-tab"
            :class="{ active: activeTab === 'vault' }"
            @click="activeTab = 'vault'"
          >
            <KeyRound :size="15" />
            <span>Key Vault (Export/Import)</span>
          </button>
          <button
            class="nav-tab"
            :class="{ active: activeTab === 'simd' }"
            @click="activeTab = 'simd'"
          >
            <Layers :size="15" />
            <span>SIMD Batch (Bonus)</span>
          </button>
          <button
            class="nav-tab"
            :class="{ active: activeTab === 'metrics' }"
            @click="activeTab = 'metrics'"
          >
            <Activity :size="15" />
            <span>Metrics & API Inspector</span>
            <span v-if="store.state.apiLogs.length > 0" class="nav-tab-badge">
              {{ store.state.apiLogs.length }}
            </span>
          </button>
        </nav>
      </div>
    </div>

    <main class="main-container">
      <div
        v-if="store.state.statusBanner"
        class="banner"
        :class="store.state.statusBanner.type"
        role="status"
      >
        <span>{{ store.state.statusBanner.message }}</span>
        <button
          class="banner-dismiss"
          aria-label="Dismiss notification"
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
  </div>
</template>
