import { unpack } from './audio-archive'
// Buffering time is not listening time. Only trust the playhead from the host.
export class Playback {
  private player?: AudioPlayer
  private timer?: ReturnType<typeof setInterval>
  position = 0
  private generation = 0
  private scratch?: string
  start(file: File | string, limit: number, update: (time: number) => void, ended: () => void, failed: () => void) {
    this.stop()
    const generation = this.generation
    if (typeof file === 'string' && file.startsWith('data:audio/') && typeof files !== 'undefined' && files.supported) {
      const comma = file.indexOf(',')
      const name = 'rich-pitch/playback/' + Date.now() + '-' + generation + (file.startsWith('data:audio/mp4') ? '.m4a' : '.audio')
      void files.write(name, unpack(file.slice(comma+1))).then(() => {
        if (this.generation !== generation) { void files.rm(name).catch(() => {}); return }
        this.scratch = name
        this.play(fetchLocal(name), limit, update, ended, failed)
      }).catch(() => { if (this.generation === generation) { this.stop(); failed() } })
      return
    }
    this.play(file,limit,update,ended,failed)
  }
  private play(file: File | string | FetchResponse, limit: number, update: (time: number) => void, ended: () => void, failed: () => void) {
    this.position = 0
    try {
      const player = new AudioPlayer(file)
      this.player = player
      let lastMove = Date.now()
      const complete = () => {
        if (this.player !== player) return
        this.stop()
        this.position = limit
        update(limit)
        ended()
      }
      player.addEventListener('completed', complete)
      this.timer = setInterval(() => {
        if (this.player !== player) return
        const t = player.time
        if (Number.isFinite(t) && t > this.position) {
          lastMove = Date.now()
          this.position = Math.min(limit, t)
          update(this.position)
        }
        if (this.position >= limit) complete()
        else if (Date.now() - lastMove > 5500) { this.stop(); failed() }
      }, 40)
      player.play()
    } catch { this.stop(); failed() }
  }
  stop() {
    this.generation++
    const previous = this.player
    this.player = undefined
    if (this.timer !== undefined) clearInterval(this.timer)
    this.timer = undefined
    previous?.stop()
    if (this.scratch) { void files.rm(this.scratch).catch(() => {}); this.scratch = undefined }
  }
}
