import { prefs, savePrefs } from '../platform/storage'
import { parseDuration, Scenario, scenarios } from '../domain/session'
import { action, card, color, eyebrow, heading, row, type } from './theme'
function area(value: string, placeholder: string, height: number) {
  const field = UITextArea().style({p: 12, height, fontSize: 16, color: color.ink, bgColor: color.paper, borderRadius: 12, placeholder})
  field.value = value
  return field
}
function numberField(value: number) {
  const field = UIInput().style({type: 'number', height: 46, px: 12, fontSize: 18, bgColor: color.paper, color: color.ink, borderRadius: 12})
  field.value = String(value)
  return field
}
export function preparation(scenario: Scenario, home: () => void) {
  const material = prefs.materials[scenario]
  const initial = prefs.goal ?? 180
  const minutes = numberField(Math.floor(initial / 60))
  const seconds = numberField(initial % 60)
  const speed = numberField(prefs.speed)
  const plan = area(material.plan, 'Запиши опорные мысли по одной на строку', 104)
  const script = area(material.script, 'Введи текст выступления', 150)
  const use = signal(material.useScript)
  const warning = signal('')
  const timeColumn = (label: string, field: UIInput) =>
    UIColumn(type(label, 14, color.muted), field).style({gap: 5, flexBasis: 0, flexGrow: 1})
  return [heading('Подготовка'), type('План и суфлёр · ' + scenarios[scenario].label, 16, color.muted),
    card(eyebrow('ДЛИТЕЛЬНОСТЬ ПИТЧА'),
      row(timeColumn('Минуты', minutes), timeColumn('Секунды', seconds)),
      type('По умолчанию — 3 минуты. При изменении времени пересчитаются все семь этапов. Готовые записи сохранят свою длительность.', 14, color.muted)),
    card(eyebrow('ПЛАН'), plan),
    card(eyebrow('СУФЛЁР'), script, action(() => use.value ? 'Суфлёр включён' : 'Суфлёр выключен', () => { use.value = !use.value }, 'secondary'),
      type('Скорость прокрутки, слов в минуту', 14, color.muted), speed),
    type(() => warning.value, 14, color.rust),
    action('Сохранить и вернуться', () => {
      const goal = parseDuration(minutes.value.trim(), seconds.value.trim())
      const s = speed.value.trim()
      if (goal === undefined || goal < 7) { warning.value = 'Нужно хотя бы по секунде на каждый из семи этапов. В поле секунд введи число от 0 до 59.'; return }
      if (!/^\d+$/.test(s) || +s < 60 || +s > 220) { warning.value = 'Выбери скорость от 60 до 220 слов в минуту.'; return }
      if (use.value && !script.value.trim()) { warning.value = 'Добавь текст для суфлёра или выключи его.'; return }
      prefs.goal = goal
      prefs.speed = +s
      prefs.materials[scenario] = {plan: plan.value.trim(), script: script.value.trim(), useScript: use.value}
      minutes.blur(); seconds.blur(); speed.blur(); plan.blur(); script.blur()
      if (savePrefs()) home()
      else warning.value = 'Настройки действуют в этом сеансе. Для сохранения проверь свободное место.'
    })]
}
export function prompter(script: string, speed: number) {
  const words = Math.max(1, script.trim().split(/\s+/).length)
  const view = UIScrollable(type(script, 22).style({lineHeight: 32}), UIBox().style({height: 80})).style({height: 142})
  return { node: card(eyebrow('СУФЛЁР'), view), tick: (time: number) => {
    view.scrollTo(Math.min(1, Math.max(0, time - 1) * speed / (words * 60)) * view.scrollMax, false)
  }}
}
