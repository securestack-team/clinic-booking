// npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MAX_PAGES, PAGE_SIZE, collectPages } from '../src/api/paging.ts'

interface Appt {
  id: number
  scheduledAt: number
}

const NOW = Date.UTC(2026, 11, 20)
const DAY = 86_400_000

// Fausse API : comme le vrai endpoint, triée par date croissante et découpée en pages.
function fakeApi(total: number, pastCount: number) {
  const all: Appt[] = Array.from({ length: total }, (_, i) => ({
    id: i,
    scheduledAt: NOW + (i - pastCount) * DAY,
  }))
  const calls: Array<[number, number]> = []
  const fetchPage = async (page: number, pageSize: number) => {
    calls.push([page, pageSize])
    assert.ok(pageSize >= 1 && pageSize <= 100, 'taille de page hors des bornes de l’API')
    return all.slice((page - 1) * pageSize, page * pageSize)
  }
  return { fetchPage, calls }
}

test('charge plus de 50 rendez-vous, y compris les futurs placés après 120 anciens', async () => {
  const api = fakeApi(130, 120)
  const { items, truncated } = await collectPages(api.fetchPage)
  assert.equal(items.length, 130)
  assert.equal(truncated, false)
  assert.equal(items.filter((a) => a.scheduledAt >= NOW).length, 10)
  assert.deepEqual(api.calls, [
    [1, PAGE_SIZE],
    [2, PAGE_SIZE],
  ])
})

test('une seule requête quand tout tient dans une page', async () => {
  const api = fakeApi(30, 10)
  const { items, truncated } = await collectPages(api.fetchPage)
  assert.equal(items.length, 30)
  assert.equal(truncated, false)
  assert.equal(api.calls.length, 1)
})

test('s’arrête à la limite de pages et le signale', async () => {
  const api = fakeApi(1500, 1400)
  const { items, truncated } = await collectPages(api.fetchPage)
  assert.equal(api.calls.length, MAX_PAGES)
  assert.equal(items.length, MAX_PAGES * PAGE_SIZE)
  assert.equal(truncated, true)
})

test('une erreur réseau sur une page est remontée, pas une liste partielle', async () => {
  const fetchPage = async (page: number) => {
    if (page === 2) throw new Error('429')
    return Array.from({ length: PAGE_SIZE }, (_, i) => ({ id: i, scheduledAt: NOW }))
  }
  await assert.rejects(collectPages(fetchPage), /429/)
})
