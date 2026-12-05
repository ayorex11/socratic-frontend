import assert from 'node:assert/strict'
import { pickCards, afterGrade, parseAnswer, speakableAnswer, topicBreakdown, shuffled, MAX_TRIES } from './queue.js'

const c = (id, o = {}) => ({ id, topic: 'T' + (id % 2), is_new: true, is_due: false, level: 0, ...o })
const cards = [c(1), c(2, { is_new: false, is_due: true, level: 2 }), c(3, { is_new: false, is_due: true, level: 0 }), c(4, { is_new: false, is_due: false, level: 3 }), c(5)]

assert.deepEqual(pickCards(cards, { scope: 'due' }).map((x) => x.id), [3, 2, 1, 5], 'due (weakest first) then new; not-due learned excluded')
assert.deepEqual(pickCards(cards, { scope: 'due', limit: 2 }).map((x) => x.id), [3, 2])
assert.deepEqual(pickCards(cards, { scope: 'all' }).map((x) => x.id), [2, 3, 1, 5, 4])
assert.deepEqual(pickCards(cards, { scope: 'missed' }).map((x) => x.id), [3])
assert.deepEqual(pickCards(cards, { scope: 'all', topics: ['T0'] }).map((x) => x.id), [2, 4])
assert.equal(shuffled([1, 2, 3, 4, 5]).length, 5)

let q = [c(1), c(2), c(3), c(4), c(5), c(6), c(7)]
let tries = { 1: 1 }
let q2 = afterGrade(q, 0, 'missed', tries)
assert.deepEqual(q2.map((x) => x.id), [1, 2, 3, 4, 5, 1, 6, 7], 'missed returns 4 cards later')
assert.deepEqual(afterGrade(q, 0, 'got', tries), q, 'got is done')
assert.deepEqual(afterGrade(q.slice(0, 2), 0, 'partial', { 1: 1 }).map((x) => x.id), [1, 2, 1], 'short queue: goes to the end')
assert.deepEqual(afterGrade(q, 0, 'missed', { 1: MAX_TRIES }), q, 'stops after MAX_TRIES')

assert.deepEqual(parseAnswer('Intro\n- a\n- b\nTail'), [{ type: 'p', text: 'Intro' }, { type: 'list', items: ['a', 'b'] }, { type: 'p', text: 'Tail' }])
assert.equal(speakableAnswer('Four types:\n- Patents\n- Copyrights'), 'Four types:. Patents. Copyrights')
const bd = topicBreakdown(cards, { 1: 'got', 2: 'missed', 3: 'partial' })
assert.deepEqual(bd.find((t) => t.topic === 'T1'), { topic: 'T1', got: 1, partial: 1, missed: 0, total: 2 })
console.log('queue tests ok')
