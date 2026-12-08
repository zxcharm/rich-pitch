import { Take, clipLength } from '../domain/session'
import { color } from './theme'
const width = 320
const height = 72
const count = 80
export function waveform() {
  const canvas = new Canvas(width, height, {pixelRatio: 2})
  const image = UIImage(canvas).style({width: '100%', height})
  function draw(values: number[], played = 0, excerpt = 1, marker?: number | null) {
    canvas.reset()
    canvas.fillStyle = '#373B35'
    canvas.fillRect(0, 0, width * excerpt, height)
    canvas.fillStyle = '#595D54'
    canvas.fillRect(0, height / 2, width, 1)
    values.forEach((v, i) => {
      if (v <= 0) return
      const h = Math.max(2, Math.sqrt(v) * 60)
      canvas.fillStyle = i / count < played ? color.mint : i / count < excerpt ? color.orange : '#777B72'
      canvas.fillRect(i * 4, (height - h) / 2, 2.8, h)
    })
    if (marker != null) {
      canvas.fillStyle = color.mint
      canvas.fillRect(Math.min(width - 2, width * marker), 0, 2, height)
    }
    if (played > 0) {
      canvas.fillStyle = color.white
      canvas.fillRect(Math.min(width - 2, width * played), 0, 2, height)
    }
    canvas.update()
  }
  const recent: number[] = Array(count).fill(0)
  draw(recent)
  return {
    image,
    live(value: number) { recent.shift(); recent.push(value); draw(recent) },
    timeline(take: Take) {
      const peaks: number[] = Array(count).fill(0)
      for (const sample of take.samples) {
        const index = Math.min(count - 1, Math.floor(sample.at / take.duration * count))
        peaks[index] = Math.max(peaks[index], sample.level)
      }
      return (position: number) => draw(peaks, position / take.duration, clipLength(take) / take.duration,
        take.mark == null ? null : take.mark / take.duration)
    },
  }
}
