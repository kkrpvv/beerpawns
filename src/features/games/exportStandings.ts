import type { Tournament } from '@/domain/models'
import type { standings } from '@/domain/tournament'
import { displayDate } from '@/lib/utils'

type Entry = ReturnType<typeof standings>[number] & { name: string; score: string }

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/)) {
    if (line && ctx.measureText(line + ' ' + word).width > width) {
      lines.push(line)
      line = ''
    }
    if (line) line += ' '
    for (const char of word) {
      if (ctx.measureText(line + char).width > width) {
        lines.push(line)
        line = ''
      }
      line += char
    }
  }
  return [...lines, line]
}

function render(tournament: Tournament, headers: string[], entries: Entry[], legend: string) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Не удалось создать изображение.')
  const family = getComputedStyle(document.body).fontFamily
  const titleFont = '700 58px ' + family
  const bold = '700 34px ' + family
  const normal = '400 34px ' + family
  const small = '400 30px ' + family
  const margin = 52
  const width = 1080 - margin * 2
  ctx.font = titleFont
  const title = wrap(ctx, tournament.name, width)
  ctx.font = bold
  const rows = entries.map(row => ({ row, lines: wrap(ctx, row.name, 390) }))
  ctx.font = small
  const notes = wrap(ctx, legend, width)
  const tableTop = margin + title.length * 70 + 92
  const rowHeight = (lines: string[]) => 40 + lines.length * 44
  const tableBottom = rows.reduce((y, { lines }) => y + rowHeight(lines), tableTop + 72)
  const height = tableBottom + 32 + notes.length * 42 + margin

  // Limit canvas memory on phones for unusually large tables.
  const scale = Math.min(1, 12000 / height)
  canvas.width = Math.ceil(1080 * scale)
  canvas.height = Math.ceil(height * scale)
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.scale(scale, scale)
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#222221'
  ctx.font = titleFont
  title.forEach((line, i) => ctx.fillText(line, margin, margin + 35 + i * 70))
  ctx.font = normal
  ctx.fillStyle = '#60605e'
  ctx.fillText(displayDate(tournament.date), margin, tableTop - 58)

  const columns = [84, 132, 582, 676, 770, 864, 970]
  const divider = (y: number) => {
    ctx.fillStyle = '#dededb'
    ctx.fillRect(margin, y - 1, width, 2)
  }
  headers.forEach((label, i) => {
    ctx.textAlign = i === 1 ? 'left' : 'center'
    ctx.fillText(label, columns[i], tableTop + 36)
  })
  let y = tableTop + 72
  divider(y)
  for (const { row, lines } of rows) {
    const center = y + rowHeight(lines) / 2
    ctx.fillStyle = '#222221'
    ctx.font = bold
    ctx.textAlign = 'left'
    lines.forEach((line, i) => ctx.fillText(line, columns[1], y + 42 + i * 44))
    ctx.textAlign = 'center'
    ctx.fillText(row.score, columns[6], center, 116)
    ctx.font = normal
    ctx.fillText(String(row.place), columns[0], center, 62)
    const stats = [row.played, row.wins, row.draws, row.losses]
    stats.forEach((value, i) =>
      ctx.fillText(String(value), columns[i + 2], center, 88),
    )
    y += rowHeight(lines)
    divider(y)
  }
  ctx.font = small
  ctx.textAlign = 'left'
  ctx.fillStyle = '#60605e'
  notes.forEach((line, i) => ctx.fillText(line, margin, tableBottom + 53 + i * 42))
  return canvas
}

export async function exportStandings(tournament: Tournament, headers: string[], entries: Entry[], legend: string) {
  const canvas = render(tournament, headers, entries, legend)
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
  canvas.width = 0
  if (!blob) throw new Error('Не удалось сохранить таблицу в PNG.')
  const file = new File([blob], 'beer-pawns-' + tournament.date + '.png', { type: blob.type })
  const data = { files: [file] }
  if (navigator.maxTouchPoints && navigator.share && navigator.canShare?.(data)) {
    try {
      await navigator.share(data)
      return
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      // Fall back to downloading if the system share sheet is unavailable.
    }
  }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = file.name
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(link.href), 60000)
}
