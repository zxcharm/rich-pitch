import { analyzeWords } from '../domain/words'
import { comparePhrase } from '../domain/twisters'
import { clock } from '../domain/session'
import { action, card, color, eyebrow, heading, type } from './theme'

export function wordPractice(show: (...nodes: UINodeChild[]) => void, back: () => void, phrase?: string) {
  let speech: SpeechRecognizer | undefined
  let tick: ReturnType<typeof setInterval> | undefined
  let deadline: ReturnType<typeof setTimeout> | undefined
  let since = 0, stopped = 0, partial = ''
  let finals: string[] = []
  const release = () => {
    if (tick !== undefined) clearInterval(tick)
    if (deadline !== undefined) clearTimeout(deadline)
    const old = speech
    speech = undefined
    old?.abort()
  }
  function leave() { release(); back() }
  function finish(s: SpeechRecognizer, issue = '') {
    if (s !== speech) return
    const duration = since ? Math.max(0, ((stopped || Date.now()) - since) / 1000) : 0
    const transcript = [...finals, partial].join(' ').trim()
    release()
    const stats = analyzeWords(transcript, duration)
    if (!stats.words) { intro(issue || 'Телефон не распознал слов. Проверь системную диктовку и попробуй ещё раз.'); return }
    if (phrase) {
      const score = comparePhrase(phrase, transcript)
      show(heading('Сверка слов'), card(eyebrow('СОВПАДЕНИЕ С ОБРАЗЦОМ'), type(score + '%', 36, color.ink, 800),
        type(score === 100 ? 'Диктовка распознала всю фразу в нужном порядке.' : 'Сравни строки и медленно повтори место, где они расходятся.')),
        card(eyebrow('ОБРАЗЕЦ'), type(phrase), eyebrow('ДИКТОВКА'), type(transcript)),
        ...(issue ? [type(issue,14,color.rust)] : []),
        type('Процент учитывает порядок, пропуски и замены слов. Диктовка тоже может ошибаться.',14,color.muted),
        action('Повторить сверку', () => intro()), action('К скороговорке', leave,'quiet'))
      return
    }
    const hint = stats.found[0]
    const details = signal(false)
    show(eyebrow('РАЗБОР СЛОВ'), heading('Что прозвучало'), ...(issue ? [type(issue, 14, color.rust)] : []),
      card(eyebrow('ПО РАСПОЗНАННОМУ ТЕКСТУ'), type(stats.words + ' слов', 26, color.ink, 700),
        type(stats.pace === null ? 'Для оценки темпа нужно хотя бы 5 секунд.' : 'Средний темп · около ' + stats.pace + ' слов/мин')),
      card(eyebrow('ВЫРАЖЕНИЯ ДЛЯ ПРОВЕРКИ'), type(hint ? stats.found.map(x => '«' + x.phrase + '» × ' + x.count).join(' · ') : 'Выражений из словаря не найдено.'),
        type(hint ? 'Повтори фразу без «' + hint.phrase + '». Если смысл сохранился, попробуй в этом месте сделать паузу.' : 'Попробуй выразить ту же мысль одним предложением.', 15, color.muted)),
      card(eyebrow('ПОВТОРЫ ПОДРЯД'), type(stats.repeats.length ? stats.repeats.map(x => '«' + x.phrase + '» × ' + x.count).join(' · ') : 'Соседних одинаковых слов не найдено.')),
      action(() => details.value ? 'Скрыть текст диктовки' : 'Проверить текст диктовки', () => { details.value = !details.value }, 'secondary'),
      type(transcript).style({display: () => details.value ? 'flex' : 'none'}),
      action('Повторить упражнение', () => intro()), action('К тренировкам', leave,'quiet'))
  }
  async function start() {
    if (speech) return
    const s = new SpeechRecognizer()
    speech = s
    finals = []; partial = ''; since = 0; stopped = 0
    const elapsed = signal(0)
    function stop() {
      if (speech !== s || stopped) return
      stopped = Date.now()
      show(heading('Завершаем диктовку…'))
      deadline = setTimeout(() => finish(s, 'Использован текст, который успел вернуть телефон.'), 3500)
      s.stop()
    }
    s.addEventListener('result', r => {
      if (speech !== s) return
      if (r.isFinal) { if (r.transcript.trim()) finals.push(r.transcript.trim()); partial = '' }
      else partial = r.transcript
    })
    s.addEventListener('end', () => finish(s, stopped ? '' : 'Телефон завершил диктовку. Разбор по тому, что успел распознать.'))
    s.addEventListener('error', code => finish(s, /denied|permission/i.test(code)
      ? 'Разреши приложению микрофон и распознавание речи в настройках телефона.'
      : 'Системная диктовка прервалась. Проверь соединение и доступность русского языка.'))
    show(heading('Подключаем диктовку'), action('Отмена', leave, 'secondary'))
    deadline = setTimeout(() => finish(s, 'Диктовка не ответила. Попробуй снова.'), 30000)
    try { await s.start({language: 'ru-RU', continuous: true, interimResults: true}) }
    catch { finish(s, 'Не удалось использовать русскую диктовку. Проверь разрешения и службу распознавания.'); return }
    if (s !== speech) return
    clearTimeout(deadline)
    since = Date.now()
    show(eyebrow('РУССКАЯ ДИКТОВКА'), heading(phrase ? 'Прочитай вслух' : 'Расскажи свою историю'),
      type(phrase ?? 'Говори о своей теме. После остановки увидишь повторяющиеся слова и примерный темп.'),
      type(() => clock(elapsed.value), 42, color.ink, 800), action('Получить разбор', stop), action('Отмена', leave, 'quiet'))
    tick = setInterval(() => { elapsed.value = (Date.now() - since) / 1000 }, 160)
  }
  function intro(issue = '') {
    const available = typeof SpeechRecognizer !== 'undefined' && SpeechRecognizer.supported
    show(heading(phrase ? 'Сверка слов' : 'Разбор слов'),
      type(phrase ?? 'Говори на любую тему. Когда закончишь, нажми «Получить разбор», чтобы увидеть повторы, частые выражения и темп.'),
      ...(phrase ? [type('Прочитай фразу ещё раз под диктовку для сравнения с образцом.')] : []),
      type('Речь распознаёт системный сервис телефона. Ему может понадобиться интернет.', 14, color.muted),
      ...(issue ? [type(issue, 15, color.rust)] : []),
      ...(available ? [action('Начать диктовку', () => { void start() })] : [type('На этом устройстве диктовка недоступна.', 15, color.rust)]),
      action(phrase ? 'К скороговорке' : 'К тренировкам', leave,'quiet'))
  }
  intro()
  return {interrupt: () => { if (speech) finish(speech, 'Тренировка прервана при сворачивании приложения.') }, close: release}
}
