import { clipLength, markText, seconds, Take } from '../domain/session'
import { Playback } from '../platform/playback'
import { action, card, color, dark, eyebrow, heading, row, spread, type } from './theme'
import { waveform } from './waveform'

export function review(take: Take, index: number, player: Playback, next: () => void, redo: () => void) {
  const range = clipLength(take)
  const playing = signal(false)
  const heard = signal(false)
  const mark = signal(take.mark)
  const position = signal(0)
  const message = signal('')
  const wave = waveform()
  const draw = wave.timeline(take)
  draw(0)
  const play = () => {
    if (playing.value) { player.stop(); playing.value = false; return }
    message.value = ''
    position.value = 0
    draw(0)
    playing.value = true
    player.start(take.file, range, time => {
      position.value = time; draw(time)
    }, () => { playing.value = false; heard.value = true },
    () => { playing.value = false; message.value = 'Не удалось воспроизвести звук. Повтори прослушивание или перезапиши этот дубль.' })
  }
  function setMark(value: number | null) {
    take.mark = value
    mark.value = value
    message.value = ''
    draw(position.value)
  }
  const markButton = action('Понял, о чём речь', () => {
    if (position.value > 0 && (playing.value || heard.value)) setMark(Math.round(position.value * 10) / 10)
  }).style({display: () => playing.value && position.value > 0 ? 'flex' : 'none'})
  const missedButton = action('Пока не понял тему', () => setMark(null), 'secondary')
    .style({display: () => heard.value && !playing.value ? 'flex' : 'none'})
  return [eyebrow('ДУБЛЬ ' + index + ' ИЗ 2'), heading('Услышь начало'),
    type('Представь, что слышишь это впервые. Отметь момент, когда стало понятно, о чём пойдёт речь.', 16, color.muted),
    dark(row(eyebrow('ФРАГМЕНТ', color.mint), spread(), type(() => seconds(position.value) + ' / ' + seconds(range), 14, color.white)),
      wave.image, type('Первые ' + seconds(range) + ' из ' + seconds(take.duration) + ' записи', 13, color.faint)),
    action(() => playing.value ? 'Остановить' : heard.value ? 'Послушать снова' : 'Послушать начало', play, 'secondary'),
    markButton, action('Тема стала понятна в конце', () => setMark(range), 'secondary')
      .style({display: () => heard.value && !playing.value ? 'flex' : 'none'}), missedButton,
    type(() => message.value || (mark.value !== undefined ? 'Твоя отметка · ' + markText(mark.value)
      : heard.value ? 'Можно переслушать фрагмент и поставить отметку.' : ''), 15, color.rust),
    action(index === 1 ? 'Ко второму дублю' : 'Сравнить вступления', next).style({display: () => mark.value !== undefined ? 'flex' : 'none'}),
    action('Перезаписать этот дубль', redo, 'quiet')]
}

export function blind(takes: Take[], order: number[], heard: boolean[], player: Playback,
  choose: (winner: 0 | 1 | 2) => void) {
  const playing = signal(-1), pos = signal(0), ready = signal(heard.every(Boolean))
  const message = signal('')
  const labels = ['А', 'Б']
  const clips = order.map((takeIndex, slot) => {
    const listened = signal(heard[slot])
    const take = takes[takeIndex]
    const play = () => {
      player.stop()
      if (playing.value === slot) { playing.value = -1; return }
      playing.value = slot; pos.value = 0; message.value = ''
      player.start(take.file, clipLength(take), t => { pos.value = t }, () => {
        playing.value = -1; heard[slot] = true; listened.value = true; ready.value = heard.every(Boolean)
      }, () => { playing.value = -1; message.value = 'Воспроизведение прервалось. Попробуй послушать версию ещё раз.' })
    }
    return card(row(type('Версия ' + labels[slot], 23, color.ink, 700), spread(),
      type(() => playing.value === slot ? seconds(pos.value) : listened.value ? 'Прослушано' : '', 13, color.muted)),
      action(() => playing.value === slot ? 'Остановить' : 'Послушать ' + labels[slot], play, 'secondary'))
  })
  const votes = UIColumn(action('Выбираю А', () => choose((order[0] + 1) as 1 | 2)),
    action('Выбираю Б', () => choose((order[1] + 1) as 1 | 2)),
    action('Одинаково', () => choose(0), 'secondary')).style({gap: 8, display: () => ready.value ? 'flex' : 'none'})
  return [eyebrow('ПРОСЛУШИВАНИЕ А / Б'), heading('С чем выйдешь на сцену?'),
    type('Мы перемешали вступления. Послушай оба и выбери то, которое хочешь оставить.', 16, color.muted),
    ...clips, type(() => message.value || (ready.value ? 'После какого начала тебе больше хочется слушать дальше?' : 'Выбор откроется после двух фрагментов.'), 15, color.muted), votes]
}
