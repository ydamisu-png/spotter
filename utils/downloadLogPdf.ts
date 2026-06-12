export type LogPageSize = 'a4' | 'b5'

const PAGE_SPECS: Record<
  LogPageSize,
  { widthMm: number; heightMm: number; marginMm: number; renderWidthPx: number }
> = {
  a4: { widthMm: 210, heightMm: 297, marginMm: 10, renderWidthPx: 720 },
  b5: { widthMm: 176, heightMm: 250, marginMm: 8, renderWidthPx: 600 },
}

export async function downloadLogPdf(
  element: HTMLElement,
  pageSize: LogPageSize,
  filename: string,
): Promise<void> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import('html2canvas'),
    import('jspdf'),
  ])

  const spec = PAGE_SPECS[pageSize]
  const clone = element.cloneNode(true) as HTMLElement

  clone.style.overflow = 'visible'
  clone.style.width = `${spec.renderWidthPx}px`
  clone.style.maxWidth = 'none'
  clone.style.boxSizing = 'border-box'

  const container = document.createElement('div')
  container.setAttribute('aria-hidden', 'true')
  container.style.position = 'fixed'
  container.style.left = '-10000px'
  container.style.top = '0'
  container.style.background = '#fff'
  container.appendChild(clone)
  document.body.appendChild(container)

  try {
    const canvas = await html2canvas(clone, {
      scale: 2,
      backgroundColor: '#ffffff',
      useCORS: true,
      logging: false,
    })

    const pdf =
      pageSize === 'a4'
        ? new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
        : new jsPDF({ orientation: 'portrait', unit: 'mm', format: [spec.widthMm, spec.heightMm] })

    const pageWidth = pdf.internal.pageSize.getWidth()
    const pageHeight = pdf.internal.pageSize.getHeight()
    const maxWidth = pageWidth - spec.marginMm * 2
    const maxHeight = pageHeight - spec.marginMm * 2

    const imgData = canvas.toDataURL('image/png')
    const aspect = canvas.width / canvas.height

    let drawWidth = maxWidth
    let drawHeight = drawWidth / aspect

    if (drawHeight > maxHeight) {
      drawHeight = maxHeight
      drawWidth = drawHeight * aspect
    }

    const x = (pageWidth - drawWidth) / 2
    const y = spec.marginMm

    pdf.addImage(imgData, 'PNG', x, y, drawWidth, drawHeight)
    pdf.save(filename)
  } finally {
    document.body.removeChild(container)
  }
}
