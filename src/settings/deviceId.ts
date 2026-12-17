const STORAGE_KEY = 'notehelper-device-id'

// Chromium can batch localStorage writes longer than the first migration to
// data.json. Commit the new ID to this profile before recording device settings.
// A read/write transaction also serializes simultaneous first opens of two vaults.
function getOrCreateProfileId(candidate: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const open = window.indexedDB.open(STORAGE_KEY, 1)
    let expired = false
    const timeout = window.setTimeout(() => {
      expired = true
      resolve(candidate)
    }, 1500)
    const fail = (error: unknown) => {
      window.clearTimeout(timeout)
      reject(error instanceof Error ? error : new Error('IndexedDB device ID unavailable'))
    }
    open.onupgradeneeded = () => open.result.createObjectStore('identity')
    open.onerror = () => fail(open.error)
    open.onsuccess = () => {
      const db = open.result
      if (expired) { db.close(); return }
      let id = candidate
      try {
        const tx = db.transaction('identity', 'readwrite')
        const store = tx.objectStore('identity')
        const read = store.get('id')
        read.onsuccess = () => {
          if (typeof read.result === 'string' && /^(desktop|mobile)-[a-z0-9]+-[a-z0-9]+$/.test(read.result)) {
            id = read.result
          } else store.put(id, 'id')
        }
        tx.oncomplete = () => { window.clearTimeout(timeout); resolve(id) }
        tx.onabort = () => fail(tx.error)
      } catch (error) {
        fail(error)
      } finally {
        db.close() // active transactions finish before close
      }
    }
  })
}

export async function loadDeviceId(mobile: boolean): Promise<string> {
  // Keep existing installations and rollbacks on the same localStorage ID.
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    if (stored) return stored
  } catch { /* storage access may be restricted */ }
  const platform = mobile ? 'mobile' : 'desktop'
  let id = `${platform}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
  try { id = await getOrCreateProfileId(id) } catch { /* localStorage-only host */ }
  try { window.localStorage.setItem(STORAGE_KEY, id) } catch { /* still stable for this session */ }
  return id
}
