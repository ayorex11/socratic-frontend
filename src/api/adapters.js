/**
 * Shape translation between the Rust API and the UI. Keep it all here.
 */

const STATUS = { queued: 'PENDING', processing: 'PROCESSING', completed: 'COMPLETED', failed: 'FAILED' }

export function normalizeUser(u) {
  if (!u) return null
  // Paid means a non-free plan that has not expired (the server applies the same rule).
  const active = u.plan !== 'free' && !!u.plan_expires_at && new Date(u.plan_expires_at).getTime() > Date.now()
  return {
    ...u,
    user_email: u.email,
    premium_user: active,
    premium_expiry: u.plan_expires_at,
    remaining_generations:
      active ? null : Math.max(0, (u.free_generations_limit ?? 3) - (u.free_generations_used ?? 0)),
  }
}

/** DocumentSummary / DocumentDetail -> the object the study screens use. */
export function normalizeDocument(d) {
  if (!d) return null
  return {
    ...d,
    status: STATUS[d.status] || String(d.status || '').toUpperCase(),
    stage_message: d.error_message || d.stage_message,
    processing_time: d.processing_ms != null ? Math.round(d.processing_ms / 1000) : 0,
  }
}

/** A live SSE progress event -> the partial update merged into a document. */
export function normalizeProgress(ev) {
  return {
    id: ev.doc_id,
    status: STATUS[ev.status] || String(ev.status || '').toUpperCase(),
    stage: ev.stage,
    progress: ev.progress,
    stage_message: ev.message,
    error_message: ev.status === 'failed' ? ev.message : null,
  }
}