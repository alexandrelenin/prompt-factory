const STORAGE_PREFIX = 'pf_'

export function getCollection(key) {
  try {
    const data = localStorage.getItem(STORAGE_PREFIX + key)
    return data ? JSON.parse(data) : []
  } catch {
    return []
  }
}

export function setCollection(key, data) {
  localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(data))
}

export function getById(key, id) {
  const collection = getCollection(key)
  return collection.find(item => item.id === id)
}

export function addItem(key, item) {
  const collection = getCollection(key)
  collection.push(item)
  setCollection(key, collection)
  return item
}

export function updateItem(key, id, updates) {
  const collection = getCollection(key)
  const index = collection.findIndex(item => item.id === id)
  if (index === -1) return null
  collection[index] = { ...collection[index], ...updates }
  setCollection(key, collection)
  return collection[index]
}

export function deleteItem(key, id) {
  const collection = getCollection(key)
  const filtered = collection.filter(item => item.id !== id)
  setCollection(key, filtered)
}

export function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 9)
}

export function isSeeded() {
  return localStorage.getItem(STORAGE_PREFIX + 'seeded') === 'true'
}

export function markSeeded() {
  localStorage.setItem(STORAGE_PREFIX + 'seeded', 'true')
}
