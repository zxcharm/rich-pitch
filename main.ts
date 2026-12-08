import { Take, clock, seconds, choiceText, milestones } from './domain/session'
import { freshVariants, schedule, range } from './domain/pitch'
import { Playback } from './platform/playback'
import { completed, history, pitchCount, pitchHistory, PitchResult, prefs, rememberPitch, savePrefs } from './platform/storage'
import { clipOf, loadAudio, pack, PitchAudio, playable, removeAudio, saveAudio } from './platform/audio-archive'
import { clearDraft, restoreDraft, saveStage } from './platform/draft'
import { pitchPlayer } from './ui/pitch-player'
import { action, card, color, dark, eyebrow, heading, row, spread, type } from './ui/theme'
import { preparation } from './ui/preparation'
import { Recording } from './ui/recording'
import { training } from './ui/training'
import { onboarding } from './ui/onboarding'

type Tab = 'studio' | 'prep' | 'words' | 'history'
const page = UIColumn().style({width: '100%', maxWidth: 510, alignSelf: 'center', gap: 14})
const scroll = UIScrollable(page).style({flexGrow: 1, px: 18, py: 12})
const current = signal<Tab>('studio')
const busy = signal(false)
const showIntro = signal(!prefs.introSeen)
const player = new Playback()
const playing = signal('')
const transport = signal('')
let recording: Recording | undefined
let words: ReturnType<typeof training> | undefined
let variants = freshVariants()
let finalTake: Take | undefined
let finalId = Date.now()
let opened: PitchResult | undefined
let archivedAudio: PitchAudio | undefined
let stageIndex: number | undefined
let notice = ''
let finalScreen = false
let exportOpen = false
let editingResult = false
const total = () => prefs.goal && prefs.goal >= 7 ? prefs.goal : 180
const plan = () => schedule(total())
function show(...nodes: UINodeChild[]) {
  page.setContent(nodes)
  scroll.scrollTo(0, false)
}
function stopAudio() {
  player.stop()
  playing.value = ''
  transport.value = ''
}
function select(tab: Tab) {
  if (busy.value) return
  stopAudio()
  words?.close()
  words = undefined
  current.value = tab
  opened = undefined
  archivedAudio = undefined
  stageIndex = undefined
  finalScreen = false
  exportOpen = false
  editingResult = false
  notice = ''
  render()
}
function showLesson(index: number) {
  showIntro.value = true
  show(...onboarding(index, showLesson, () => {
    showIntro.value = false
    prefs.introSeen = true
    savePrefs()
    render()
  }))
}
function selectedTakes() {
  return variants.flatMap(v => v.selected === undefined ? [] : v.takes[v.selected] ? [v.takes[v.selected]!] : [])
}
function snapshot(): PitchAudio {
  const takes = selectedTakes()
  return {final: finalTake && pack(finalTake), parts: takes.length === 7 ? takes.map(clipOf) : []}
}
async function persistStage(index: number) {
  busy.value = true
  show(heading('Сохраняем черновик…'))
  try { await saveStage(index, variants[index]) }
  catch { notice = 'Не удалось сохранить черновик на устройстве. Дубль доступен до закрытия приложения.' }
  busy.value = false
  render()
}
function showResult() {
  stopAudio()
  stageIndex = undefined
  editingResult = false
  finalScreen = true
  exportOpen = false
  notice = ''
  render()
}
function confirmNewPitch() {
  stopAudio()
  show(heading('Начать новый питч?'), type('Дубли текущего черновика будут удалены. Сохранённые финалы останутся в истории.'),
    action('Начать новый', () => {
      try { clearDraft() } catch { notice = 'Не удалось очистить черновик на устройстве.'; render(); return }
      variants = freshVariants()
      finalTake = undefined
      finalId = Date.now()
      select('studio')
    }), action('Отмена', render, 'secondary'))
}
async function finishPitch(take: Take) {
  finalTake = take
  finalScreen = true
  finalId = Math.max(Date.now(), finalId + 1, (pitchHistory[0]?.at ?? 0) + 1)
  const takes = selectedTakes()
  const result: PitchResult = {at: finalId, planned: total(), final: take.duration,
    assembled: takes.length === 7 ? takes.reduce((sum, t) => sum + t.duration, 0) : 0}
  const evicted = pitchHistory[31]
  try {
    await saveAudio(finalId, snapshot())
    result.audio = true
  } catch {
    notice = 'Звук не сохранился в истории. Скачай запись с этого экрана.'
  }
  if (!rememberPitch(result)) {
    if (result.audio) void removeAudio(finalId).catch(() => {})
    notice = 'Не удалось сохранить историю. Скачай запись с этого экрана.'
  } else if (evicted?.audio) void removeAudio(evicted.at).catch(() => {})
  busy.value = false
  render()
}
function playback(label: string, clips: {file: File | string; duration: number}[], names: string[]) {
  const toggle = () => {
    if (playing.value === label) { stopAudio(); return }
    stopAudio()
    playing.value = label
    let elapsed = 0
    const next = (index: number) => {
      const clip = clips[index]
      if (!clip) { stopAudio(); transport.value = 'Прослушано'; return }
      transport.value = names[index]
      player.start(clip.file, clip.duration, t => { transport.value = names[index] + ' · ' + clock(elapsed + t) }, () => {
        elapsed += clip.duration
        next(index + 1)
      }, () => { stopAudio(); transport.value = 'Не удалось воспроизвести запись. Попробуй ещё раз.' })
    }
    next(0)
  }
  return action(() => playing.value === label ? 'Остановить' : label, toggle, 'secondary')
}
function openStage(i: number) {
  stopAudio()
  stageIndex = i
  finalScreen = false
  notice = ''
  render()
}
function record(slot: number, index?: number) {
  if (recording) return
  stopAudio()
  busy.value = true
  notice = ''
  recording = new Recording(show, take => {
    recording = undefined
    if (index === undefined) {
      void finishPitch(take)
      return
    }
    variants[index].takes[slot] = take
    void persistStage(index)
  }, reason => {
    recording = undefined
    busy.value = false
    notice = reason
    render()
  })
  void recording.start(slot, plan(), index)
}
function overview() {
  const stages = plan()
  const ready = selectedTakes().length
  const started = variants.some(v => v.takes.some(Boolean))
  const next = variants.findIndex(v => v.selected === undefined)
  const help = UIButton(type('?', 24, color.ink, 800)).style({
    width: 44, height: 44, borderRadius: 12, bgColor: color.white, border: '1px solid ' + color.line,
    alignItems: 'center', justifyContent: 'center', $pressed: {opacity: 0.8},
  }).onClick(() => showLesson(0))
  const editDuration = UIButton(type('Изменить длительность', 14, color.orange, 700)).style({
    minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center', $pressed: {opacity: 0.8},
  }).onClick(() => select('prep'))
  show(row(heading('Мой питч'), spread(), help),
    dark(UIColumn(row(type(clock(total()), 34, color.orange, 800), spread(), type(ready + ' / 7 выбрано', 14, color.white)), editDuration),
      UIRow(stages.map(s => UIBox().style({flexGrow: s.end-s.start, flexBasis: 0, height: 8, borderRadius: 3, bgColor: s.tint}))).style({gap: 3}),
      type('Выступи целиком с таймкодами или отрепетируй каждую тему отдельно.', 16, color.white)),
    ...(ready === 7 ? [action('Открыть результат', showResult)] : [
      action(started ? 'Продолжить репетицию · ' + stages[next].name : 'Начать с хука', () => openStage(next))]),
    action('Записать финальный питч', () => record(0), 'secondary'),
    ...(notice ? [type(notice,14,color.rust)] : []),
    ...(ready < 7 && finalTake ? [action('Открыть результат', showResult, 'secondary')] : []),
    eyebrow('РЕПЕТИЦИЯ ПО ЭТАПАМ'),
    ...stages.map((s,i) => action(range(s) + '   ' + s.name + (variants[i].selected === undefined ? '' : '   ✓'), () => openStage(i), 'secondary')),
    ...(started || finalTake ? [action('Новый питч', confirmNewPitch, 'quiet')] : []))
}
function stagePage(i: number) {
  const s = plan()[i], v = variants[i]
  const choose = (slot: number) => {
    stopAudio()
    v.selected = slot
    notice = 'В сборке · Дубль ' + (slot + 1)
    void persistStage(i)
  }
  function compare() {
    stopAudio()
    const first = Math.random() < 0.5 ? 0 : 1
    const order = [first, 1-first]
    show(eyebrow(s.name.toUpperCase()), heading('Сравнение на слух'),
      type('Послушай обе версии. Какая яснее доносит мысль? После выбора откроется номер дубля.'),
      ...order.map((slot,n) => {
        const name = n === 0 ? 'А' : 'Б'
        return card(eyebrow('ВЕРСИЯ ' + name),
          playback('Послушать ' + name, [playable(v.takes[slot]!)], ['Версия ' + name]),
          action('В сборку · ' + name, () => choose(slot)))
      }), type(() => transport.value,14,color.muted),
      action('Назад к дублям', () => { stopAudio(); render() }, 'quiet'))
  }
  const slots = [0,1].map(slot => {
    const t = v.takes[slot], label = 'Дубль ' + (slot + 1)
    return card(eyebrow(label.toUpperCase() + (slot === v.selected ? ' · В СБОРКЕ' : '')),
      ...(t ? [type(seconds(t.duration) + ' из ' + (s.end-s.start) + ' с'),
        playback('Послушать ' + (slot + 1), [playable(t)], [label]),
        ...(slot !== v.selected ? [action('Выбрать дубль ' + (slot + 1), () => choose(slot))] : []),
        action('Перезаписать дубль ' + (slot + 1), () => record(slot,i), 'quiet')]
        : [action('Записать дубль ' + (slot + 1), () => record(slot,i), slot === 0 ? 'primary' : 'secondary')]))
  })
  show(eyebrow('ЭТАП ' + (i+1) + ' ИЗ 7 · ' + range(s)), heading(s.name), type(s.hint),
    type('На запись — ' + (s.end-s.start) + ' с. Можно закончить раньше.', 14, color.muted),
    ...(notice ? [type(notice,14,color.rust)] : []),
    ...(v.takes[0] && v.takes[1] ? [action('Сравнить на слух', compare)] : []),
    ...slots, type(() => transport.value,14,color.muted),
    ...(editingResult || selectedTakes().length === 7 ? [action('К готовой сборке', showResult)] :
      v.selected !== undefined ? [action(i === 6 ? 'К плану питча' : 'Следующий этап', () => i === 6 ? select('studio') : openStage(i+1))] : []),
    ...(i !== 6 || v.selected === undefined ? [action('К плану питча', () => select('studio'), 'quiet')] : []))
}
function openResult(result: PitchResult) {
  stopAudio()
  opened = result
  exportOpen = false
  archivedAudio = undefined
  notice = result.audio ? 'Открываем аудио…' : 'В этой репетиции сохранились только длительности.'
  render()
  if (!result.audio) return
  void loadAudio(result.at).then(audio => {
    if (opened !== result) return
    archivedAudio = audio
    notice = audio?.final ? '' : 'Аудиофайл этой репетиции недоступен.'
    render()
  }).catch(() => {
    if (opened !== result) return
    notice = 'Не удалось открыть файл. Вернись в историю и попробуй ещё раз.'
    render()
  })
}
function assembled(archive?: PitchResult) {
  const takes = selectedTakes()
  const assembledTime = archive ? archive.assembled : takes.length === 7 ? takes.reduce((sum,t) => sum+t.duration,0) : 0
  const finalTime = archive ? archive.final : finalTake?.duration
  const at = archive?.at ?? finalId
  let audio = archivedAudio
  if (!archive) {
    try { audio = snapshot() } catch { notice = 'Не удалось подготовить файл для скачивания.' }
  }
  const goal = archive?.planned ?? total()
  const stages = schedule(goal)
  const duration = finalTime ?? assembledTime
  const delta = Math.round((duration - goal) * 10) / 10
  const timing = delta > 0 ? 'Дольше плана на ' + seconds(delta) :
    delta < 0 ? 'В запасе ' + seconds(-delta) : 'Точно по плану'
  const advice = delta > 0 ? 'Сократи один пример и повтори финал. Ориентир — убрать ' + seconds(delta) + '.' :
    delta < -goal * 0.25 ? 'Времени достаточно. Проверь, есть ли конкретный пример решения и понятная просьба к слушателю.' :
    'Ты уложился в отведённое время. Послушай переход к последней фразе: понятно ли, что аудитории сделать дальше?'
  const parts = archive ? (audio?.parts ?? []).map(playable) : takes.length === 7 ? takes.map(playable) : []
  const final = archive ? (audio?.final && playable(audio.final)) : finalTake
  const names = stages.map(s => s.name)
  const liveDifference = finalTime && assembledTime ? Math.round(finalTime - assembledTime) : undefined
  let offset = 0
  const chapters = parts.map((part,i) => {
    const start = offset
    offset += part.duration
    return card(eyebrow('В СБОРКЕ · ' + clock(start) + '–' + clock(offset)),
      type(names[i],20,color.ink,700),
      row(type('Дубль ' + seconds(part.duration),14,color.muted), spread(),
        type('План ' + (stages[i].end-stages[i].start) + ' с',14,color.muted)),
      playback('Послушать · ' + names[i],[part],[names[i]]),
      ...(!archive ? [action('Изменить · ' + names[i], () => { editingResult = true; openStage(i) },'quiet')] : []))
  })
  show(eyebrow(archive ? 'ИСТОРИЯ · ' + new Date(at).toLocaleString() : 'МОЯ РЕПЕТИЦИЯ'), heading('Готовый питч'),
    dark(eyebrow(finalTime ? 'ФИНАЛЬНЫЙ ДУБЛЬ' : 'СБОРКА ПО ЭТАПАМ', color.mint),
      type(timing, 28, color.white, 800),
      type('План ' + clock(goal) + '   ·   Запись ' + seconds(duration), 16, color.white)),
    type(advice,16,color.ink),
    ...(liveDifference !== undefined ? [card(eyebrow('СБОРКА И ФИНАЛ'),
      type('Сборка ' + seconds(assembledTime) + ' · Финал ' + seconds(finalTime!)),
      type(liveDifference === 0 ? 'Длительности совпали с точностью до секунды.' :
        'Цельный дубль ' + (liveDifference > 0 ? 'длиннее' : 'короче') + ' сборки примерно на ' + Math.abs(liveDifference) + ' с. Сравни переходы между темами.',15,color.muted))] : []),
    ...(notice ? [type(notice,14,color.rust)] : []),
    ...(final ? [playback('Послушать финальный питч',[final],['Финальный питч'])] : []),
    ...(parts.length ? [playback('Послушать сборку',parts,names)] : []),
    type(() => transport.value,14,color.muted),
    ...(audio && (audio.final || parts.length) ? [
      action(exportOpen ? 'Закрыть скачивание' : 'Скачать аудио', () => { stopAudio(); exportOpen = !exportOpen; render() }, 'secondary'),
      ...(exportOpen ? [pitchPlayer(at,audio)] : [])] : []),
    ...(archive ? [action('К истории', () => select('history'), 'secondary')] : [
      action(finalTake ? 'Записать финал ещё раз' : 'Записать финальный питч', () => record(0)),
      action('К плану питча', () => select('studio'), 'secondary'),
      action('Новый питч', confirmNewPitch, 'quiet')]), ...(chapters.length ? [heading('Фрагменты сборки'), ...chapters] : []))
}
function render() {
  if (current.value === 'prep') { show(...preparation('pitch', () => select('studio'))); return }
  if (current.value === 'words') { words = training(show, total()); return }
  if (current.value === 'history') {
    if (opened) { assembled(opened); return }
    const count = completed + pitchCount
    show(heading('История'), card(eyebrow('ТВОЙ ПРОГРЕСС'), type('Завершено репетиций: ' + count, 20, color.ink, 700),
      ...milestones.map(m => row(type(m.label, 15), spread(), type(count >= m.target ? 'Открыто' : count + ' / ' + m.target, 14, color.muted)))),
      ...(pitchHistory.length ? pitchHistory.map(r => UIButton(card(
        eyebrow('ПИТЧ · ' + new Date(r.at).toLocaleString()),
        row(type('Финал · ' + seconds(r.final),19,color.ink,700),spread(),type('Открыть ›',15,color.rust,700)),
        type('План ' + clock(r.planned) + (r.assembled ? ' · Сборка ' + seconds(r.assembled) : ''),14,color.muted)))
        .style({width:'100%', $pressed:{opacity:0.75}}).onClick(() => openResult(r)))
      : [type('Запиши финальный питч. Здесь можно будет открыть его, послушать и скачать.')]),
      ...history.map(r => card(eyebrow('АРХИВ ВСТУПЛЕНИЙ'), type(choiceText(r.choice)))))
    return
  }
  if (finalScreen) assembled()
  else if (stageIndex !== undefined) stagePage(stageIndex)
  else overview()
}

const tabs: {id: Tab; name: string}[] = [
  {id: 'studio', name: 'Домой'}, {id: 'prep', name: 'Подготовка'},
  {id: 'words', name: 'Тренировка'}, {id: 'history', name: 'История'},
]
const nav = UIRow(tabs.map(tab => UIButton(type(tab.name, 12, color.ink, 700).style({textAlign: 'center'})).style({
  minHeight: 46, flexGrow: 1, flexBasis: 0, justifyContent: 'center', borderRadius: 14,
  bgColor: () => current.value === tab.id ? color.orange : color.white, $pressed: {opacity: 0.8},
}).onClick(() => { if (tab.id !== current.value || tab.id === 'studio' || !!opened) select(tab.id) }))).style({
  bgColor: color.white, border: '1px solid ' + color.line, borderRadius: 18, p: 4, gap: 3, width: '100%', maxWidth: 510, alignSelf: 'center'})
const screen = UIScreen(UIColumn(row(
  UIBox(UIImage(asset('./assets/rich-pitch-logo.png')).style({width: 24, height: 24, objectFit: 'contain'}))
    .style({bgColor: color.orange, borderRadius: 10, width: 36, height: 32, justifyContent: 'center', alignItems: 'center'}),
  type('Rich Pitch', 21, color.ink, 800)).style({width: '100%', maxWidth: 510, alignSelf: 'center'}))
  .style({px: 18, pt: 'max(safe-top, 14px)', pb: 4}), scroll,
  UIColumn(nav).style({px: 14, pt: 6, pb: 'max(safe-bottom, 10px)', display: () => busy.value || showIntro.value ? 'none' : 'flex'}))
  .style({bgColor: color.paper})
app.addEventListener('pause', () => {
  player.stop()
  if (recording) recording.interrupted()
  else if (words) words.interrupt()
  else if (!showIntro.value && !busy.value) stopAudio()
})
async function startStudio() {
  busy.value = true
  show(heading('Открываем репетицию…'))
  screen.open()
  try { variants = await restoreDraft() }
  catch { notice = 'Не удалось открыть сохранённые дубли. Проверь доступ к хранилищу устройства.' }
  busy.value = false
  if (showIntro.value) showLesson(0)
  else render()
}
void startStudio()
