import { clock, Take } from '../domain/session'
import { Stage, range } from '../domain/pitch'
import { Capture, canRecord, micMessage } from '../platform/capture'
import { prefs } from '../platform/storage'
import { action, card, color, dark, eyebrow, heading, row, spread, type } from './theme'
import { waveform } from './waveform'
import { prompter } from './preparation'

export class Recording {
  private capture?: Capture
  private recording = false
  private saving = false
  private tick?: ReturnType<typeof setInterval>
  private watchdog?: ReturnType<typeof setTimeout>
  constructor(private show: (...children: UINodeChild[]) => void,
    private saved: (take: Take) => void, private exit: (reason: string) => void) {}
  private clearTimers() {
    if (this.tick !== undefined) clearInterval(this.tick)
    if (this.watchdog !== undefined) clearTimeout(this.watchdog)
  }
  cancel(reason = '') {
    const c = this.capture
    this.capture = undefined
    this.clearTimers()
    c?.cancel()
    this.exit(reason)
  }
  interrupted() {
    if (this.recording && !this.saving) void this.finish()
  }
  private async finish() {
    const c = this.capture
    if (!c || this.saving) return
    this.saving = true
    this.clearTimers()
    this.show(heading('Сохраняем дубль…'))
    this.watchdog = setTimeout(() => this.cancel('Телефон не вернул запись. Попробуй записать дубль ещё раз.'), 9000)
    try {
      const take = await c.finish()
      if (this.capture !== c) return
      this.clearTimers()
      this.capture = undefined
      this.saved(take)
    } catch {
      if (this.capture === c) this.cancel('Не удалось сохранить звук. Запиши дубль ещё раз.')
    }
  }
  async start(slot: number, stages: Stage[], index?: number) {
    const stage = index === undefined ? undefined : stages[index]
    const goal = stage ? stage.end - stage.start : null
    if (!canRecord()) { this.exit('Для записи открой проект в мобильном приложении le.codes и разреши микрофон.'); return }
    const c = new Capture()
    this.capture = c
    const wave = waveform()
    const time = signal(0), gotLevel = signal(false)
    this.show(heading('Подключаем микрофон'), type('При первом запуске телефон запросит доступ к записи.'), action('Отмена', () => this.cancel(), 'secondary'))
    this.watchdog = setTimeout(() => this.cancel('Микрофон не ответил. Проверь разрешение и попробуй снова.'), 35000)
    try {
      await c.begin(goal, v => { gotLevel.value = true; wave.live(v) }, () => { void this.finish() })
    } catch(e) {
      if (this.capture === c) this.cancel(micMessage(e))
      return
    }
    if (this.capture !== c || this.saving) return
    this.clearTimers()
    this.recording = true
    const material = prefs.materials.pitch
    const script = !stage && material.useScript && material.script ? prompter(material.script, prefs.speed) : undefined
    const active = () => stages.find(s => time.value < s.end) ?? stages[stages.length - 1]
    this.show(eyebrow(stage ? 'ВАРИАНТ ' + (slot + 1) + ' · ' + range(stage) : 'ФИНАЛЬНЫЙ ДУБЛЬ'), heading(stage?.name ?? 'Питч целиком'),
      dark(row(eyebrow('●  ИДЁТ ЗАПИСЬ', color.orange), spread(), type(goal === null ? 'План ' + clock(stages[6].end) : 'до ' + clock(goal), 15, color.white)),
        type(() => clock(time.value), 52, color.white, 800), wave.image,
        type(() => gotLevel.value ? 'Громкость микрофона' : 'Ожидаем уровень микрофона…', 13, color.faint)),
      action('Закончить дубль', () => { void this.finish() }),
      ...(stage ? [type(stage.hint)] : [card(eyebrow('СЕЙЧАС ПО ПЛАНУ'),
        type(() => time.value >= stages[6].end ? 'Плановое время вышло' : active().name + ' · ' + range(active()), 20, color.ink, 700),
        ...stages.map(s => type(range(s) + '   ' + s.name, 14).style({color: () => active() === s ? color.rust : color.muted})))]),
      ...(script ? [script.node] : []),
      ...(!stage && material.plan ? [card(eyebrow('МОИ ЗАМЕТКИ'), type(material.plan, 16))] : []),
      action('Отменить запись', () => this.cancel(), 'quiet'))
    this.tick = setInterval(() => {
      const t = c.elapsed()
      time.value = goal === null ? t : Math.min(t, goal)
      script?.tick(t)
      if (goal !== null && t >= goal) void this.finish()
    }, 80)
  }
}
