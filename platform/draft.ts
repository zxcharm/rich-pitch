import { freshVariants, Variants } from '../domain/pitch'
import { clipOf, loadStage, removeAudio, saveAudio } from './audio-archive'

// Immutable generation + per-stage slots. Reset switches generations before cleanup.
const key = 'rich-pitch.draft-generation.v1'
let generation = 1
function slot(index: number) { return -(generation * 8 + index) }
export async function restoreDraft() {
  const stored = Number(localStorage.getItem(key))
  generation = Number.isSafeInteger(stored) && stored > 0 ? stored : 1
  const variants = freshVariants()
  await Promise.all(variants.map(async (v, i) => {
    const draft = await loadStage(slot(i))
    if (!draft || !Array.isArray(draft.takes)) return
    v.takes = draft.takes.slice(0,2).map(t => t && typeof t.data === 'string' && t.data.length &&
      typeof t.mime === 'string' && Number.isFinite(t.duration) && t.duration > 0 ? t : undefined)
    if ((draft.selected === 0 || draft.selected === 1) && v.takes[draft.selected]) v.selected = draft.selected
  }))
  return variants
}
export function saveStage(index: number, stage: Variants) {
  return saveAudio(slot(index), {takes: [0,1].map(i => stage.takes[i] ? clipOf(stage.takes[i]!) : null),
    selected: stage.selected})
}
export function clearDraft() {
  const oldSlots = freshVariants().map((_,i) => slot(i))
  const next = Date.now()
  localStorage.setItem(key, String(next))
  generation = next
  for (const id of oldSlots) void removeAudio(id).catch(() => {})
}
