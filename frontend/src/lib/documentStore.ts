export interface PrivateDocument { id: number; businessId?: number; name: string; filename: string; propertyId?: number; tenantId?: number; contentType: string; size: number; createdAt: string; }
interface Stored extends PrivateDocument { blob: Blob; }
const memory = new Map<number, Stored>();
// Keep the original IndexedDB name so existing private demo uploads remain available.
let database: Promise<IDBDatabase> | undefined;
const db = () => {
  if (!('indexedDB' in globalThis)) return Promise.reject(new Error('Private document storage is unavailable.'));
  database ||= new Promise<IDBDatabase>((resolve, reject) => { const request = indexedDB.open('staywise-private-documents', 1); request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains('documents')) request.result.createObjectStore('documents', { keyPath: 'id' }); }; request.onsuccess = () => resolve(request.result); request.onerror = () => { database = undefined; reject(request.error); }; });
  return database;
};
const operation = async <T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>) => { const database = await db(); return new Promise<T>((resolve, reject) => { const tx = database.transaction('documents', mode); const request = fn(tx.objectStore('documents')); tx.oncomplete = () => resolve(request.result); tx.onerror = () => reject(tx.error || request.error); tx.onabort = () => reject(tx.error || new Error('Document transaction aborted.')); }); };
export const demoDocuments = {
  list: async (businessId: number): Promise<PrivateDocument[]> => { const merged = new Map<number, Stored>(); try { const values = await operation<Stored[]>('readonly', s => s.getAll()); values.forEach(d => merged.set(d.id, d)); } catch { /* In-memory demo remains usable if IndexedDB is unavailable. */ } memory.forEach(d => merged.set(d.id, d)); return [...merged.values()].filter(d => d.businessId === businessId).sort((a, b) => b.id - a.id).map(({ blob: _blob, ...data }) => data); },
  upload: async (data: PrivateDocument, file: File): Promise<PrivateDocument> => { const value = { ...data, blob: file }; memory.set(data.id, value); try { await operation('readwrite', s => s.put(value)); } catch { /* The in-memory fallback remains usable for this demo session. */ } return data; },
  get: async (id: number, businessId: number): Promise<Blob> => { try { const d = await operation<Stored | undefined>('readonly', s => s.get(id)); if (d?.businessId === businessId) return d.blob; } catch { /* fall back to in-memory demo data */ } const d = memory.get(id); if (!d || d.businessId !== businessId) throw new Error('Document not found.'); return d.blob; },
  remove: async (id: number, businessId: number) => { const fallback = memory.get(id); if (fallback?.businessId === businessId) memory.delete(id); try { const d = await operation<Stored | undefined>('readonly', s => s.get(id)); if (d?.businessId === businessId) await operation('readwrite', s => s.delete(id)); else if (!fallback || fallback.businessId !== businessId) throw new Error('Document not found.'); } catch (e) { if (e instanceof Error && e.message === 'Document not found.') throw e; } },
};
export const documentType = async (file: File): Promise<string> => {
  if (!file.size) throw new Error('Select a non-empty document.');
  if (file.size > 10 * 1024 * 1024) throw new Error('Document exceeds the 10 MB limit.');
  const bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer()); const ext = file.name.split('.').pop()?.toLowerCase();
  if (bytes[0] === 37 && bytes[1] === 80 && bytes[2] === 68 && bytes[3] === 70 && bytes[4] === 45 && ext === 'pdf') return 'application/pdf';
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 && ['jpg', 'jpeg'].includes(ext || '')) return 'image/jpeg';
  if (bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71 && bytes[4] === 13 && bytes[5] === 10 && bytes[6] === 26 && bytes[7] === 10 && ext === 'png') return 'image/png';
  throw new Error('Only PDF, JPG and PNG files with matching contents are supported.');
};
