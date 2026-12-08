import { Take } from '../domain/session'

export type Clip = {data: string; mime: string; duration: number}
export type PitchAudio = {final?: Clip; parts: Clip[]}
export type StageTake = Take | Clip
export function clipOf(take: StageTake) { return 'data' in take ? take : pack(take) }
export function playable(take: StageTake) {
  return {duration: take.duration, file: 'data' in take ? 'data:' + take.mime + ';base64,' + take.data : take.file}
}
export type StageDraft = {takes: (Clip | null)[]; selected?: number}
type StoredAudio = PitchAudio | StageDraft
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const cache = new WeakMap<Take, Clip>()
declare const _creatorFetch: {toBytes(id: number): Uint8Array}

function encode(bytes: Uint8Array) {
  const blocks: string[] = []
  let block = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const bits = (bytes[i] << 16) | ((bytes[i+1] || 0) << 8) | (bytes[i+2] || 0)
    block += alphabet[bits >>> 18] + alphabet[(bits >>> 12) & 63] +
      (i+1 < bytes.length ? alphabet[(bits >>> 6) & 63] : '=') +
      (i+2 < bytes.length ? alphabet[bits & 63] : '=')
    if (block.length >= 16384) { blocks.push(block); block = '' }
  }
  return blocks.join('') + block
}

export function unpack(base64: string) {
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0
  const bytes = new Uint8Array(base64.length / 4 * 3 - padding)
  let pos = 0
  for (let i = 0; i < base64.length; i += 4) {
    const bits = (alphabet.indexOf(base64[i]) << 18) | (alphabet.indexOf(base64[i+1]) << 12) |
      (Math.max(0, alphabet.indexOf(base64[i+2])) << 6) | Math.max(0, alphabet.indexOf(base64[i+3]))
    bytes[pos++] = bits >>> 16
    if (pos < bytes.length) bytes[pos++] = bits >>> 8
    if (pos < bytes.length) bytes[pos++] = bits
  }
  return bytes
}

export function pack(take: Take): Clip {
  const cached = cache.get(take)
  if (cached) return cached
  // Recorder files use the same host buffer as a FetchResponse.
  const file = take.file as File & {_id?: number; _h?: {id: number}}
  const id = file._h?.id ?? file._id
  if (id === undefined) throw new Error('Missing recording handle')
  const bytes = _creatorFetch.toBytes(id)
  if (!bytes?.length) throw new Error('Empty recording')
  const mime = take.mimeType?.split(';')[0] || (bytes[0] === 0x1a ? 'audio/webm' : 'audio/mp4')
  const clip = {data: encode(bytes), mime, duration: take.duration}
  cache.set(take, clip)
  return clip
}

// Native hosts expose SDK storage; the web keeps large recordings in IndexedDB.
interface Request<T> { result: T; onsuccess: (() => void) | null; onerror: (() => void) | null }
interface Database {
  createObjectStore(name: string): unknown
  transaction(name: string, mode: string): {
    objectStore(name: string): {
      get(key: number): Request<StoredAudio | undefined>
      put(value: StoredAudio, key: number): unknown
      delete(key: number): unknown
    }
    oncomplete: (() => void) | null
    onabort: (() => void) | null
    onerror: (() => void) | null
  }
}
declare const indexedDB: {open(name: string, version: number): Request<Database> & {onupgradeneeded: (() => void) | null}}
let opening: Promise<Database> | undefined
function database() {
  if (!opening) opening = new Promise<Database>((resolve, reject) => {
    const req = indexedDB.open('rich-pitch-audio-v1', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('recordings')
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(new Error('Audio storage unavailable'))
  }).catch(e => { opening = undefined; throw e })
  return opening
}
function key(at: number) { return 'rich-pitch.audio.' + at }
function path(at: number) { return 'rich-pitch/audio/' + at + '.json' }
export async function saveAudio(at: number, audio: StoredAudio) {
  if (typeof indexedDB !== 'undefined') {
    const db = await database()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('recordings', 'readwrite')
      tx.oncomplete = resolve
      tx.onabort = tx.onerror = () => reject(new Error('Audio storage full'))
      tx.objectStore('recordings').put(audio, at)
    })
  } else if (typeof files !== 'undefined' && files.supported) await files.write(path(at), JSON.stringify(audio))
  else localStorage.setItem(key(at), JSON.stringify(audio))
}
async function readAudio(at: number): Promise<StoredAudio | undefined> {
  if (typeof indexedDB !== 'undefined') {
    const db = await database()
    return new Promise((resolve, reject) => {
      const req = db.transaction('recordings', 'readonly').objectStore('recordings').get(at)
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(new Error('Audio storage unavailable'))
    })
  }
  const json = typeof files !== 'undefined' && files.supported ? await files.readText(path(at)) : localStorage.getItem(key(at))
  return json ? JSON.parse(json) : undefined
}
export async function loadAudio(at: number) {
  const value = await readAudio(at)
  return value && 'parts' in value ? value : undefined
}
export async function loadStage(at: number) {
  const value = await readAudio(at)
  return value && 'takes' in value ? value : undefined
}
export async function removeAudio(at: number) {
  if (typeof indexedDB !== 'undefined') {
    const db = await database()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('recordings', 'readwrite')
      tx.oncomplete = resolve
      tx.onabort = tx.onerror = () => reject(new Error('Audio storage unavailable'))
      tx.objectStore('recordings').delete(at)
    })
  } else if (typeof files !== 'undefined' && files.supported) await files.rm(path(at))
  else localStorage.removeItem(key(at))
}
