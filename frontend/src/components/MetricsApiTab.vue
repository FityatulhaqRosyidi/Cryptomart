<script setup lang="ts">
import { ref } from 'vue'
import { Activity, Download, Terminal, Cloud } from 'lucide-vue-next'
import { useCryptomartStore } from '../composables/useCryptomartStore'

const store = useCryptomartStore()
const selectedLogId = ref<string | null>(null)

function sanitizeForPreview(obj: unknown): unknown {
  if (typeof obj === 'string' && obj.length > 96) {
    return `${obj.slice(0, 40)}...(${obj.length} chars)...${obj.slice(-16)}`
  }
  if (Array.isArray(obj)) {
    return obj.map(sanitizeForPreview)
  }
  if (obj && typeof obj === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(obj)) {
      out[k] = sanitizeForPreview(v)
    }
    return out
  }
  return obj
}

function exportMetricsJson() {
  const blob = new Blob([JSON.stringify(store.state.metrics, null, 2)], {
    type: 'application/json',
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `cryptomart_metrics_${Date.now()}.json`
  a.click()
  URL.revokeObjectURL(url)
}
</script>

<template>
  <div style="display: grid; gap: 20px;">
    <section class="cv-panel">
      <div class="cv-panel-head" style="margin-bottom: 14px;">
        <div>
          <div class="cv-overline">Telemetry & CKKS Accuracy</div>
          <h2>
            <Activity :size="17" style="color: var(--cv-brand-primary);" />
            Performance & Numerical Error Log
          </h2>
          <p class="cv-subtitle" style="margin: 4px 0 0;">
            Tracks monotonic client crypto timing, server evaluation timing, end-to-end latency,
            and unrounded CKKS approximation error.
          </p>
        </div>
        <button
          class="cv-btn cv-btn-secondary cv-btn-sm"
          :disabled="store.state.metrics.length === 0"
          @click="exportMetricsJson"
        >
          <Download :size="13" /> Export Metrics JSON
        </button>
      </div>

      <div v-if="store.state.metrics.length === 0" class="cv-empty">
        <Activity :size="28" style="color: var(--cv-cloud-solid); opacity: 0.7;" />
        <div>No operations measured yet.</div>
      </div>
      <div v-else class="cv-table-wrap">
        <table>
          <thead>
            <tr>
              <th>Op</th>
              <th>Profile</th>
              <th>Client Crypto</th>
              <th>Server Eval</th>
              <th>End-to-End</th>
              <th>Ciphertext Size</th>
              <th>Ref vs Decrypted (e_abs / e_rel)</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="m in store.state.metrics" :key="m.id">
              <td><span class="cv-pill cloud cv-num">{{ m.operation }}</span></td>
              <td class="cv-num small muted">{{ m.profileId }}</td>
              <td class="cv-num">{{ m.clientCryptoMs.toFixed(2) }} ms</td>
              <td class="cv-num">
                {{ m.serverEvalMs !== undefined ? m.serverEvalMs.toFixed(2) + ' ms' : '—' }}
              </td>
              <td class="cv-num" style="font-weight: 600; color: var(--cv-text-primary);">
                {{ m.endToEndMs.toFixed(2) }} ms
              </td>
              <td class="cv-num small muted">
                <template v-if="m.ciphertextBinaryBytes">
                  {{ m.ciphertextBinaryBytes }} B / {{ m.ciphertextBase64Bytes }} B b64
                </template>
                <template v-else>—</template>
              </td>
              <td class="cv-num small">
                <template v-if="m.referenceValue !== undefined && m.decryptedRawValue !== undefined">
                  y={{ m.referenceValue }}, ŷ={{ m.decryptedRawValue.toFixed(6) }}
                  <div class="subtle">
                    e_abs={{ m.absError?.toExponential(3) }} · e_rel={{
                      m.relError !== null && m.relError !== undefined
                        ? m.relError.toExponential(3)
                        : 'undef (y=0)'
                    }}
                  </div>
                </template>
                <template v-else>—</template>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="cv-panel">
      <div class="cv-panel-head">
        <div>
          <div class="cv-overline">Wire Protocol Audit</div>
          <h2>
            <Terminal :size="17" style="color: var(--cv-cloud-solid);" />
            REST API Call Inspector
          </h2>
        </div>
        <span class="cv-badge cloud">
          <Cloud :size="10" />
          ZERO SK LEAKAGE AUDIT
        </span>
      </div>
      <p class="cv-subtitle">
        Inspect exact HTTP requests and JSON payloads sent by the Vue frontend (large Base64
        fields truncated in preview).
      </p>

      <div v-if="store.state.apiLogs.length === 0" class="cv-empty">
        <Terminal :size="28" style="color: var(--cv-cloud-solid); opacity: 0.7;" />
        <div>No API calls recorded yet.</div>
      </div>

      <div v-else style="display: grid; gap: 10px;">
        <div
          v-for="log in store.state.apiLogs"
          :key="log.id"
          class="cv-api-item"
          :class="{ open: selectedLogId === log.id }"
        >
          <div
            class="row-between"
            style="cursor: pointer;"
            @click="selectedLogId = selectedLogId === log.id ? null : log.id"
          >
            <div class="row-gap">
              <span class="cv-pill cloud cv-num">{{ log.method }}</span>
              <strong style="color: var(--cv-text-primary);">{{ log.serviceName }}</strong>
              <span class="cv-num small subtle">{{ log.url }}</span>
            </div>
            <div class="row-gap">
              <span
                class="cv-pill cv-num"
                :class="log.status >= 200 && log.status < 300 ? 'client' : 'danger'"
              >
                HTTP {{ log.status }}
              </span>
              <span class="cv-num small subtle">{{ log.durationMs.toFixed(1) }} ms</span>
            </div>
          </div>

          <div v-if="selectedLogId === log.id" style="margin-top: 12px;" class="cv-grid-2">
            <div>
              <div class="cv-overline" style="margin-bottom: 6px;">Request JSON</div>
              <pre class="cv-json">{{
                log.requestBody ? JSON.stringify(sanitizeForPreview(log.requestBody), null, 2) : '(no body)'
              }}</pre>
            </div>
            <div>
              <div class="cv-overline" style="margin-bottom: 6px;">Response JSON</div>
              <pre class="cv-json">{{
                log.error
                  ? log.error
                  : JSON.stringify(sanitizeForPreview(log.responseBody), null, 2)
              }}</pre>
            </div>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
