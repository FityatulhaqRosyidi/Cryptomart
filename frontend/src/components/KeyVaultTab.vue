<script setup lang="ts">
import { ref } from 'vue'
import { Download, Upload, ShieldAlert, Trash2, Key } from 'lucide-vue-next'
import type { CkksProfileId } from '../types/cryptomart'
import { CKKS_PROFILES, DEFAULT_CKKS_PROFILE_ID } from '../config/ckksProfiles'
import { useCryptomartStore } from '../composables/useCryptomartStore'
import { formatBase64Preview } from '../services/ckksService'

const store = useCryptomartStore()

const importUserId = ref('')
const importProfileId = ref<CkksProfileId>(DEFAULT_CKKS_PROFILE_ID)
const importParamsB64 = ref('')
const importSecretKeyB64 = ref('')
const importPublicKeyB64 = ref('')
const importRelinKeyB64 = ref('')

const arbitraryCiphertext = ref('')
const crossDecryptResult = ref<{ rawValue: number; roundedDisplay: string } | null>(null)
const crossDecryptError = ref('')

function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

function exportArtifact(kind: 'params' | 'sk' | 'pk' | 'rk' | 'bundle') {
  const acct = store.activeAccount.value
  if (!acct) return
  if (kind === 'params') {
    downloadTextFile(
      `${acct.user_id}_params.json`,
      JSON.stringify(
        {
          user_id: acct.user_id,
          profile_id: acct.profile_id,
          params_b64: acct.params_b64,
        },
        null,
        2
      )
    )
  } else if (kind === 'sk') {
    downloadTextFile(`${acct.user_id}_secret.key`, acct.secret_key_b64)
  } else if (kind === 'pk') {
    downloadTextFile(`${acct.user_id}_public.key`, acct.public_key_b64)
  } else if (kind === 'rk') {
    downloadTextFile(`${acct.user_id}_relin.key`, acct.relin_key_b64)
  } else {
    downloadTextFile(
      `${acct.user_id}_local_vault_bundle.json`,
      JSON.stringify(
        {
          user_id: acct.user_id,
          profile_id: acct.profile_id,
          params_b64: acct.params_b64,
          secret_key_b64: acct.secret_key_b64,
          public_key_b64: acct.public_key_b64,
          relin_key_b64: acct.relin_key_b64,
        },
        null,
        2
      )
    )
  }
}

async function handleFileRead(
  event: Event,
  target: 'params' | 'sk' | 'pk' | 'rk' | 'bundle'
) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  const text = (await file.text()).trim()

  if (target === 'bundle') {
    try {
      const parsed = JSON.parse(text)
      importUserId.value = parsed.user_id || ''
      importProfileId.value = parsed.profile_id || DEFAULT_CKKS_PROFILE_ID
      importParamsB64.value = parsed.params_b64 || ''
      importSecretKeyB64.value = parsed.secret_key_b64 || ''
      importPublicKeyB64.value = parsed.public_key_b64 || ''
      importRelinKeyB64.value = parsed.relin_key_b64 || ''
    } catch {
      store.setStatus('error', 'Invalid backup bundle file.')
    }
  } else if (target === 'params') {
    try {
      const parsed = JSON.parse(text)
      importParamsB64.value = parsed.params_b64 || text
      if (parsed.user_id && !importUserId.value) importUserId.value = parsed.user_id
      if (parsed.profile_id) importProfileId.value = parsed.profile_id
    } catch {
      importParamsB64.value = text
    }
  } else if (target === 'sk') {
    importSecretKeyB64.value = text
  } else if (target === 'pk') {
    importPublicKeyB64.value = text
  } else if (target === 'rk') {
    importRelinKeyB64.value = text
  }
}

async function handleImportSubmit() {
  await store.importExistingAccount({
    userId: importUserId.value,
    profileId: importProfileId.value,
    paramsB64: importParamsB64.value,
    secretKeyB64: importSecretKeyB64.value,
    publicKeyB64: importPublicKeyB64.value,
    relinKeyB64: importRelinKeyB64.value,
  })
}

async function handleCrossDecryptTest() {
  crossDecryptError.value = ''
  crossDecryptResult.value = null
  try {
    const res = await store.testDecryptArbitraryCiphertext(arbitraryCiphertext.value)
    crossDecryptResult.value = { rawValue: res.rawValue, roundedDisplay: res.roundedDisplay }
  } catch (err) {
    crossDecryptError.value = (err as Error).message
  }
}
</script>

<template>
  <div class="cv-grid-2">
    <!-- Backup & Export -->
    <section class="cv-section">
      <div class="row-between" style="margin-bottom: 4px;">
        <h2>Account Backup</h2>
        <span v-if="store.activeAccount.value" class="cv-pill primary">
          {{ store.activeAccount.value.user_id }}
        </span>
      </div>
      <p class="cv-lead">
        Save your account backup file so you can sign back in on any device without losing access.
      </p>

      <div v-if="store.activeAccount.value" class="cv-stack" style="gap: 12px;">
        <div class="row-gap">
          <button class="cv-btn cv-btn-primary" @click="exportArtifact('bundle')">
            <Download :size="14" /> Download Full Backup
          </button>
          <button
            class="cv-btn cv-btn-danger cv-btn-sm"
            @click="store.removeLocalAccount(store.activeAccount.value!.user_id)"
          >
            <Trash2 :size="13" /> Sign Out &amp; Remove
          </button>
        </div>

        <div class="cv-table-wrap">
          <table>
            <thead>
              <tr>
                <th>File</th>
                <th>Size</th>
                <th>Save</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  <div style="font-weight: 600;">Account Profile</div>
                  <div class="small subtle">Configuration file</div>
                </td>
                <td class="cv-num small muted">
                  {{ store.activeAccount.value.artifact_sizes.paramsBinaryBytes }} B
                </td>
                <td>
                  <button class="cv-btn cv-btn-secondary cv-btn-sm" @click="exportArtifact('params')">
                    <Download :size="12" /> params.json
                  </button>
                </td>
              </tr>
              <tr>
                <td>
                  <div style="font-weight: 600; color: var(--cv-primary-text);">Private Access Key</div>
                  <div class="small subtle">Keep private on this device</div>
                </td>
                <td class="cv-num small muted">
                  {{ store.activeAccount.value.artifact_sizes.secretKeyBinaryBytes }} B
                </td>
                <td>
                  <button class="cv-btn cv-btn-secondary cv-btn-sm" @click="exportArtifact('sk')">
                    <Download :size="12" /> secret.key
                  </button>
                </td>
              </tr>
              <tr>
                <td>
                  <div style="font-weight: 600;">Public Key</div>
                </td>
                <td class="cv-num small muted">
                  {{ store.activeAccount.value.artifact_sizes.publicKeyBinaryBytes }} B
                </td>
                <td>
                  <button class="cv-btn cv-btn-secondary cv-btn-sm" @click="exportArtifact('pk')">
                    <Download :size="12" /> public.key
                  </button>
                </td>
              </tr>
              <tr>
                <td>
                  <div style="font-weight: 600;">Verification Key</div>
                </td>
                <td class="cv-num small muted">
                  {{ store.activeAccount.value.artifact_sizes.relinKeyBinaryBytes }} B
                </td>
                <td>
                  <button class="cv-btn cv-btn-secondary cv-btn-sm" @click="exportArtifact('rk')">
                    <Download :size="12" /> relin.key
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-if="store.activeAccount.value.last_balance_ct_b64" class="cv-inset">
          <div class="row-between" style="margin-bottom: 6px;">
            <span class="cv-overline">Latest Balance Record</span>
            <button
              class="cv-btn cv-btn-secondary cv-btn-sm"
              @click="arbitraryCiphertext = store.activeAccount.value!.last_balance_ct_b64!"
            >
              Send to Access Check
            </button>
          </div>
          <div class="cv-ct-pill" style="background: var(--cv-panel);">
            <span class="cv-ct-pill-text">
              {{ formatBase64Preview(store.activeAccount.value.last_balance_ct_b64, 40, 20) }}
            </span>
          </div>
        </div>
      </div>

      <div v-else class="cv-empty">
        <Key :size="26" class="subtle" />
        <div>No active account yet. Create one in Store &amp; Wallet or restore a backup on the right.</div>
      </div>
    </section>

    <!-- Restore & Isolation Check -->
    <section class="cv-section">
      <h2>Restore Existing Account</h2>
      <p class="cv-lead">
        Already have a backup file? Upload it below to pick up right where you left off.
      </p>

      <div class="cv-form-group">
        <label>Upload Full Backup (.json)</label>
        <input type="file" accept=".json" class="cv-input" @change="(e) => handleFileRead(e, 'bundle')" />
      </div>

      <div class="cv-grid-2" style="gap: 10px;">
        <div class="cv-form-group">
          <label>Username</label>
          <input v-model="importUserId" type="text" class="cv-input" placeholder="alice" />
        </div>
        <div class="cv-form-group">
          <label>Protection Tier</label>
          <select v-model="importProfileId" class="cv-select">
            <option v-for="prof in Object.values(CKKS_PROFILES)" :key="prof.id" :value="prof.id">
              {{ prof.name }}
            </option>
          </select>
        </div>
      </div>

      <div class="cv-grid-2" style="gap: 10px;">
        <div class="cv-form-group">
          <label>params.json</label>
          <input type="file" class="cv-input" @change="(e) => handleFileRead(e, 'params')" />
        </div>
        <div class="cv-form-group">
          <label>secret.key</label>
          <input type="file" class="cv-input" @change="(e) => handleFileRead(e, 'sk')" />
        </div>
        <div class="cv-form-group">
          <label>public.key</label>
          <input type="file" class="cv-input" @change="(e) => handleFileRead(e, 'pk')" />
        </div>
        <div class="cv-form-group">
          <label>relin.key</label>
          <input type="file" class="cv-input" @change="(e) => handleFileRead(e, 'rk')" />
        </div>
      </div>

      <button
        class="cv-btn cv-btn-primary"
        style="width: 100%;"
        :disabled="store.state.busy || !importParamsB64 || !importSecretKeyB64"
        @click="handleImportSubmit"
      >
        <Upload :size="15" /> Restore Account
      </button>

      <div class="cv-inset" style="margin-top: 16px;">
        <h3 style="margin-bottom: 4px;">
          <ShieldAlert :size="15" style="color: var(--cv-warning-text);" />
          Account Isolation Check
        </h3>
        <p class="small muted" style="margin: 0 0 10px;">
          Verify that another account cannot read your records — paste a record below and test with a different user.
        </p>
        <div class="cv-form-group" style="margin-bottom: 8px;">
          <textarea
            v-model="arbitraryCiphertext"
            rows="2"
            class="cv-textarea cv-num small"
            style="background: var(--cv-panel);"
            placeholder="Paste record text here…"
          />
        </div>
        <button
          class="cv-btn cv-btn-secondary cv-btn-sm"
          :disabled="!store.activeAccount.value || !arbitraryCiphertext"
          @click="handleCrossDecryptTest"
        >
          <Key :size="13" /> Test Access with Active Account
        </button>

        <div v-if="crossDecryptResult" class="cv-banner warning" style="margin: 10px 0 0;">
          <div>
            <strong>Unreadable by this account:</strong> {{ crossDecryptResult.roundedDisplay }}
            (<span class="cv-num">{{ crossDecryptResult.rawValue }}</span>) — confirms account isolation.
          </div>
        </div>
        <div v-if="crossDecryptError" class="cv-banner error" style="margin: 10px 0 0;">
          <div>{{ crossDecryptError }}</div>
        </div>
      </div>
    </section>
  </div>
</template>
