export function analyzeWords(source: string, duration: number) {
  const tokens = Array.from(source.toLocaleLowerCase().replace(/ё/g, 'е').matchAll(/[а-яa-z0-9]+(?:[-‑][а-яa-z0-9]+)*/gu))
  const counts = new Map<string, number>()
  for (let i = 1; i < tokens.length; i++) {
    const last = tokens[i - 1], word = tokens[i]
    if (word[0] === last[0] && !/[.!?…\n]/.test(source.slice(last.index! + last[0].length, word.index))) {
      counts.set(word[0], (counts.get(word[0]) || 0) + 1)
    }
  }
  const words = tokens.map(m => m[0])
  const phrases = ['как бы', 'ну вот', 'короче', 'типа', 'в общем', 'так сказать']
  const found = phrases.map(phrase => {
    const parts = phrase.split(' ')
    const count = words.filter((w, i) => w === parts[0] && (parts.length === 1 || words[i + 1] === parts[1])).length
    return {phrase, count}
  }).filter(x => x.count > 0).sort((a,b) => b.count - a.count)
  return {words: words.length, pace: duration >= 5 && words.length ? Math.round(words.length * 60 / duration) : null,
    found, repeats: Array.from(counts, ([phrase, count]) => ({phrase, count}))}
}
