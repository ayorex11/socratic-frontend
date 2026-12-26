/**
 * Pure helpers for a study session. A session is a queue of cards: a card you miss comes back a
 * few cards later (the "ask me again" loop), up to MAX_TRIES times, then it is left to the
 * spaced-repetition schedule on the server.
 */

export const MAX_TRIES = 3
const REQUEUE_GAP = { missed: 4, partial: 8 }

/** scope: 'due' | 'all' | 'missed'; topics: array of topic names or null for all. */
export function pickCards(cards, { scope = 'due', topics = null, limit = null, shuffle = false } = {}) {
  let pool = topics && topics.length ? cards.filter((c) => topics.includes(c.topic)) : cards.slice()
  if (scope === 'due') {
    const due = pool.filter((c) => !c.is_new && c.is_due).sort((a, b) => a.level - b.level)
    const fresh = pool.filter((c) => c.is_new)
    pool = [...due, ...fresh]
  } else if (scope === 'missed') {
    pool = pool.filter((c) => !c.is_new && c.level === 0)
  } else {
    // everything: due first, then new, then the rest in document order
    const rank = (c) => (!c.is_new && c.is_due ? 0 : c.is_new ? 1 : 2)
    pool = pool
      .map((c, i) => ({ c, i }))
      .sort((a, b) => rank(a.c) - rank(b.c) || a.i - b.i)
      .map((x) => x.c)
  }
  if (limit && pool.length > limit) pool = pool.slice(0, limit)
  if (shuffle) pool = shuffled(pool)
  return pool
}

/**
 * Order a picked pool: 'due' keeps due-then-new-then-rest, 'random' shuffles, 'missed' puts the
 * cards you have missed first and keeps the rest in due order.
 */
export function orderCards(pool, order = 'due', rnd = Math.random) {
  if (order === 'random') return shuffled(pool, rnd)
  if (order === 'missed') {
    const isMissed = (c) => !c.is_new && c.level === 0
    return [...pool.filter(isMissed), ...pool.filter((c) => !isMissed(c))]
  }
  return pool
}

export function shuffled(arr, rnd = Math.random) {
  const a = arr.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/**
 * After grading the card at `index`, return the queue with that card re-inserted when it should
 * come back. `tries` maps card id -> times already shown this session (including this one).
 */
export function afterGrade(queue, index, grade, tries) {
  const card = queue[index]
  const gap = REQUEUE_GAP[grade]
  if (!gap || (tries[card.id] || 0) >= MAX_TRIES) return queue
  const next = queue.slice()
  const at = Math.min(index + 1 + gap, next.length)
  next.splice(at, 0, card)
  return next
}

export function tally(grades) {
  const t = { got: 0, partial: 0, missed: 0 }
  for (const g of Object.values(grades)) t[g] += 1
  return t
}

/** Last grade per card wins: a card regraded in the same session counts once. */
export function topicBreakdown(cards, grades) {
  const byId = new Map(cards.map((c) => [c.id, c]))
  const out = new Map()
  for (const [id, g] of Object.entries(grades)) {
    const c = byId.get(Number(id))
    if (!c) continue
    const t = out.get(c.topic) || { topic: c.topic, got: 0, partial: 0, missed: 0, total: 0 }
    t[g] += 1
    t.total += 1
    out.set(c.topic, t)
  }
  return [...out.values()]
}

/** "- a\n- b" answers are lists; everything else is paragraphs. Never HTML. */
export function parseAnswer(text) {
  const blocks = []
  let list = null
  for (const raw of String(text || '').split('\n')) {
    const line = raw.trim()
    if (!line) continue
    if (line.startsWith('- ')) {
      if (!list) blocks.push((list = { type: 'list', items: [] }))
      list.items.push(line.slice(2))
    } else {
      list = null
      blocks.push({ type: 'p', text: line })
    }
  }
  // A list with a single item is just a sentence: show it as plain text.
  return blocks.map((b) => (b.type === 'list' && b.items.length === 1 ? { type: 'p', text: b.items[0] } : b))
}

/** How a card's answer should be read aloud. */
export function speakableAnswer(text) {
  return parseAnswer(text)
    .map((b) => (b.type === 'list' ? b.items.join('. ') : b.text))
    .join('. ')
    .replace(/\s+/g, ' ')
}
