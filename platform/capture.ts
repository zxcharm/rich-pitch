import { Take } from '../domain/session'
export function canRecord() {
  return typeof AudioRecorder !== 'undefined' && !!(AudioRecorder.supported || (AudioRecorder as unknown as {isSupported?: boolean}).isSupported)
}
export function micMessage(e: unknown) {
  const message = String((e as {message?: string})?.message || e)
  if (/denied|permission|allowed/i.test(message)) return 'Разреши доступ к микрофону в настройках телефона, затем попробуй снова.'
  if (/busy|occupied/i.test(message)) return 'Микрофон занят. Заверши звонок или другую запись и попробуй снова.'
  return 'Запись прервалась. Проверь микрофон и попробуй ещё раз.'
}
export class Capture {
  private recorder = new AudioRecorder()
  private samples: Take['samples'] = []
  private startTime = 0
  private active = true
  async begin(limit: number | null, onLevel: (v: number) => void, onEnded: () => void) {
    this.recorder.addEventListener('level', level => {
      if (!this.active || !Number.isFinite(level)) return
      const value = Math.min(1, Math.max(0, level))
      if (!this.startTime) this.startTime = Date.now()
      this.samples.push({ at: (Date.now() - this.startTime) / 1000, level: value })
      onLevel(value)
    })
    this.recorder.addEventListener('ended', () => { if (this.active) onEnded() })
    const limitMs = limit === null ? 0 : limit * 1000
    // For longer timers the app clock avoids overflowing native millisecond fields.
    await this.recorder.start({ file: true, rate: 16,
      ...(limitMs > 0 && limitMs <= 2147483647 ? { maxDuration: limitMs } : {}) })
    if (!this.active) { if (this.recorder.state === 'recording') this.recorder.cancel(); return }
    if (!this.startTime) this.startTime = Date.now()
  }
  elapsed() { return this.startTime ? Math.max(0, (Date.now() - this.startTime) / 1000) : 0 }
  async finish(): Promise<Take> {
    this.active = false
    const {file, duration, mimeType} = await this.recorder.stop()
    if (!file || !Number.isFinite(duration) || duration <= 0) throw new Error('empty')
    return {file, duration, mimeType, samples: this.samples}
  }
  cancel() { this.active = false; this.recorder.cancel() }
}
