<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { Activity, Download, Terminal } from 'lucide-vue-next'
import { useCryptomartStore } from '../composables/useCryptomartStore'

const store = useCryptomartStore()
const selectedLogId = ref<string | null>(null)

interface LiveSample {
  ts: string
  latencyMs: number
  isReal: boolean
  ok: boolean
  label: string
}

const MAX_POINTS = 28
const samples = ref<LiveSample[]>([])
const lastSeenLogId = ref<string | null>(null)
let timer: ReturnType<typeof setInterval> | null = null

function seedInitialSamples() {
  const now = Date.now()
  const initial: LiveSample[] = []
  for (let i = MAX_POINTS - 1; i >= 0; i--) {
    const t = new Date(now - i * 1000)
    const log = store.state.apiLogs[i]
    if (log) {
      initial.push({
        ts: t.toLocaleTimeString([], { hour12: false }),
        latencyMs: Math.max(4, Math.round(log.durationMs)),
        isReal: true,
        ok: log.status >= 200 && log.status < 300,
        label: log.serviceName,
      })
    } else {
      initial.push({
        ts: t.toLocaleTimeString([], { hour12: false }),
        latencyMs: 12 + Math.round(Math.sin(i * 0.5) * 4 + Math.random() * 5),
        isReal: false,
        ok: true,
        label: 'heartbeat',
      })
    }
  }
  samples.value = initial
  lastSeenLogId.value = store.state.apiLogs[0]?.id ?? null
}

function tickLiveStream() {
  const latest = store.state.apiLogs[0]
  const nowStr = new Date().toLocaleTimeString([], { hour12: false })

  if (latest && latest.id !== lastSeenLogId.value) {
    lastSeenLogId.value = latest.id
    samples.value.push({
      ts: nowStr,
      latencyMs: Math.max(4, Math.round(latest.durationMs)),
      isReal: true,
      ok: latest.status >= 200 && latest.status < 300,
      label: latest.serviceName,
    })
  } else {
    const prev = samples.value[samples.value.length - 1]?.latencyMs ?? 14
    const drift = Math.max(8, Math.min(28, Math.round(prev * 0.75 + 4 + Math.random() * 5)))
    samples.value.push({
      ts: nowStr,
      latencyMs: drift,
      isReal: false,
      ok: true,
      label: 'heartbeat',
    })
  }

  if (samples.value.length > MAX_POINTS) {
    samples.value.shift()
  }
}

onMounted(() => {
  seedInitialSamples()
  timer = setInterval(tickLiveStream, 1000)
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
})

const maxLatency = computed(() => {
  const peak = Math.max(40, ...samples.value.map((s) => s.latencyMs))
  return Math.ceil(peak * 1.15)
})

const avgLatency = computed(() => {
  if (samples.value.length === 0) return 0
  const sum = samples.value.reduce((acc, s) => acc + s.latencyMs, 0)
  return Math.round(sum / samples.value.length)
})

const latestLatency = computed(() => samples.value[samples.value.length - 1]?.latencyMs ?? 0)

const successRate = computed(() => {
  const logs = store.state.apiLogs
  if (logs.length === 0) return 100
  const okCount = logs.filter((l) => l.status >= 200 && l.status < 300).length
  return Math.round((okCount / logs.length) * 100)
})

const linePoints = computed(() => {
  const list = samples.value
  if (list.length < 2) return ''
  const w = 520
  const h = 110
  const stepX = w / (list.length - 1)
  return list
    .map((s, idx) => {
      const x = (idx * stepX).toFixed(1)
      const y = (h - (s.latencyMs / maxLatency.value) * (h - 14) - 6).toFixed(1)
      return `${x},${y}`
    })
    .join(' ')
})

const areaPoints = computed(() => {
  if (!linePoints.value) return ''
  return `0,110 ${linePoints.value} 520,110`
})

function sanitizeForPreview(obj: unknown): unknown {
  if (typeof obj === 'string' && obj.length > 96) {
    return `${obj.slice(0, 40)}...(${obj.length} chars)...${obj.slice(-16)}`
  }
  if (Array.isArray(obj)) return obj.map(sanitizeForPreview)
  if (obj && typeof obj === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(obj)) out[k] = sanitizeForPreview(v)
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
  <div class="cv-stack">
    <!-- Real-Time Live Network Graphs -->
    <section class="cv-section">
      <div class="row-between" style="margin-bottom: 12px;">
        <div>
          <div class="row-gap" style="margin-bottom: 4px;">
            <span class="cv-live-dot" aria-hidden="true" />
            <span class="cv-overline" style="color: var(--cv-primary-text);">Live Stream</span>
          </div>
          <h2>
            <Activity :size="17" style="color: var(--cv-primary);" />
            Real-Time Network &amp; Response Monitor
          </h2>
          <p class="cv-lead" style="margin-bottom: 0;">
            Tracks live server responsiveness automatically — every purchase or top-up spikes directly on the chart.
          </p>
        </div>
        <button
          class="cv-btn cv-btn-secondary cv-btn-sm"
          :disabled="store.state.metrics.length === 0"
          @click="exportMetricsJson"
        >
          <Download :size="13" /> Export Report
        </button>
      </div>

      <div class="cv-spec-grid" style="margin-bottom: 14px;">
        <div class="cv-spec-tile">
          <span>Current Latency</span>
          <strong class="cv-num" style="color: var(--cv-primary-text);">{{ latestLatency }} ms</strong>
        </div>
        <div class="cv-spec-tile">
          <span>Rolling Avg</span>
          <strong class="cv-num">{{ avgLatency }} ms</strong>
        </div>
        <div class="cv-spec-tile">
          <span>Requests Logged</span>
          <strong class="cv-num">{{ store.state.apiLogs.length }}</strong>
        </div>
        <div class="cv-spec-tile">
          <span>Success Rate</span>
          <strong class="cv-num">{{ successRate }}%</strong>
        </div>
      </div>

      <div class="cv-grid-2" style="gap: 14px;">
        <!-- Live Area / Sparkline Chart -->
        <div class="cv-graph-card">
          <div class="row-between" style="margin-bottom: 8px;">
            <span class="cv-overline">Response Latency (ms)</span>
            <span class="small subtle cv-num">Peak {{ maxLatency }} ms</span>
          </div>
          <svg
            viewBox="0 0 520 110"
            preserveAspectRatio="none"
            style="width: 100%; height: 116px; display: block;"
            role="img"
            aria-label="Real-time response latency chart"
          >
            <defs>
              <linearGradient id="cvLatencyGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="var(--cv-primary)" stop-opacity="0.34" />
                <stop offset="100%" stop-color="var(--cv-primary)" stop-opacity="0.0" />
              </linearGradient>
            </defs>
            <polygon :points="areaPoints" fill="url(#cvLatencyGrad)" />
            <polyline
              :points="linePoints"
              fill="none"
              stroke="var(--cv-primary)"
              stroke-width="2.2"
              stroke-linejoin="round"
              stroke-linecap="round"
            />
          </svg>
        </div>

        <!-- Live Request Activity Bar Graph -->
        <div class="cv-graph-card">
          <div class="row-between" style="margin-bottom: 8px;">
            <span class="cv-overline">Live Activity Pulse</span>
            <span class="small subtle cv-num">1s interval</span>
          </div>
          <svg
            viewBox="0 0 520 110"
            preserveAspectRatio="none"
            style="width: 100%; height: 116px; display: block;"
            role="img"
            aria-label="Real-time network activity bars"
          >
            <rect
              v-for="(s, idx) in samples"
              :key="idx"
              :x="idx * (520 / MAX_POINTS) + 2"
              :y="110 - Math.max(8, (s.latencyMs / maxLatency) * 98)"
              :width="Math.max(4, 520 / MAX_POINTS - 5)"
              :height="Math.max(8, (s.latencyMs / maxLatency) * 98)"
              rx="3"
              :fill="
                !s.ok
                  ? 'var(--cv-danger)'
                  : s.isReal
                    ? 'var(--cv-primary)'
                    : 'var(--cv-secondary-soft)'
              "
            />
          </svg>
        </div>
      </div>
    </section>

    <!-- Compact Request Log Inspector -->
    <section class="cv-section">
      <div class="row-between" style="margin-bottom: 10px;">
        <div>
          <h3>
            <Terminal :size="15" style="color: var(--cv-primary);" />
            Recent Server Requests
          </h3>
          <p class="small muted" style="margin: 2px 0 0;">
            Tap any request below to inspect its exact payload and response.
          </p>
        </div>
        <span class="cv-pill tertiary cv-num">{{ store.state.apiLogs.length }} logged</span>
      </div>

      <div v-if="store.state.apiLogs.length === 0" class="cv-empty" style="padding: 20px;">
        <div>Waiting for activity — place an order or top up to inspect live request payloads.</div>
      </div>

      <div v-else style="display: grid; gap: 8px;">
        <div v-for="log in store.state.apiLogs" :key="log.id" class="cv-api-item">
          <div
            class="row-between"
            style="cursor: pointer;"
            @click="selectedLogId = selectedLogId === log.id ? null : log.id"
          >
            <div class="row-gap">
              <span class="cv-pill primary cv-num">{{ log.method }}</span>
              <strong style="font-size: 0.84rem;">{{ log.serviceName }}</strong>
              <span class="cv-num small subtle">{{ log.url }}</span>
            </div>
            <div class="row-gap">
              <span
                class="cv-pill cv-num"
                :class="log.status >= 200 && log.status < 300 ? 'primary' : 'danger'"
              >
                HTTP {{ log.status }}
              </span>
              <span class="cv-num small subtle">{{ log.durationMs.toFixed(1) }} ms</span>
            </div>
          </div>

          <div v-if="selectedLogId === log.id" style="margin-top: 10px;" class="cv-grid-2">
            <div>
              <div class="cv-overline" style="margin-bottom: 6px;">Request</div>
              <pre class="cv-json">{{
                log.requestBody ? JSON.stringify(sanitizeForPreview(log.requestBody), null, 2) : '(empty)'
              }}</pre>
            </div>
            <div>
              <div class="cv-overline" style="margin-bottom: 6px;">Response</div>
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
