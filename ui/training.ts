import { clock, seconds, Take } from '../domain/session'
import { range, schedule } from '../domain/pitch'
import { rhythm, twisters } from '../domain/twisters'
import { Capture, canRecord, micMessage } from '../platform/capture'
import { Playback } from '../platform/playback'
import { action, card, color, dark, eyebrow, heading, type } from './theme'
import { wordPractice } from './words'
import { waveform } from './waveform'

const tips = [
  ['Начни с момента, который слушатель может представить.', '«До выхода на сцену две минуты. Как понять, какую часть питча сократить?»'],
  ['Покажи, чем проблема заканчивается для конкретного человека.', '«Команда долго объясняет идею, и на показ прототипа остаются секунды».'],
  ['Опиши одно действие пользователя и его результат. Если есть прототип, покажи именно этот шаг.', '«Я выбираю удачные дубли и слушаю, как семь частей звучат вместе».'],
  ['Назови первую группу пользователей и ситуацию, когда им понадобится продукт.', '«Мы начинаем с команд, которые готовят трёхминутную защиту на хакатоне».'],
  ['Назови привычную альтернативу и покажи различие на том же примере.', '«В диктофоне мы ищем нужный фрагмент вручную. Здесь у каждой темы свои дубли».'],
  ['Покажи результат, который уже можешь подтвердить. Затем назови ближайшую проверку.', '«Сейчас можно послушать собранный питч. Дальше проверим, какие этапы команды перезаписывают чаще».'],
  ['Заверши одним действием, которое слушатель может выполнить сразу.', '«Откройте приложение по QR-коду и запишите первую фразу своей защиты».'],
]

export function training(show: (...nodes: UINodeChild[]) => void, goal: number) {
  let dictation: ReturnType<typeof wordPractice> | undefined
  let capture: Capture | undefined
  let timer: ReturnType<typeof setInterval> | undefined
  let watchdog: ReturnType<typeof setTimeout> | undefined
  let selected = 0, finishing = false
  const takes = new Map<number, Take>()
  const player = new Playback()
  const playing = signal(false)
  function clearTimers() {
    if (timer !== undefined) clearInterval(timer)
    if (watchdog !== undefined) clearTimeout(watchdog)
    timer = watchdog = undefined
  }
  function close() {
    dictation?.close()
    dictation = undefined
    player.stop()
    playing.value = false
    clearTimers()
    const old = capture
    capture = undefined
    finishing = false
    old?.cancel()
  }
  function home() {
    close()
    show(heading('Тренировка'),
      card(eyebrow('ДИКЦИЯ'), type('Запиши скороговорку, послушай себя и проверь ритм.'),
        action('Скороговорки', list)),
      card(eyebrow('ВЫСТУПЛЕНИЕ'), type('От первой фразы до просьбы к аудитории.'),
        action('Советы для успешного питча', advice)),
      card(eyebrow('СЛОВАРЬ'), type('Проверь, какие слова и выражения повторяются в твоей речи.'),
        action('Разбор слов', () => { dictation = wordPractice(show, home) })))
  }
  function advice() {
    show(heading('Советы для успешного питча'), type('План на ' + clock(goal) + '. Примеры — из выступления о Rich Pitch.'),
      ...schedule(goal).map((stage,i) => card(eyebrow(range(stage)), type(stage.name,22,color.ink,700),
        type(tips[i][0]), type(tips[i][1],15,color.muted))),
      action('К тренировкам', home, 'quiet'))
  }
  function list() {
    close()
    show(heading('Скороговорки'), type('Выбери сочетание звуков для разминки.'),
      ...twisters.map((item,i) => action(item.sounds + '   ·   ' + item.name, () => { selected = i; exercise() }, 'secondary')),
      action('К тренировкам', home,'quiet'))
  }
  function exercise(issue = '') {
    close()
    const item = twisters[selected], take = takes.get(selected)
    const playbackIssue = signal('')
    const assessment = take && rhythm(take)
    show(eyebrow('СКОРОГОВОРКИ · ' + item.sounds), heading(item.name),
      dark(type(item.text,24,color.white,700)), type(item.hint),
      ...(issue ? [type(issue,14,color.rust)] : []),
      ...(take && assessment ? [card(eyebrow('РИТМ ЗАПИСИ'), type('Длительность · ' + seconds(take.duration)),
        type(assessment.usable ? 'Длинные паузы внутри фразы · ' + assessment.pauses : 'Слишком мало слышимого сигнала для оценки ритма.'),
        type(assessment.usable ? (assessment.pauses ? 'Послушай остановки дольше 0,85 секунды. Если пауза пришлась на середину слова, повтори этот переход медленнее.' : 'Фраза прозвучала без длинных остановок. Послушай запись и проверь окончания слов.') : 'Попробуй поднести телефон ближе и повторить фразу.',15,color.muted),
        action(() => playing.value ? 'Остановить' : 'Послушать запись', () => {
          if (playing.value) { player.stop(); playing.value = false; return }
          playing.value = true
          playbackIssue.value = ''
          player.start(take.file,take.duration,() => {},() => { playing.value = false },() => { playing.value = false; playbackIssue.value = 'Не удалось воспроизвести запись.' })
        },'secondary'), type(() => playbackIssue.value,14,color.rust))] : []),
      ...(canRecord() ? [action(take ? 'Записать ещё раз' : 'Записать скороговорку', () => { void record() })] :
        [type('Запись с микрофона недоступна на этом устройстве.',15,color.rust)]),
      action('Сверить слова под диктовку', () => {
        close()
        dictation = wordPractice(show, exercise, item.text)
      },'secondary'), action('К скороговоркам', list,'quiet'))
  }
  async function finish(c: Capture) {
    if (capture !== c || finishing) return
    finishing = true
    clearTimers()
    show(heading('Разбираем запись…'))
    watchdog = setTimeout(() => exercise('Телефон не вернул запись. Попробуй ещё раз.'),10000)
    try {
      const take = await c.finish()
      if (capture !== c) return
      takes.set(selected,take)
      capture = undefined
      exercise()
    } catch (e) { if (capture === c) exercise(micMessage(e)) }
  }
  async function record() {
    if (capture) return
    close()
    const c = new Capture(), wave = waveform(), elapsed = signal(0)
    capture = c
    show(heading('Подключаем микрофон'), action('Отмена', () => exercise(),'quiet'))
    watchdog = setTimeout(() => exercise('Микрофон не ответил. Проверь доступ к записи.'),35000)
    try { await c.begin(null,v => wave.live(v),() => { void finish(c) }) }
    catch (e) { if (capture === c) exercise(micMessage(e)); return }
    if (capture !== c || finishing) return
    clearTimers()
    show(eyebrow('ИДЁТ ЗАПИСЬ'), heading(twisters[selected].name),
      dark(type(twisters[selected].text,24,color.white,700),wave.image,type(() => clock(elapsed.value),26,color.orange,700)),
      action('Закончить и оценить', () => { void finish(c) }), action('Отмена', () => exercise(),'quiet'))
    timer = setInterval(() => { elapsed.value = c.elapsed() },150)
  }
  home()
  return {close, interrupt: () => {
    if (capture && !finishing) exercise('Запись прервана. Начни попытку ещё раз.')
    else if (dictation) dictation.interrupt()
    else if (playing.value) { player.stop(); playing.value = false }
  }}
}
