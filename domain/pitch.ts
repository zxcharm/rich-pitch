import { clock } from './session'
import type { StageTake } from '../platform/audio-archive'

const topics = [
  ['Хук', 'Начни с вопроса, наблюдения или короткой истории.', '#8594AA'],
  ['Проблема', 'Покажи, кто сталкивается с проблемой и чего она ему стоит.', '#E4A04F'],
  ['Решение', 'Расскажи, что делает продукт. Приведи один пример использования.', '#709EEA'],
  ['Целевая аудитория', 'Опиши человека, которому решение особенно пригодится.', '#A58AD8'],
  ['Уникальность', 'С чем пользователь сравнит продукт? В чём твоё преимущество?', '#56AA92'],
  ['Потенциал', 'Назови результат, который уже есть, и следующий шаг.', '#80B8D4'],
  ['Призыв к действию', 'Скажи, чего ждёшь от слушателя после питча.', '#8594AA'],
]
export type Stage = {name: string; hint: string; tint: string; start: number; end: number}
export type Variants = {takes: (StageTake | undefined)[]; selected?: number}
export function schedule(total: number): Stage[] {
  // The reference 3-minute pitch and the universal percentages are distinct presets.
  const ends = total === 180 ? [15,45,85,105,135,165,180] :
    [0.1, 0.3, 0.5, 0.6, 0.75, 0.9, 1].map(f => Math.round(total * f))
  let start = 0
  return topics.map(([name,hint,tint], i) => {
    const end = Math.min(total - (topics.length - i - 1), Math.max(start + 1, ends[i]))
    const stage = {name,hint,tint,start,end}
    start = end
    return stage
  })
}
export function range(stage: Stage) { return clock(stage.start) + '–' + clock(stage.end) }
export function freshVariants(): Variants[] { return topics.map(() => ({takes: []})) }
