const db = new Promise((resolve, reject) => {
  const request = indexedDB.open('pdd-40', 1)
  request.onupgradeneeded = () => request.result.createObjectStore('state')
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})
export async function loadState() {
  const connection = await db
  return new Promise((resolve, reject) => {
    const request = connection.transaction('state').objectStore('state').get('profile')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}
export async function storeState(state) {
  const snapshot = structuredClone(state)
  const connection = await db
  return new Promise((resolve, reject) => {
    const tx = connection.transaction('state', 'readwrite')
    tx.objectStore('state').put(snapshot, 'profile')
    tx.oncomplete = resolve
    tx.onabort = () => reject(tx.error)
  })
}