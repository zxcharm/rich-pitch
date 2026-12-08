import { PitchAudio, unpack } from '../platform/audio-archive'
import { action, card, color, type } from './theme'

function playerPage(id: number, audio: PitchAudio, nativeSave: boolean) {
  const payload = JSON.stringify({id, nativeSave, ...audio}).replace(/</g, '\\u003c')
  return asset('../assets/pitch-player.html')
    .replace('__MP3_ENCODER__', () => asset('../assets/lame-1.2.1.txt'))
    .replace('__PITCH_AUDIO__', () => payload)
}

function externalPlayer(id: number, audio: PitchAudio) {
  if (typeof files === 'undefined' || !files.supported)
    return type('Для скачивания аудио нужен встроенный браузер le.codes.', 15, color.rust)
  const path = 'Rich Pitch/pitch-' + id + '.html'
  const status = signal('')
  return card(type('Скачать аудио', 18, color.ink, 700),
    type('Открой локальную страницу в браузере, чтобы скачать свой питч.', 14, color.muted),
    action('Подготовить страницу экспорта', () => {
      void files.write(path, playerPage(id, audio, false)).then(() => {
        status.value = 'Открой файл ' + path + ' из папки приложения и нажми «Скачать».'
      }).catch(() => { status.value = 'Не удалось сохранить страницу. Проверь свободное место.' })
    }, 'secondary'), type(() => status.value, 14, color.muted))
}

export function pitchPlayer(id: number, audio: PitchAudio) {
  if (typeof UIWebViewNode === 'undefined' || !UIWebViewNode.supported)
    return externalPlayer(id, audio)
  const nativeSave = typeof files !== 'undefined' && files.supported
  const panel = UIWebViewNode({bridge: nativeSave}).style({width: '100%', height: audio.final && audio.parts.length === 7 ? 238 : 122})
  const status = signal('')
  if (nativeSave) panel.onMessage(({data}) => {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return
    const {name, content} = data
    if (typeof name !== 'string' || typeof content !== 'string' ||
      (name !== 'rich-pitch-final-' + id + '.mp3' && name !== 'rich-pitch-assembly-' + id + '.mp3')) return
    const path = 'Rich Pitch/' + name
    void files.write(path, unpack(content)).then(() => {
      status.value = 'Аудиофайл сохранён в папке Rich Pitch внутри приложения.'
      share(fetchLocal(path), name)
    }).catch(() => { status.value = 'Не удалось сохранить файл. Проверь свободное место и попробуй ещё раз.' })
  })
  // Host nodes accept calls after mounting on all supported renderers.
  setTimeout(() => { void panel.loadHtml(playerPage(id, audio, nativeSave)).catch(() => {
    status.value = 'Плеер не открылся. Попробуй открыть питч снова.'
  }) }, 0)
  return UIColumn(panel, type(() => status.value, 14, color.rust))
}
