<template>
  <div class="sx-page admin">
    <div class="sx-head">
      <div>
        <h1>Admin dashboard</h1>
        <p v-if="data">Updated {{ ago(data.generated_at) }} · times are shown in your local time</p>
      </div>
      <div class="sx-row">
        <select v-model.number="days" class="sel" aria-label="Chart range" @change="load()">
          <option :value="7">Last 7 days</option>
          <option :value="30">Last 30 days</option>
          <option :value="90">Last 90 days</option>
        </select>
        <label class="auto"><input v-model="auto" type="checkbox" /> Auto-refresh</label>
        <button class="sx-btn primary" :disabled="loading" @click="load()">{{ loading ? 'Loading…' : 'Refresh' }}</button>
      </div>
    </div>

    <div v-if="error" class="sx-card err">{{ error }}</div>

    <template v-if="data">
      <h2 class="sec">Users</h2>
      <div class="kpis">
        <div class="kpi"><b>{{ n(data.users.total) }}</b><span>Total accounts</span></div>
        <div class="kpi"><b>{{ n(data.users.new_24h) }}</b><span>New in 24h</span></div>
        <div class="kpi"><b>{{ n(data.users.new_7d) }}</b><span>New in 7 days</span></div>
        <div class="kpi"><b>{{ n(data.users.new_30d) }}</b><span>New in 30 days</span></div>
        <div class="kpi"><b>{{ n(data.usage.active_24h) }}</b><span>Active in 24h<small>logged in or refreshed</small></span></div>
        <div class="kpi"><b>{{ n(data.usage.active_7d) }}</b><span>Active in 7 days</span></div>
        <div class="kpi"><b>{{ pct(data.users.verified, data.users.total) }}</b><span>Email verified</span></div>
        <div class="kpi"><b>{{ n(data.users.paying_now) }}</b><span>Paying now<small>{{ data.users.student_now }} student · {{ data.users.premium_now }} premium</small></span></div>
        <div class="kpi"><b>{{ n(data.users.with_credits) }}</b><span>Have unused deep-set credits</span></div>
        <div class="kpi"><b>{{ n(data.users.google_only) }}</b><span>Google-only sign-ins</span></div>
      </div>

      <h2 class="sec">Study sets</h2>
      <div class="kpis">
        <div class="kpi"><b>{{ n(data.documents.total) }}</b><span>Generated, all time</span></div>
        <div class="kpi"><b>{{ n(data.documents.new_24h) }}</b><span>In the last 24h</span></div>
        <div class="kpi"><b>{{ n(data.documents.new_7d) }}</b><span>In the last 7 days</span></div>
        <div class="kpi"><b>{{ pct(data.documents.completed, data.documents.completed + data.documents.failed) }}</b><span>Success rate<small>{{ data.documents.failed }} failed</small></span></div>
        <div class="kpi" :class="{ warn: data.documents.in_progress > 0 }"><b>{{ n(data.documents.in_progress) }}</b><span>In progress now</span></div>
        <div class="kpi"><b>{{ n(data.documents.cards) }}</b><span>Questions created</span></div>
        <div class="kpi"><b>{{ n(data.documents.deep) }}</b><span>Deep sets</span></div>
        <div class="kpi"><b>{{ n(data.documents.shared) }}</b><span>Shared to community</span></div>
        <div class="kpi"><b>{{ n(data.documents.creators) }}</b><span>People who created a set</span></div>
        <div class="kpi"><b>{{ secs(data.timing_30d.median_ms) }}</b><span>Typical generation time<small>95% under {{ secs(data.timing_30d.p95_ms) }} (30 days)</small></span></div>
      </div>

      <h2 class="sec">Learning activity and money</h2>
      <div class="kpis">
        <div class="kpi"><b>{{ n(data.usage.studiers_7d) }}</b><span>Studied in 7 days</span></div>
        <div class="kpi"><b>{{ n(data.usage.card_reviews) }}</b><span>Cards reviewed, all time</span></div>
        <div class="kpi"><b>{{ n(data.usage.tests_total) }}</b><span>Tests taken<small>{{ data.usage.tests_7d }} in 7 days</small></span></div>
        <div class="kpi"><b>{{ n(data.usage.ai_gradings_total) }}</b><span>AI gradings<small>{{ data.usage.ai_gradings_24h }} in 24h · {{ data.usage.ai_gradings_7d }} in 7 days</small></span></div>
        <div class="kpi"><b>{{ naira(data.payments.revenue_kobo) }}</b><span>Revenue, all time<small>{{ data.payments.succeeded }} payments</small></span></div>
        <div class="kpi"><b>{{ naira(data.payments.revenue_30d_kobo) }}</b><span>Revenue, 30 days</span></div>
        <div class="kpi" :class="{ warn: data.payments.pending > 0 }"><b>{{ n(data.payments.pending) }}</b><span>Payments pending</span></div>
        <div class="kpi"><b>{{ n(data.payments.failed) }}</b><span>Payments failed</span></div>
      </div>

      <h2 class="sec">Per day</h2>
      <div class="charts">
        <div class="sx-card"><h3>Sign-ups <small>{{ total('signups') }} in range</small></h3>
          <MiniBars :values="col('signups')" :labels="labels" label="Sign-ups per day" /></div>
        <div class="sx-card"><h3>Study sets <small>{{ total('documents') }} created, {{ total('failed') }} failed</small></h3>
          <MiniBars :values="col('documents')" :over="col('failed')" over-name="failed" :labels="labels" color="#2b6cb0" label="Study sets per day" /></div>
        <div class="sx-card"><h3>Active users <small>logged in or refreshed</small></h3>
          <MiniBars :values="col('active')" :labels="labels" color="#805ad5" label="Active users per day" /></div>
        <div class="sx-card"><h3>AI gradings <small>{{ total('gradings') }} in range</small></h3>
          <MiniBars :values="col('gradings')" :labels="labels" color="#dd6b20" label="AI gradings per day" /></div>
        <div class="sx-card wide"><h3>Revenue <small>{{ naira(totalRaw('revenue_kobo')) }} in range</small></h3>
          <MiniBars :values="col('revenue_kobo')" :labels="labels" :format="naira" color="#2f855a" label="Revenue per day" /></div>
      </div>

      <h2 class="sec">Why sets are failing <small>last 7 days</small></h2>
      <div class="sx-card">
        <p v-if="!data.failure_reasons_7d.length" class="sx-muted">No failures in the last 7 days.</p>
        <ul v-else class="reasons">
          <li v-for="r in data.failure_reasons_7d" :key="r.message"><b>{{ r.count }}×</b> {{ r.message }}</li>
        </ul>
      </div>

      <h2 class="sec">Recent sign-ups</h2>
      <div class="sx-card tbl">
        <table>
          <thead><tr><th>When</th><th>Email</th><th>Username</th><th>Plan</th><th>Verified</th><th>Via</th></tr></thead>
          <tbody>
            <tr v-for="u in data.recent_signups" :key="u.id">
              <td>{{ when(u.created_at) }}</td><td>{{ u.email }}</td><td>{{ u.username }}</td><td>{{ u.plan }}</td>
              <td>{{ u.email_verified ? 'Yes' : 'No' }}</td><td>{{ u.google_only ? 'Google' : 'Email' }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h2 class="sec">Recent study sets</h2>
      <div class="sx-card tbl"><DocTable :rows="data.recent_documents" /></div>

      <h2 class="sec">Recent failures</h2>
      <div class="sx-card tbl">
        <p v-if="!data.recent_failures.length" class="sx-muted">None. Nice.</p>
        <DocTable v-else :rows="data.recent_failures" show-error />
      </div>

      <h2 class="sec">Recent payments</h2>
      <div class="sx-card tbl">
        <p v-if="!data.recent_payments.length" class="sx-muted">No payments yet.</p>
        <table v-else>
          <thead><tr><th>When</th><th>Email</th><th>Product</th><th>Amount</th><th>Status</th><th>Reference</th></tr></thead>
          <tbody>
            <tr v-for="p in data.recent_payments" :key="p.reference">
              <td>{{ when(p.created_at) }}</td><td>{{ p.email }}</td><td>{{ p.product }}</td><td>{{ naira(p.amount_kobo) }}</td>
              <td><span class="pill" :class="p.status">{{ p.status }}</span></td><td class="mono">{{ p.reference }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>

    <p v-else-if="loading" class="sx-muted">Loading…</p>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch, h, defineComponent } from 'vue'
import { api, ApiError, errorMessage } from '@/api/http'
import MiniBars from '@/components/MiniBars.vue'

const data = ref(null)
const loading = ref(false)
const error = ref('')
const days = ref(30)
const auto = ref(false)
let timer = null

async function load() {
  loading.value = true
  error.value = ''
  try {
    data.value = await api.get(`/admin/stats?days=${days.value}`)
  } catch (e) {
    error.value = e instanceof ApiError && e.status === 403 ? 'This account is not an admin.' : errorMessage(e, 'Could not load the dashboard.')
  } finally {
    loading.value = false
  }
}

watch(auto, (on) => {
  clearInterval(timer)
  if (on) timer = setInterval(load, 60000)
})
onMounted(load)
onBeforeUnmount(() => clearInterval(timer))

const nf = new Intl.NumberFormat('en-NG')
const n = (v) => nf.format(v ?? 0)
const pct = (a, b) => (b > 0 ? `${Math.round((a / b) * 100)}%` : '–')
const naira = (kobo) => `₦${nf.format(Math.round((kobo ?? 0) / 100))}`
const secs = (ms) => (ms ? `${Math.round(ms / 1000)}s` : '–')
const when = (iso) => new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
const ago = (iso) => {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000))
  return s < 60 ? 'just now' : s < 3600 ? `${Math.floor(s / 60)} min ago` : `${Math.floor(s / 3600)} h ago`
}

const labels = computed(() => (data.value?.series || []).map((r) => new Date(r.day + 'T00:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })))
const col = (k) => (data.value?.series || []).map((r) => r[k])
const totalRaw = (k) => col(k).reduce((a, b) => a + b, 0)
const total = (k) => n(totalRaw(k))

/** One table for recent sets and for failures. */
const DocTable = defineComponent({
  props: { rows: Array, showError: Boolean },
  setup(props) {
    return () =>
      h('table', [
        h('thead', h('tr', ['When', 'Title', 'Owner', 'Status', 'Cards', 'Time', 'Tries', props.showError ? 'Error' : 'Type'].map((t) => h('th', t)))),
        h('tbody', props.rows.map((d) =>
          h('tr', { key: d.id }, [
            h('td', when(d.created_at)),
            h('td', d.title),
            h('td', d.email),
            h('td', h('span', { class: ['pill', d.status] }, d.status)),
            h('td', d.card_count || '–'),
            h('td', secs(d.processing_ms)),
            h('td', d.attempts),
            h('td', props.showError ? d.error_message || '–' : d.deep ? 'Deep' : 'Standard'),
          ]),
        )),
      ])
  },
})
</script>

<style scoped>
.admin { max-width: 1100px; }
.sec { font-size: 1.1rem; margin: 28px 0 10px; }
.sec small, h3 small { font-weight: 400; color: var(--sx-muted); font-size: .8rem; margin-left: 6px; }
.sel { padding: 9px 10px; border: 1px solid var(--sx-line); border-radius: 10px; font: inherit; background: #fff; }
.auto { display: inline-flex; gap: 6px; align-items: center; font-size: .9rem; color: var(--sx-muted); }
.err { color: var(--sx-red); background: var(--sx-red-soft); border-color: #feb2b2; }
.kpis { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 12px; }
.kpi { background: #fff; border: 1px solid var(--sx-line); border-radius: 12px; padding: 14px; min-width: 0; }
.kpi b { display: block; font-size: 1.6rem; line-height: 1.1; overflow-wrap: anywhere; }
.kpi span { display: block; margin-top: 4px; font-size: .85rem; color: var(--sx-muted); }
.kpi small { display: block; font-size: .75rem; margin-top: 2px; }
.kpi.warn { background: var(--sx-amber-soft); border-color: #fbd38d; }
.charts { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 14px; }
.charts h3 { font-size: .95rem; margin-bottom: 10px; }
.charts .wide { grid-column: 1 / -1; }
.reasons { margin: 0; padding-left: 18px; display: grid; gap: 6px; }
.tbl { overflow-x: auto; padding: 8px 12px; }
.tbl :deep(table), .tbl table { width: 100%; border-collapse: collapse; font-size: .85rem; }
.tbl :deep(th), .tbl th { text-align: left; color: var(--sx-muted); font-weight: 600; padding: 8px 10px; border-bottom: 1px solid var(--sx-line); white-space: nowrap; }
.tbl :deep(td), .tbl td { padding: 8px 10px; border-bottom: 1px solid #f1f5f9; vertical-align: top; }
.mono { font-family: ui-monospace, monospace; font-size: .78rem; }
.tbl :deep(.pill), .pill { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: .75rem; font-weight: 600; background: #edf2f7; color: #4a5568; }
.tbl :deep(.pill.completed), .pill.succeeded { background: var(--sx-green-soft); color: var(--sx-green); }
.tbl :deep(.pill.failed), .pill.failed, .pill.rejected { background: var(--sx-red-soft); color: var(--sx-red); }
.tbl :deep(.pill.processing), .tbl :deep(.pill.queued), .pill.pending { background: var(--sx-amber-soft); color: var(--sx-amber); }
</style>