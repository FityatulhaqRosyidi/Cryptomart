<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import {
  Shield,
  ShoppingBag,
  History,
  Activity,
  User,
  Server,
  X,
  Sun,
  Moon,
  Menu,
} from 'lucide-vue-next'
import { useCryptomartStore } from './composables/useCryptomartStore'
import StorefrontTab from './components/StorefrontTab.vue'
import WalletTab from './components/WalletTab.vue'
import HistoryTab from './components/HistoryTab.vue'
import KeyVaultTab from './components/KeyVaultTab.vue'
import SimdBatchTab from './components/SimdBatchTab.vue'
import MetricsApiTab from './components/MetricsApiTab.vue'

type PageId = 'account' | 'store' | 'orders' | 'lab'

const store = useCryptomartStore()
const activePage = ref<PageId>('account')
const menuOpen = ref(false)
const menuRef = ref<HTMLElement | null>(null)
const apiBaseInput = ref(store.state.apiBaseUrl)
const theme = ref<'dark' | 'light'>('dark')

const pages: Array<{ id: PageId; label: string; desc: string }> = [
  {
    id: 'account',
    label: 'Account',
    desc: 'Wallet balance, top-up, and account backup vault',
  },
  {
    id: 'store',
    label: 'Store',
    desc: 'Browse featured items and place orders',
  },
  {
    id: 'orders',
    label: 'Orders',
    desc: 'View your past purchases and receipts',
  },
  {
    id: 'lab',
    label: 'Batch & Network',
    desc: 'Multi-item quotes and live network monitor',
  },
]

function selectPage(id: PageId) {
  activePage.value = id
  menuOpen.value = false
}

function handleOutsideClick(event: MouseEvent) {
  if (menuOpen.value && menuRef.value && !menuRef.value.contains(event.target as Node)) {
    menuOpen.value = false
  }
}

function applyTheme(next: 'dark' | 'light') {
  theme.value = next
  document.documentElement.setAttribute('data-theme', next)
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) {
    meta.setAttribute('content', next === 'dark' ? '#0B0C0E' : '#F4F5F7')
  }
  try {
    localStorage.setItem('cv_theme', next)
  } catch {
    // ignore
  }
}

function toggleTheme() {
  applyTheme(theme.value === 'dark' ? 'light' : 'dark')
}

onMounted(() => {
  try {
    const saved = localStorage.getItem('cv_theme')
    if (saved === 'light' || saved === 'dark') applyTheme(saved)
  } catch {
    // ignore
  }
  document.addEventListener('click', handleOutsideClick)
  store.loadStoredAccounts()
  store.refreshCatalog()
})

onUnmounted(() => {
  document.removeEventListener('click', handleOutsideClick)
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
        <div class="cv-brand-group">
          <!-- Icon-only 3-bar Menu Button at far top-left -->
          <div ref="menuRef" class="cv-menu-anchor">
            <button
              class="cv-icon-btn"
              aria-label="Open navigation menu"
              aria-haspopup="menu"
              :aria-expanded="menuOpen"
              @click="menuOpen = !menuOpen"
            >
              <Menu :size="18" />
            </button>

            <div v-if="menuOpen" class="cv-menu-popover" role="menu">
              <button
                v-for="p in pages"
                :key="p.id"
                class="cv-menu-item"
                :class="{ active: activePage === p.id }"
                role="menuitem"
                @click="selectPage(p.id)"
              >
                <User v-if="p.id === 'account'" :size="16" style="margin-top: 2px; flex-shrink: 0;" />
                <ShoppingBag v-else-if="p.id === 'store'" :size="16" style="margin-top: 2px; flex-shrink: 0;" />
                <History v-else-if="p.id === 'orders'" :size="16" style="margin-top: 2px; flex-shrink: 0;" />
                <Activity v-else :size="16" style="margin-top: 2px; flex-shrink: 0;" />
                <div>
                  <div class="cv-menu-item-title">{{ p.label }}</div>
                  <div class="cv-menu-item-desc">{{ p.desc }}</div>
                </div>
              </button>
            </div>
          </div>

          <div class="cv-brand-mark" aria-hidden="true">
            <Shield :size="18" />
          </div>
          <h1 class="cv-brand-name">Cryptomart</h1>
        </div>

        <div class="cv-topbar-controls">
          <div class="cv-control-pill">
            <select
              id="active-account-select"
              class="cv-control-select"
              aria-label="Active account"
              :value="store.state.activeUserId"
              @change="handleAccountChange"
            >
              <option value="" disabled>Select account…</option>
              <option
                v-for="acct in store.accountList.value"
                :key="acct.user_id"
                :value="acct.user_id"
              >
                {{ acct.user_id }} ({{ acct.profile_id === 'standard_8192' ? 'Standard' : 'High Precision' }})
              </option>
            </select>
          </div>

          <div class="cv-control-pill">
            <Server :size="13" class="subtle" style="margin-left: 6px;" />
            <input
              v-model="apiBaseInput"
              type="text"
              class="cv-control-input cv-num"
              aria-label="Server API URL"
              @keyup.enter="applyApiUrl"
            />
            <button class="cv-btn cv-btn-secondary cv-btn-sm" @click="applyApiUrl">
              Connect
            </button>
          </div>

          <button
            class="cv-icon-btn"
            :aria-label="theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'"
            @click="toggleTheme"
          >
            <Sun v-if="theme === 'dark'" :size="15" />
            <Moon v-else :size="15" />
          </button>
        </div>
      </header>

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
          aria-label="Dismiss notification"
          @click="store.state.statusBanner = null"
        >
          <X :size="15" />
        </button>
      </div>

      <!-- Section 1: Account (Wallet + Vault) -->
      <div v-if="activePage === 'account'" class="cv-stack">
        <WalletTab />
        <KeyVaultTab />
      </div>

      <!-- Section 2: Store -->
      <div v-else-if="activePage === 'store'" class="cv-stack">
        <StorefrontTab />
      </div>

      <!-- Section 3: Orders -->
      <div v-else-if="activePage === 'orders'" class="cv-stack">
        <HistoryTab />
      </div>

      <!-- Section 4: Batch & Network -->
      <div v-else class="cv-stack">
        <MetricsApiTab />
        <SimdBatchTab />
      </div>
    </main>
  </div>
</template>
