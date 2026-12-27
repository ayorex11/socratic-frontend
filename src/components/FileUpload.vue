<template>
  <div class="sx-page narrow">
    <router-link to="/dashboard" class="sx-back"><ArrowLeft :size="20" /> Dashboard</router-link>
    <header class="intro">
      <h1>Create a study set</h1>
      <p class="sx-muted">
        Upload your notes. SocraSeek turns them into questions you can answer, with hints and follow-ups. If your
        notes are already Q&amp;A, they're kept as they are.
      </p>
    </header>

    <form class="sx-card form" @submit.prevent="handleUpload">
      <div class="sx-field">
        <label class="lab" for="set-title">Title</label>
        <input id="set-title" v-model="form.document_title" type="text" placeholder="e.g. CYB 406 Cyber Law" required maxlength="200" :disabled="uploading" />
      </div>

      <div class="sx-field">
        <span class="lab" id="lab-study">Study material</span>
        <div
          class="drop"
          :class="{ over: dragOver.study, has: form.study_material, busy: uploading }"
          role="button"
          tabindex="0"
          aria-labelledby="lab-study"
          @dragover.prevent="handleDragOver('study')"
          @dragleave.prevent="handleDragLeave('study')"
          @drop.prevent="handleFileDrop($event, 'study')"
          @click="triggerFileInput('study')"
          @keydown.enter.prevent="onDropKey('study')"
          @keydown.space.prevent="onDropKey('study')"
        >
          <FileText :size="32" class="ic" aria-hidden="true" />
          <p class="dt">{{ form.study_material ? form.study_material.name : 'Drop your notes here, or choose a file' }}</p>
          <small>PDF or DOCX, up to 10 MB</small>
          <input type="file" ref="studyInput" @change="handleFileSelect($event, 'study')" accept=".pdf,.docx" :disabled="uploading" hidden />
          <span class="sx-btn sm pick" aria-hidden="true"><Upload :size="18" /> {{ form.study_material ? 'Change file' : 'Choose file' }}</span>
        </div>
        <div v-if="form.study_material" class="picked">
          <span class="fn">{{ form.study_material.name }}</span>
          <span class="fs">{{ formatFileSize(form.study_material.size) }}</span>
          <button type="button" class="rm" aria-label="Remove study material" :disabled="uploading" @click="removeFile('study')"><X :size="18" /></button>
        </div>
      </div>

      <div class="sx-field">
        <span class="lab" id="lab-past">Past questions <span class="opt">(optional)</span></span>
        <div
          class="drop"
          :class="{ over: dragOver.pastQuestions, has: form.past_questions, busy: uploading }"
          role="button"
          tabindex="0"
          aria-labelledby="lab-past"
          @dragover.prevent="handleDragOver('pastQuestions')"
          @dragleave.prevent="handleDragLeave('pastQuestions')"
          @drop.prevent="handleFileDrop($event, 'pastQuestions')"
          @click="triggerFileInput('pastQuestions')"
          @keydown.enter.prevent="onDropKey('pastQuestions')"
          @keydown.space.prevent="onDropKey('pastQuestions')"
        >
          <FileQuestion :size="32" class="ic" aria-hidden="true" />
          <p class="dt">{{ form.past_questions ? form.past_questions.name : 'Drop past questions here, or choose a file' }}</p>
          <small>PDF, DOCX, JPG or PNG, up to 10 MB</small>
          <input type="file" ref="pastQuestionsInput" @change="handleFileSelect($event, 'pastQuestions')" accept=".pdf,.docx,.jpg,.jpeg,.png" :disabled="uploading" hidden />
          <span class="sx-btn sm pick" aria-hidden="true"><Upload :size="18" /> {{ form.past_questions ? 'Change file' : 'Choose file' }}</span>
        </div>
        <div v-if="form.past_questions" class="picked">
          <span class="fn">{{ form.past_questions.name }}</span>
          <span class="fs">{{ formatFileSize(form.past_questions.size) }}</span>
          <button type="button" class="rm" aria-label="Remove past questions" :disabled="uploading" @click="removeFile('pastQuestions')"><X :size="18" /></button>
        </div>
      </div>

      <div v-if="!userStore.user?.premium_user" class="sx-field deep">
        <label class="check">
          <input type="checkbox" v-model="usePremium" :disabled="premiumCredits <= 0 || uploading" />
          <span>Make this a deep set <small>(costs 1 credit · balance {{ premiumCredits }})</small></span>
        </label>
        <small v-if="premiumCredits <= 0">
          You have no credits. <router-link to="/pricing">Buy a credit</router-link> for a deep set: up to 300 questions from much longer notes.
        </small>
      </div>

      <div v-if="uploading" class="progress" role="status">
        <div class="ph"><span>Processing your document…</span><span>{{ uploadProgress }}%</span></div>
        <div class="sx-progress"><i :style="{ width: uploadProgress + '%' }"></i></div>
        <small>{{ progressMessage }}</small>
      </div>

      <div v-if="success" class="sx-notice ok" role="status">{{ success }}</div>
      <div v-if="error" class="sx-notice err" role="alert">
        {{ error }}
        <span v-if="isGenerationLimitError"> <router-link to="/pricing">See plans</router-link></span>
      </div>

      <button type="submit" class="sx-btn primary big go" :disabled="!canSubmit || uploading" :title="!canSubmit ? 'Add a title and your study material first' : ''">
        {{ uploading ? 'Processing…' : 'Generate study set' }}
      </button>

      <p v-if="!userStore.user?.premium_user" class="left sx-muted">
        {{ remainingGenerations }} free study sets left<span v-if="premiumCredits > 0"> · {{ premiumCredits }} credit{{ premiumCredits === 1 ? '' : 's' }} available</span>.
      </p>
    </form>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { api, errorMessage, ApiError } from '@/api/http'
import { ArrowLeft, FileText, FileQuestion, Upload, X } from 'lucide-vue-next'

const router = useRouter()
const authStore = useAuthStore()
const userStore = useAuthStore()

const form = ref({
  document_title: '',
  study_material: null,
  past_questions: null,
})

const dragOver = ref({
  study: false,
  pastQuestions: false,
})

const uploading = ref(false)
const uploadProgress = ref(0)
const progressMessage = ref('Uploading files...')
const error = ref('')
const success = ref('')
const usePremium = ref(false)

const studyInput = ref(null)
const pastQuestionsInput = ref(null)

// Computed properties
const canSubmit = computed(() => {
  const hasTitle = !!form.value.document_title?.trim()
  const hasStudyMaterial = !!form.value.study_material
  return hasTitle && hasStudyMaterial
})

const limitReached = ref(false)
const isGenerationLimitError = computed(() => {
  return limitReached.value
})

const remainingGenerations = computed(() => {
  if (userStore.user?.premium_user) return '∞'
  return userStore.user?.remaining_generations ?? 0
})

const premiumCredits = computed(() => {
  return userStore.user?.premium_credits || 0
})

// Re-read the account so the remaining-generations counter is exact (server is the source of truth).
const refreshUserData = async () => {
  await authStore.refreshUser()
}

// Helper methods
const formatFileSize = (bytes) => {
  if (bytes === 0) return '0 Bytes'
  const k = 1024
  const sizes = ['Bytes', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
}

const onDropKey = (field) => triggerFileInput(field)
const triggerFileInput = (field) => {
  if (uploading.value) return

  if (field === 'study') {
    if (studyInput.value) {
      studyInput.value.click()
    }
  } else {
    if (pastQuestionsInput.value) {
      pastQuestionsInput.value.click()
    }
  }
}

// File handling methods
const handleDragOver = (field) => {
  if (!uploading.value) {
    dragOver.value[field] = true
  }
}

const handleDragLeave = (field) => {
  dragOver.value[field] = false
}

const handleFileDrop = (event, field) => {
  dragOver.value[field] = false
  if (uploading.value) return

  const files = event.dataTransfer.files
  if (files.length > 0) {
    handleFile(files[0], field)
  }
}

const handleFileSelect = (event, field) => {
  const files = event.target.files
  if (files && files.length > 0) {
    handleFile(files[0], field)
  }
}

const handleFile = (file, field) => {

  // Validate file type
  const validTypes = {
    study: ['.pdf', '.docx'],
    pastQuestions: ['.pdf', '.docx', '.jpg', '.jpeg', '.png'],
  }

  const fileExtension = '.' + file.name.split('.').pop().toLowerCase()

  if (!validTypes[field].includes(fileExtension)) {
    const errorMsg = `Invalid file type. Allowed types: ${validTypes[field].join(', ')}`
    error.value = errorMsg
    return
  }

  // Validate file size (10MB limit)
  if (file.size > 10 * 1024 * 1024) {
    const errorMsg = 'File size must be less than 10MB'
    error.value = errorMsg
    return
  }

  // Store file
  if (field === 'study') {
    form.value.study_material = file
  } else {
    form.value.past_questions = file
  }

  error.value = ''
  success.value = ''
}

const removeFile = (field) => {
  if (!uploading.value) {
    if (field === 'study') {
      form.value.study_material = null
      if (studyInput.value) {
        studyInput.value.value = ''
      }
    } else {
      form.value.past_questions = null
      if (pastQuestionsInput.value) {
        pastQuestionsInput.value.value = ''
      }
    }
  }
}

// Upload method with user data refresh
const handleUpload = async () => {
  // Check generation limit before uploading (allow pay-as-you-go with premium credits)
  if (!userStore.user?.premium_user && remainingGenerations.value <= 0) {
    if (!(usePremium.value && premiumCredits.value > 0)) {
      error.value = 'You have reached your free generation limit. Please upgrade to premium.'
      limitReached.value = true
      return
    }
  }

  if (!canSubmit.value || uploading.value) return

  uploading.value = true
  uploadProgress.value = 0
  error.value = ''
  success.value = ''
  limitReached.value = false

  try {
    const formData = new FormData()
    formData.append('document_title', form.value.document_title.trim())
    formData.append('study_material', form.value.study_material)
    formData.append('use_credit', String(usePremium.value))
    if (form.value.past_questions) {
      formData.append('past_questions', form.value.past_questions)
    }

    // fetch() cannot report upload progress, so this is a visual indicator only (capped at 90%).
    const progressInterval = setInterval(() => {
      if (uploadProgress.value < 90) uploadProgress.value += 10
    }, 300)

    try {
      await api.upload('/documents', formData)
    } finally {
      clearInterval(progressInterval)
    }
    uploadProgress.value = 100

    success.value = 'Uploaded! Your questions are being written…'
    progressMessage.value = 'Upload complete! Redirecting...'
    await refreshUserData()
    setTimeout(() => router.push('/dashboard'), 1200)
  } catch (err) {
    uploadProgress.value = 0
    if (err instanceof ApiError && err.status === 402) {
      // Quota / credit problem: the API's message says exactly what to do.
      limitReached.value = true
      error.value = err.message
      await refreshUserData()
    } else if (err instanceof ApiError && err.status === 429) {
      error.value = 'You are uploading too quickly. Please wait a moment and try again.'
    } else {
      error.value = errorMessage(err, 'Upload failed. Please try again.')
    }
  } finally {
    uploading.value = false
  }
}

onMounted(() => {
  // Check if user is authenticated
  if (!authStore.isAuthenticated) {
    router.push('/login')
  }

  // Refresh user data on mount to ensure we have latest generation count
  refreshUserData()
})
</script>

<style scoped>
.intro { margin: 16px 0 24px; }
.intro h1 { font-size: 24px; line-height: 34px; font-weight: 600; margin: 0 0 4px; }
.intro p { margin: 0; }
.form { display: grid; gap: 0; }
.sx-field input[type='text'] { width: 100%; box-sizing: border-box; min-height: 48px; border: 0; border-radius: 12px; padding: 0 16px; font: inherit; font-size: 16px; background: var(--sx-well); color: var(--sx-ink); }
.sx-field input[type='text']:focus-visible { outline: 2px solid var(--sx-primary); }
.opt { color: var(--sx-muted); font-weight: 400; }
.drop { display: grid; justify-items: center; gap: 4px; text-align: center; padding: 24px 16px; border: 2px dashed #cbd5e1; border-radius: 16px; background: var(--sx-well); color: var(--sx-ink); cursor: pointer; transition: border-color 0.15s, background 0.15s; }
.drop:hover, .drop.over { border-color: var(--sx-primary); background: var(--sx-primary-soft); }
.drop:focus-visible { outline: 3px solid #86efac; outline-offset: 2px; }
.drop.has { border-style: solid; border-color: var(--sx-primary); background: var(--sx-primary-soft); }
.drop.busy { opacity: 0.6; cursor: not-allowed; }
.drop .ic { color: var(--sx-primary); }
.drop .dt { margin: 4px 0 0; font-weight: 500; overflow-wrap: anywhere; }
.drop .pick { margin-top: 12px; pointer-events: none; }
.picked { display: flex; align-items: center; gap: 8px; font-size: 14px; color: var(--sx-muted); }
.picked .fn { color: var(--sx-ink); font-weight: 500; overflow-wrap: anywhere; min-width: 0; }
.picked .fs { white-space: nowrap; }
.picked .rm { margin-left: auto; flex: none; display: grid; place-items: center; width: 32px; height: 32px; border: 0; border-radius: 8px; background: none; color: var(--sx-muted); cursor: pointer; }
.picked .rm:hover:not(:disabled) { background: var(--sx-well); color: var(--sx-red-ink); }
.deep .check { display: flex; gap: 12px; align-items: flex-start; font-weight: 500; cursor: pointer; }
.deep input[type='checkbox'] { width: 20px; height: 20px; margin-top: 2px; accent-color: var(--sx-primary); flex: none; }
.deep .check small { font-weight: 400; color: var(--sx-muted); }
.deep a, .intro a, .sx-notice a { color: var(--sx-primary-ink); font-weight: 600; }
.progress { display: grid; gap: 8px; margin-bottom: 24px; font-size: 14px; }
.progress .ph { display: flex; justify-content: space-between; font-weight: 500; }
.progress .sx-progress { margin-bottom: 0; }
.progress small { color: var(--sx-muted); }
.sx-notice { margin-bottom: 16px; }
.go { width: 100%; }
.left { text-align: center; font-size: 14px; margin: 16px 0 0; }
</style>
