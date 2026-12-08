import { isScenario, Scenario, scenarios, Summary, windowSeconds } from '../domain/session'
const prefsKey = 'first-ten.settings.v1'
const historyKey = 'first-ten.results.v1'
function read(key: string) {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') } catch { return null }
}
function write(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true } catch { return false }
}
function numberOr(n: unknown, min: number, max: number, fallback: number) {
  return typeof n === 'number' && Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback
}
const saved = read(prefsKey) ?? read('second-attempt.practice.v1') ?? {}
const savedScenario: unknown = saved.scenario
export type Material = { plan: string; script: string; useScript: boolean }
function loadMaterial(id: Scenario): Material {
  const source = saved.materials?.[id] ?? (id === 'pitch' ? saved : {})
  const script = typeof source.script === 'string' ? source.script : scenarios[id].script
  return {
    plan: typeof source.plan === 'string' ? source.plan : scenarios[id].plan,
    script,
    useScript: source.useScript === true && Boolean(script.trim()),
  }
}
const materials: Record<Scenario, Material> = {
  pitch: loadMaterial('pitch'),
  defense: loadMaterial('defense'),
  interview: loadMaterial('interview'),
}
export const prefs = {
  // An old timer applied to a single introduction. The full pitch has its own duration.
  goal: saved.timedPitch && typeof saved.goal === 'number' && Number.isSafeInteger(saved.goal) && saved.goal >= 7 ? saved.goal as number : 180,
  timedPitch: true,
  speed: numberOr(saved.speed, 60, 220, 120),
  materials,
  introSeen: saved.introSeen === true,
  scenario: isScenario(savedScenario) ? savedScenario : 'pitch' as const,
}
export function savePrefs() { return write(prefsKey, prefs) }
function validMark(n: unknown) {
  return n === null || (typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= windowSeconds)
}
const savedHistory = read(historyKey)
const raw = Array.isArray(savedHistory) ? savedHistory : savedHistory?.items
export const history: Summary[] = Array.isArray(raw) ? raw.filter(v => v &&
  Number.isFinite(v.at) && [0, 1, 2].includes(v.choice) && validMark(v.first) && validMark(v.second)).slice(0, 16) : []
const savedCount = savedHistory?.completed
export let completed = Number.isSafeInteger(savedCount) && savedCount >= history.length ? savedCount : history.length
export function remember(result: Summary) {
  completed += 1
  history.unshift(result)
  history.splice(16)
  return write(historyKey, {completed, items: history})
}

export type PitchResult = {at: number; planned: number; assembled: number; final: number; audio?: boolean}
const pitchKey = 'rich-pitch.full-results.v1'
const past = read(pitchKey)
const results = Array.isArray(past) ? past : past?.items
export const pitchHistory: PitchResult[] = Array.isArray(results) ? results.filter(r => r &&
  [r.at, r.planned, r.final].every(n => Number.isFinite(n) && n > 0) &&
  Number.isFinite(r.assembled) && r.assembled >= 0).slice(0, 32) : []
export let pitchCount: number = Number.isSafeInteger(past?.count) && past.count >= pitchHistory.length ? past.count : pitchHistory.length
export function rememberPitch(result: PitchResult) {
  const items = [result, ...pitchHistory].slice(0, 32)
  if (!write(pitchKey, {items, count: pitchCount + 1})) return false
  pitchHistory.splice(0, pitchHistory.length, ...items)
  pitchCount++
  return true
}
