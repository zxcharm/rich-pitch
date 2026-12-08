export const color = {
  paper: '#F6F3EB', white: '#FFFEFA', ink: '#25241F', muted: '#645F54', line: '#DCD7CB',
  orange: '#FF925D', rust: '#944421', dark: '#292B28', faint: '#AAA99B', mint: '#CDF1BE',
}
type Copy = string | (() => string)
export function type(value: Copy, size = 16, ink = color.ink, weight = 400) {
  return UIText(value).style({color: ink, fontSize: size, fontWeight: weight as 400 | 600 | 700 | 800})
}
export function eyebrow(value: string, ink = color.rust) { return type(value, 12, ink, 700) }
export function heading(value: string) { return type(value, 32, color.ink, 800) }
export function card(...children: UINodeChild[]) {
  return UIColumn(...children).style({p: 17, gap: 10, borderRadius: 20, bgColor: color.white, border: '1px solid ' + color.line})
}
export function action(value: Copy, click: () => void, mode: 'primary' | 'secondary' | 'quiet' = 'primary') {
  const primary = mode === 'primary'
  return UIButton(type(value, 16, color.ink, 700).style({textAlign: 'center'}))
    .style({minHeight: mode === 'quiet' ? 44 : 52, justifyContent: 'center', px: 12, py: 10, borderRadius: 15,
      bgColor: primary ? color.orange : color.white,
      border: '1px solid ' + (primary ? color.orange : color.line), $pressed: {opacity: 0.8}})
    .onClick(click)
}
export function row(...children: UINodeChild[]) {
  return UIRow(...children).style({alignItems: 'center', gap: 9})
}
export function spread() { return UIBox().style({flexGrow: 1}) }
export function dark(...children: UINodeChild[]) {
  return UIColumn(...children).style({bgColor: color.dark, borderRadius: 24, p: 20, gap: 12})
}
export function meterRuler() {
  return UIRow(Array.from({length: 31}, (_, i) => UIBox().style({height: i % 5 === 0 ? 16 : 6,
    flexGrow: 1, flexBasis: 0, bgColor: i < 11 ? color.orange : '#66685F'})))
    .style({gap: 4, height: 18, alignItems: 'flex-end'})
}
