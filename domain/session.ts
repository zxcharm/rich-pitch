export const windowSeconds = 10
export type Mark = number | null
export type Take = {
  file: File
  mimeType?: string
  duration: number
  samples: { at: number; level: number }[]
  mark?: Mark
}
export type Choice = 0 | 1 | 2
export const scenarios = {
  pitch: {
    label: 'Питч',
    task: 'Представь свой проект. Какую проблему он решает и для кого?',
    plan: 'Кто сталкивается с проблемой?\nКак работает решение?\nЧто пользователь получит?',
    script: 'Сколько раз ты переписывал целое выступление из-за одной неудачной фразы? Rich Pitch помогает собрать питч по частям. Команда репетирует семь этапов, выбирает лучшие дубли и слышит всю речь подряд. Попробуй начать с хука своего проекта.',
    start: 'Начни с «Мы помогаем [кому] сделать [что]». Затем опиши проблему одним предложением.',
    example: 'Назови конкретную ситуацию, в которой человеку пригодится твой проект.',
  },
  defense: {
    label: 'Защита',
    task: 'Помоги комиссии понять, какой вопрос ты исследовал и почему он важен.',
    plan: 'Что мы проверяли?\nКак мы это проверили?\nКакой вывод следует из результатов?',
    script: 'Мы проверили, помогает ли схема быстрее разобраться в инструкции. Одной группе дали только текст, другой — текст со схемой. Во второй группе участники чаще выполняли задание с первого раза.',
    start: 'Начни с исследовательского вопроса: «Мы хотели выяснить, влияет ли [что] на [что]».',
    example: 'Добавь, почему стоило проверить этот вопрос.',
  },
  interview: {
    label: 'Собеседование',
    task: 'Представься и скажи, какой твой навык пригодится на этой позиции.',
    plan: 'Какой мой навык нужен на этой позиции?\nГде я его применил?\nЧто получилось?',
    script: 'Я умею объяснять сложные вещи простым языком. В волонтёрском проекте я написала короткую инструкцию для новичков и проверила её на первой смене. После этого новые участники могли начать работу без отдельного инструктажа.',
    start: 'Назови подходящий навык и сразу скажи, где ты его применил.',
    example: 'Добавь один проверяемый результат из своего опыта.',
  },
} as const
export type Scenario = keyof typeof scenarios
export function isScenario(value: unknown): value is Scenario {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(scenarios, value)
}
export type Summary = { at: number; first: Mark; second: Mark; choice: Choice; scenario?: Scenario; focus?: 'opening' }
export const milestones = [
  { target: 1, label: 'Первая репетиция' },
  { target: 3, label: 'Три репетиции' },
  { target: 7, label: 'Семь репетиций' },
]
export function seconds(n: number) {
  return n.toFixed(1).replace('.', ',') + ' с'
}
export function clock(n: number) {
  const s = Math.max(0, Math.floor(n))
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
}
export function parseDuration(minutes: string, seconds: string): number | undefined {
  if (!/^\d*$/.test(minutes) || !/^\d*$/.test(seconds) || Number(seconds) > 59) return
  const duration = Number(minutes) * 60 + Number(seconds)
  if (Number.isSafeInteger(duration) && duration > 0) return duration
}
export function markText(mark: Mark) {
  return mark === null ? 'Не отмечено' : seconds(mark)
}
export function promptFor(mark: Mark, scenario: Scenario) {
  const exercise = scenarios[scenario]
  if (mark === null) return 'Дай слушателю ориентир в первой фразе. ' + exercise.start
  return 'Сохрани фразу, которая помогла понять, о чём речь. ' + exercise.example
}
export function insight(first: Mark, second: Mark) {
  if (first === null && second === null) return 'Попробуй заранее назвать тему или задать вопрос, ответ на который прозвучит дальше.'
  if (second === null) return 'В первом отрывке ты понял, о чём пойдёт речь, на ' + seconds(first!) + '. Во втором отметки нет.'
  if (first === null) return 'Во втором отрывке ты понял, о чём пойдёт речь, на ' + seconds(second) + '.'
  const diff = Math.round((first - second) * 10) / 10
  if (Math.abs(diff) < 0.5) return 'В обоих отрывках тема стала понятна примерно в один момент. Ориентируйся на формулировку, которая тебе ближе.'
  return 'Во втором отрывке тема стала понятна на ' + seconds(Math.abs(diff)) + (diff > 0 ? ' раньше.' : ' позже.')
}
export function choiceText(choice: Choice) {
  return choice === 0 ? 'Оба звучат одинаково' : choice === 1 ? 'Первый дубль' : 'Второй дубль'
}
export function clipLength(take: Take) { return Math.min(windowSeconds, take.duration) }
