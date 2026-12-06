<template>
  <div class="dashboard">
    <div class="dashboard-content">
      <h1>Your Study Sets</h1>
      <p>Questions, not summaries. Go through them, then test yourself, until you can answer every one.</p>

      <div v-if="sseConnected" class="sse-status connected">
        <span class="status-dot"></span>
        Live updates connected
      </div>
      <div v-else-if="processingCount > 0" class="sse-status disconnected">
        <span class="status-dot"></span>
        Reconnecting...
      </div>

      <HowItWorks v-if="!loading" :compact="documents.length > 0" />

      <!-- Quick Stats -->
      <div v-if="!loading && documents.length > 0" class="quick-stats">
        <div class="stat-card">
          <div class="stat-icon">📚</div>
          <div class="stat-info">
            <div class="stat-number">{{ readyCount }}</div>
            <div class="stat-label">Study Sets</div>
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-icon">❓</div>
          <div class="stat-info">
            <div class="stat-number">{{ totalQuestions }}</div>
            <div class="stat-label">Questions</div>
          </div>
        </div>
        <div class="stat-card" :class="{ active: totalDue > 0 }">
          <div class="stat-icon">⏰</div>
          <div class="stat-info">
            <div class="stat-number">{{ totalDue }}</div>
            <div class="stat-label">Due Today</div>
          </div>
        </div>
        <div class="stat-card processing" :class="{ active: processingCount > 0 }">
          <div class="stat-icon">{{ processingCount > 0 ? '🔄' : '✅' }}</div>
          <div class="stat-info">
            <div class="stat-number">{{ processingCount }}</div>
            <div class="stat-label">Processing Now</div>
          </div>
        </div>
      </div>

      <div class="dashboard-actions">
        <router-link to="/upload" class="action-button primary"> 📄 New Study Set </router-link>
        <router-link to="/browse" class="action-button secondary">🌐 Browse Community </router-link>
        <router-link v-if="totalDue > 0 && nextDue" :to="`/sets/${nextDue.document_id}/study`" class="action-button secondary">
          ⏰ Review {{ totalDue }} due
        </router-link>
      </div>

      <div v-if="error" class="error-banner">
        {{ error }} <button class="retry-btn" @click="reload">Retry</button>
      </div>

      <!-- Recent Study Sets -->
      <div v-if="!loading && documents.length > 0" class="recent-documents">
        <div class="section-header">
          <h2>My Study Sets</h2>
        </div>

        <div class="documents-grid">
          <SetCard
            v-for="d in documents"
            :key="d.id"
            :doc="d"
            :summary="summaryById[d.id]"
            :deleting="deleting === d.id"
            :downloading="!!downloading[d.id]"
            :allowed="canDownload(d)"
            @delete="askDelete"
            @download="downloadDocx"
            @share="(d, on) => setVisibility(d.id, on)"
          />
        </div>
      </div>

      <!-- Empty State -->
      <div v-else-if="!loading && !error" class="empty-state">
        <div class="empty-icon">📚</div>
        <h3>No study sets yet</h3>
        <p>Upload your lecture notes, slides or past questions. SocraSeek turns them into questions with hints and follow-ups.</p>
        <router-link to="/upload" class="upload-cta-btn"> Create Your First Study Set </router-link>
      </div>

      <!-- Loading State -->
      <div v-if="loading" class="loading-state">
        <div class="spinner"></div>
        <p>Loading your study sets...</p>
      </div>

      <!-- Delete Confirmation Modal -->
      <div v-if="confirmId" class="modal-overlay" @click="confirmId = null">
        <div class="modal-content" @click.stop>
          <div class="modal-header">
            <h3>⚠️ Confirm Deletion</h3>
          </div>
          <div class="modal-body">
            <p>Are you sure you want to delete this study set?</p>
            <p class="warning-text">This action cannot be undone. The questions and your progress on them will be permanently deleted.</p>
          </div>
          <div class="modal-actions">
            <button class="modal-btn cancel-btn" @click="confirmId = null">Cancel</button>
            <button class="modal-btn confirm-btn" @click="doDelete">Yes, Delete</button>
          </div>
        </div>
      </div>
      <ToastContainer />
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { api } from '@/api/http'
import { useDocuments } from '@/composables/useDocuments'
import { useDownload } from '@/composables/useDownload'
import { useToast } from '@/composables/useToast'
import SetCard from '@/components/SetCard.vue'
import HowItWorks from '@/components/HowItWorks.vue'
import ToastContainer from '@/components/ToastContainer.vue'

const { showToast } = useToast()
const { documents, loading, error, fetchDocuments, remove, sseConnected, processingCount, setVisibility } = useDocuments({ toast: showToast })
const { canDownload, downloadDocx, downloading } = useDownload({ toast: showToast })

const summary = ref([])
const confirmId = ref(null)
const deleting = ref(null)

const summaryById = computed(() => Object.fromEntries(summary.value.map((s) => [s.document_id, s])))
const totalDue = computed(() => summary.value.reduce((n, s) => n + s.due, 0))
const nextDue = computed(() => [...summary.value].sort((a, b) => b.due - a.due)[0])
const completed = computed(() => documents.value.filter((d) => d.status === 'COMPLETED'))
const readyCount = computed(() => completed.value.length)
const totalQuestions = computed(() => completed.value.reduce((n, d) => n + (d.card_count || 0), 0))

const loadSummary = async () => {
  try {
    summary.value = await api.get('/study/summary')
  } catch {
    summary.value = [] // the dashboard works without the progress numbers
  }
}
const reload = async () => {
  await fetchDocuments()
  await loadSummary()
}

const askDelete = (id) => (confirmId.value = id)
const doDelete = async () => {
  const id = confirmId.value
  confirmId.value = null
  deleting.value = id
  await remove(id)
  deleting.value = null
}

watch(
  () => completed.value.length,
  () => loadSummary(),
)
onMounted(reload)
</script>

<style scoped>
.dashboard {
  padding: clamp(20px, 4vw, 40px) clamp(12px, 3vw, 20px);
  min-height: calc(100vh - clamp(60px, 8vw, 70px));
  background: linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%);
}

.dashboard-content {
  max-width: 1200px;
  margin: 0 auto;
}

.dashboard-content h1 {
  font-size: clamp(1.8rem, 5vw, 2.5rem);
  color: #2c3e50;
  margin-bottom: clamp(12px, 3vw, 20px);
  text-align: center;
  line-height: 1.2;
}

.dashboard-content > p {
  font-size: clamp(1rem, 3vw, 1.2rem);
  color: #5a6c7d;
  margin-bottom: clamp(24px, 5vw, 40px);
  text-align: center;
  line-height: 1.4;
}

/* SSE Status Indicator */
.sse-status {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 20px;
  border-radius: 8px;
  font-size: 0.9rem;
  font-weight: 600;
  margin-bottom: 20px;
  width: fit-content;
  margin-left: auto;
  margin-right: auto;
}

.sse-status.connected {
  background: #d4edda;
  color: #155724;
  border: 1px solid #c3e6cb;
}

.sse-status.disconnected {
  background: #fff3cd;
  color: #856404;
  border: 1px solid #ffeaa7;
}

.status-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  display: inline-block;
}

.sse-status.connected .status-dot {
  background: #28a745;
  animation: pulse 2s ease-in-out infinite;
}

.sse-status.disconnected .status-dot {
  background: #ffc107;
  animation: pulse 1s ease-in-out infinite;
}

@keyframes pulse {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.5;
  }
}

/* Quick Stats */
.quick-stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(200px, 100%), 1fr));
  gap: clamp(12px, 3vw, 20px);
  margin-bottom: clamp(24px, 5vw, 40px);
}

.stat-card {
  background: white;
  padding: clamp(16px, 3vw, 24px);
  border-radius: 12px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
  display: flex;
  align-items: center;
  gap: clamp(12px, 3vw, 16px);
  transition: transform 0.3s ease;
  min-height: 100px;
}

.stat-card:hover {
  transform: translateY(-4px);
}

.stat-card.processing.active {
  background: linear-gradient(135deg, #fff5e6 0%, #ffe8cc 100%);
  border: 2px solid #ffa500;
}

.stat-card.processing.active .stat-icon {
  animation: spin 2s linear infinite;
}

@keyframes spin {
  0% {
    transform: rotate(0deg);
  }
  100% {
    transform: rotate(360deg);
  }
}

.stat-icon {
  font-size: clamp(2rem, 6vw, 2.5rem);
}

.stat-number {
  font-size: clamp(1.5rem, 4vw, 2rem);
  font-weight: 700;
  color: #2c3e50;
  line-height: 1;
}

.stat-label {
  color: #5a6c7d;
  font-size: clamp(0.8rem, 2.5vw, 0.9rem);
  margin-top: 4px;
}

/* Dashboard Actions */
.dashboard-actions {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(250px, 100%), 1fr));
  gap: clamp(12px, 3vw, 20px);
  max-width: 600px;
  margin: 0 auto clamp(24px, 5vw, 40px);
}

.action-button {
  padding: clamp(16px, 3vw, 20px);
  border-radius: 12px;
  text-decoration: none;
  font-weight: 600;
  transition: all 0.3s ease;
  border: none;
  font-size: clamp(0.9rem, 3vw, 1rem);
  cursor: pointer;
  text-align: center;
  min-height: 60px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.action-button.primary {
  background: #27ae60;
  color: white;
}

.action-button.primary:hover {
  background: #219a52;
  transform: translateY(-2px);
  box-shadow: 0 8px 20px rgba(39, 174, 96, 0.3);
}

.action-button.secondary {
  background: #4299e1;
  color: white;
}

.action-button.secondary:hover {
  background: #3182ce;
  transform: translateY(-2px);
  box-shadow: 0 8px 20px rgba(66, 153, 225, 0.3);
}

/* Recent Documents */
.recent-documents {
  margin-top: clamp(30px, 6vw, 60px);
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: clamp(20px, 4vw, 30px);
  flex-wrap: wrap;
  gap: 12px;
}

.section-header h2 {
  color: #2c3e50;
  font-size: clamp(1.4rem, 4vw, 1.8rem);
  margin: 0;
  line-height: 1.2;
}

.view-all-link {
  color: #27ae60;
  text-decoration: none;
  font-weight: 600;
  transition: color 0.3s ease;
  font-size: clamp(0.9rem, 2.5vw, 1rem);
  white-space: nowrap;
}

.view-all-link:hover {
  color: #219a52;
}

/* Documents Grid */
.documents-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(350px, 100%), 1fr));
  gap: clamp(16px, 3vw, 24px);
}

/* Empty State */
.empty-state {
  text-align: center;
  padding: clamp(40px, 8vw, 60px) clamp(16px, 4vw, 20px);
  background: white;
  border-radius: 12px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
  margin-top: clamp(24px, 5vw, 40px);
}

.empty-icon {
  font-size: clamp(3rem, 10vw, 4rem);
  margin-bottom: clamp(16px, 4vw, 20px);
}

.empty-state h3 {
  color: #2c3e50;
  margin-bottom: clamp(8px, 2vw, 12px);
  font-size: clamp(1.3rem, 4vw, 1.5rem);
  line-height: 1.2;
}

.empty-state p {
  color: #5a6c7d;
  margin-bottom: clamp(20px, 4vw, 30px);
  font-size: clamp(1rem, 3vw, 1.1rem);
  line-height: 1.4;
}

.upload-cta-btn {
  display: inline-block;
  padding: clamp(12px, 3vw, 14px) clamp(20px, 4vw, 28px);
  background: #27ae60;
  color: white;
  text-decoration: none;
  border-radius: 8px;
  font-weight: 600;
  font-size: clamp(0.9rem, 3vw, 1rem);
  transition: all 0.3s ease;
}

.upload-cta-btn:hover {
  background: #219a52;
  transform: translateY(-2px);
  box-shadow: 0 6px 20px rgba(39, 174, 96, 0.3);
}

/* Loading State */
.loading-state {
  text-align: center;
  padding: clamp(40px, 8vw, 60px) clamp(16px, 4vw, 20px);
}

.spinner {
  width: clamp(32px, 8vw, 40px);
  height: clamp(32px, 8vw, 40px);
  border: 4px solid #ecf0f1;
  border-top: 4px solid #27ae60;
  border-radius: 50%;
  animation: spin 1s linear infinite;
  margin: 0 auto clamp(16px, 4vw, 20px);
}

.loading-state p {
  color: #5a6c7d;
  font-size: clamp(1rem, 3vw, 1.1rem);
}

/* Toast */
.toast {
  position: fixed;
  bottom: clamp(16px, 4vw, 30px);
  right: clamp(16px, 4vw, 30px);
  padding: clamp(12px, 3vw, 16px) clamp(16px, 3vw, 24px);
  border-radius: 8px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
  z-index: 1000;
  animation: slideIn 0.3s ease;
  max-width: 400px;
  display: flex;
  align-items: center;
  gap: 12px;
}

.toast.success {
  background: #d4edda;
  color: #155724;
  border: 1px solid #c3e6cb;
}

.toast.error {
  background: #f8d7da;
  color: #721c24;
  border: 1px solid #f5c6cb;
}

.toast.info {
  background: #d1ecf1;
  color: #0c5460;
  border: 1px solid #bee5eb;
}

.toast-icon {
  font-size: 1.2rem;
  flex-shrink: 0;
}

.toast-message {
  flex: 1;
  font-weight: 600;
}

.toast-close {
  background: none;
  border: none;
  color: inherit;
  font-size: 1.5rem;
  cursor: pointer;
  padding: 0;
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  opacity: 0.7;
  transition: opacity 0.2s;
}

.toast-close:hover {
  opacity: 1;
}

@keyframes slideIn {
  from {
    transform: translateY(100px);
    opacity: 0;
  }
  to {
    transform: translateY(0);
    opacity: 1;
  }
}

/* Delete Modal */
.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.7);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 2000;
  padding: clamp(12px, 3vw, 20px);
}

.modal-content {
  background: white;
  border-radius: 20px;
  max-width: min(480px, 100%);
  width: 100%;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.4);
  overflow: hidden;
}

.modal-header {
  padding: clamp(24px, 5vw, 32px);
  background: linear-gradient(135deg, #ff6b6b 0%, #e74c3c 100%);
}

.modal-header h3 {
  margin: 0;
  color: white;
  font-size: clamp(1.3rem, 4vw, 1.5rem);
}

.modal-body {
  padding: clamp(24px, 5vw, 32px);
}

.modal-body p {
  margin: 0 0 clamp(12px, 3vw, 16px) 0;
  color: #2c3e50;
  font-size: clamp(1rem, 3vw, 1.05rem);
}

.warning-text {
  color: #c0392b;
  font-size: clamp(0.9rem, 2.5vw, 0.95rem);
  font-weight: 600;
  background: #ffe8e8;
  padding: clamp(12px, 3vw, 16px);
  border-radius: 12px;
  border-left: 4px solid #e74c3c;
}

.modal-actions {
  padding: 0 clamp(24px, 5vw, 32px) clamp(24px, 5vw, 32px);
  display: flex;
  gap: clamp(8px, 2vw, 12px);
}

.modal-btn {
  flex: 1;
  padding: clamp(12px, 3vw, 14px);
  border-radius: 12px;
  font-size: clamp(0.9rem, 2.5vw, 1rem);
  font-weight: 700;
  border: none;
  cursor: pointer;
  transition: all 0.3s ease;
}

.cancel-btn {
  background: #ecf0f1;
  color: #7f8c8d;
}

.cancel-btn:hover {
  background: #bdc3c7;
}

.confirm-btn {
  background: #e74c3c;
  color: white;
}

.confirm-btn:hover {
  background: #c0392b;
}

.stat-card.active { box-shadow: 0 0 0 2px #27ae60 inset; }
.error-banner { background: #fff5f5; color: #c53030; border: 1px solid #feb2b2; padding: 12px 16px; border-radius: 10px; margin-bottom: 16px; }
.retry-btn { margin-left: 8px; border: 1px solid #c53030; background: #fff; color: #c53030; border-radius: 8px; padding: 4px 10px; cursor: pointer; }
</style>