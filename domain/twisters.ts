import { Take } from './session'

export const twisters = [
  {name:'Саша и сушки', sounds:'С и Ш', text:'Шла Саша по шоссе и сосала сушку.', hint:'Раздели фразу после «шоссе». Затем соедини обе части.'},
  {name:'Трава и дрова', sounds:'ТР и ДР', text:'На дворе трава, на траве дрова.', hint:'Произнеси отдельно «трава» и «дрова». Сохрани окончания в полной фразе.'},
  {name:'Три сороки', sounds:'ТР и СТР', text:'Три сороки-тараторки тараторили на горке.', hint:'Проговори «та-ра-тор-ки» по слогам, затем повтори слово целиком.'},
  {name:'Корабли', sounds:'Л и Р', text:'Корабли лавировали, лавировали, да не вылавировали.', hint:'Начни с последнего слова. Затем добавь к нему «да не» и прочитай всю фразу.'},
  {name:'Кукушонок', sounds:'К и Ш', text:'Кукушка кукушонку купила капюшон. Надел кукушонок капюшон, как в капюшоне он смешон.', hint:'Выдели голосом ударный слог в словах «кукушонку» и «капюшон». Сделай вдох между предложениями.'},
  {name:'Четыре чертёнка', sounds:'Ч и Р', text:'Четыре чёрненьких чумазеньких чертёнка чертили чёрными чернилами чертёж.', hint:'Сначала прочитай до «чертёнка». Добавь вторую часть, сохраняя различие между «чертили» и «чертёж».'},
]

// Quiet runs between audible samples only. Leading and trailing silence are excluded.
export function rhythm(take: Take) {
  const levels = take.samples.map(s => s.level).sort((a,b) => a-b)
  const high = levels[Math.floor(levels.length * 0.9)] ?? 0
  const threshold = Math.max(0.02, high * 0.15)
  let lastVoice: number | undefined, pauses = 0, audible = 0
  for (const s of take.samples) {
    if (s.level < threshold) continue
    if (lastVoice !== undefined && s.at - lastVoice >= 0.85) pauses++
    lastVoice = s.at
    audible++
  }
  return {pauses, usable: audible >= 4 && high >= 0.025}
}

export function comparePhrase(target: string, heard: string) {
  const tokens = (s: string) => s.toLowerCase().replace(/ё/g,'е').match(/[а-яa-z0-9]+/g) ?? []
  const expected = tokens(target), actual = tokens(heard)
  // Word edit distance counts substitutions, omissions and extra words.
  let row = Array.from({length: expected.length + 1}, (_,i) => i)
  for (const word of actual) {
    const next = [row[0] + 1]
    expected.forEach((ref,i) => next.push(Math.min(next[i]+1, row[i+1]+1, row[i]+Number(ref !== word))))
    row = next
  }
  return Math.max(0, Math.round(100 * (1 - row[expected.length] / Math.max(1,expected.length))))
}
