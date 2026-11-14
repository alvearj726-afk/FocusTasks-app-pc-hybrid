import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { getNotebookImage } from './notebookImages';

interface NotebookPdfOptions {
  title: string;
  notebookTitle: string;
  subjectName: string;
  subjectColor: string;
  content: HTMLElement;
}

const appendTextElement = (parent: HTMLElement, tagName: string, text: string) => {
  const element = document.createElement(tagName);
  element.textContent = text;
  parent.appendChild(element);
  return element;
};

const normalizeColor = (color: string) => (/^#[\da-f]{6}$/i.test(color) ? color : '#008779');

const toBase64 = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('No se pudo preparar el archivo PDF para guardarlo.'));
        return;
      }
      resolve(reader.result.slice(reader.result.indexOf(',') + 1));
    };
    reader.onerror = () => reject(reader.error ?? new Error('No se pudo leer el archivo PDF.'));
    reader.readAsDataURL(blob);
  });

const blobToDataUrl = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error ?? new Error('No se pudo leer la imagen.'));
    reader.readAsDataURL(blob);
  });

// Dimensiones A4 a 96 DPI: 794px x 1123px.
// Reservamos margen superior (48px) e inferior (55px para pie de página y numeración),
// dejando 1020px de área útil imprimible por hoja para que nada quede pegado al borde ni cortado.
export const PDF_A4_WIDTH_PX = 794;
export const PDF_A4_FULL_HEIGHT_PX = 1123;
export const PDF_USABLE_PAGE_HEIGHT_PX = 1020;

const createPdfDocument = async (options: NotebookPdfOptions): Promise<import('jspdf').jsPDF> => {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import('html2canvas'),
    import('jspdf'),
  ]);
  const subjectColor = normalizeColor(options.subjectColor);
  const page = document.createElement('article');
  page.style.cssText = [
    'position:fixed',
    'left:-100000px',
    'top:0',
    `width:${PDF_A4_WIDTH_PX}px`,
    'padding:0 52px',
    'box-sizing:border-box',
    'background:#fff',
    'color:#1e293b',
    'font-family:Arial,Helvetica,sans-serif',
    'font-size:14px',
    'line-height:1.65',
  ].join(';');

  const style = document.createElement('style');
  style.textContent = `
    .pdf-brand { color: ${subjectColor}; font-size: 11px; font-weight: 700; letter-spacing: 1.2px; text-transform: uppercase; padding-top: 8px; }
    .pdf-subject { display: inline-block; margin-top: 12px; padding: 3px 10px; border: 1px solid ${subjectColor}55; border-radius: 6px; color: ${subjectColor}; font-size: 10px; font-weight: 700; }
    .pdf-notebook { margin-top: 8px; color: #64748b; font-size: 12px; }
    .pdf-title { margin: 10px 0 0; color: #0f172a; font-size: 25px; line-height: 1.25; overflow-wrap: anywhere; }
    .pdf-date { margin-top: 4px; color: #64748b; font-size: 11px; }
    .pdf-divider { height: 3px; margin: 18px 0 24px; background: ${subjectColor}; }
    .pdf-content h1, .pdf-content h2, .pdf-content h3, .pdf-content h4 { color: #0f172a; line-height: 1.3; page-break-after: avoid; break-after: avoid; }
    .pdf-content h1 { margin: 22px 0 10px; border-bottom: 2px solid ${subjectColor}55; padding-bottom: 6px; font-size: 20px; }
    .pdf-content h2 { margin: 18px 0 8px; font-size: 18px; }
    .pdf-content h3 { margin: 14px 0 6px; font-size: 15px; }
    .pdf-content p { margin: 0 0 12px; }
    .pdf-content ul, .pdf-content ol { margin: 8px 0 14px; padding-left: 24px; }
    .pdf-content li { margin-bottom: 5px; }
    .pdf-content blockquote { margin: 14px 0; border-left: 4px solid ${subjectColor}; border-radius: 0 8px 8px 0; padding: 10px 16px; background: ${subjectColor}12; color: #475569; font-style: italic; }
    .pdf-content img { display: block; max-width: 100%; max-height: ${PDF_USABLE_PAGE_HEIGHT_PX - 60}px; width: auto; height: auto; margin: 14px auto; border-radius: 8px; break-inside: avoid; object-fit: contain; box-shadow: none !important; outline: none !important; }
  `;
  page.appendChild(style);

  appendTextElement(page, 'div', 'FocusTasks — Modo Cuaderno').className = 'pdf-brand';
  appendTextElement(page, 'div', options.subjectName || 'Materia General').className = 'pdf-subject';
  appendTextElement(page, 'div', `Cuaderno: ${options.notebookTitle}`).className = 'pdf-notebook';
  appendTextElement(page, 'h1', options.title || 'Apunte sin título').className = 'pdf-title';
  appendTextElement(
    page,
    'div',
    `Exportado el ${new Date().toLocaleDateString('es-CO', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })}`
  ).className = 'pdf-date';
  const divider = document.createElement('div');
  divider.className = 'pdf-divider';
  page.appendChild(divider);

  const content = options.content.cloneNode(true) as HTMLElement;
  content.className = 'pdf-content';
  content.querySelectorAll('[contenteditable]').forEach((element) => element.removeAttribute('contenteditable'));
  content.querySelectorAll('[data-page-guide]').forEach((element) => element.remove());

  // Restaurar cualquier imagen desde IndexedDB si aún no tiene src en línea
  const notebookImages = Array.from(content.querySelectorAll<HTMLImageElement>('img'));
  for (const image of notebookImages) {
    image.style.outline = 'none';
    image.style.boxShadow = 'none';
    const imageId = image.dataset.notebookImage;
    if ((!image.src || image.src.startsWith('blob:')) && imageId) {
      const blob = await getNotebookImage(imageId);
      if (blob) {
        image.src = await blobToDataUrl(blob);
      } else if (!image.src) {
        image.alt = 'Foto del apunte no disponible para exportar';
      }
    }
  }

  page.appendChild(content);
  document.body.appendChild(page);

  try {
    await Promise.all(
      Array.from(page.querySelectorAll('img')).map(async (image) => {
        if (!image.src) return;
        try {
          await image.decode();
        } catch {
          // Continuar aunque alguna imagen externa no soporte decode()
        }
      })
    );

    // ─── SISTEMA INTELIGENTE DE SALTO DE HOJA (EVITA CORTAR IMÁGENES O TÍTULOS) ───
    // Recorremos los bloques e imágenes en orden vertical y, si alguno cruza el límite
    // de una hoja A4 (múltiplo de PDF_USABLE_PAGE_HEIGHT_PX), insertamos un espaciador
    // limpio antes del bloque para que comience entero al inicio de la siguiente hoja.
    const candidates = Array.from(
      content.querySelectorAll<HTMLElement>('img, blockquote, h1, h2, h3, h4, li, p')
    );

    for (const el of candidates) {
      // Si es un <p> que contiene un <img>, dejamos que el propio <img> o el contenedor maneje el salto
      if (el.tagName === 'P' && el.querySelector('img')) {
        continue;
      }

      const pageRect = page.getBoundingClientRect();
      const rect = el.getBoundingClientRect();
      const elTop = rect.top - pageRect.top;
      const elBottom = rect.bottom - pageRect.top;
      const elHeight = rect.height;

      if (elHeight <= 0) continue;

      const startPage = Math.floor(elTop / PDF_USABLE_PAGE_HEIGHT_PX);
      const pageBreakY = (startPage + 1) * PDF_USABLE_PAGE_HEIGHT_PX;

      const isHeading = /^H[1-4]$/.test(el.tagName);
      const isImageOrQuote = el.tagName === 'IMG' || el.tagName === 'BLOCKQUOTE';

      // 1. Si un subtítulo queda en los últimos 60px de la hoja, pasarlo a la siguiente hoja
      if (isHeading && pageBreakY - elBottom < 60 && elTop > startPage * PDF_USABLE_PAGE_HEIGHT_PX + 40) {
        const pushDown = Math.ceil(pageBreakY - elTop + 12);
        const spacer = document.createElement('div');
        spacer.style.height = `${pushDown}px`;
        spacer.style.width = '100%';
        el.parentNode?.insertBefore(spacer, el);
        continue;
      }

      // 2. Si una imagen, cita o párrafo cruza la línea divisoria entre hojas y cabe en una hoja nueva
      if (elBottom > pageBreakY - 6 && elHeight <= PDF_USABLE_PAGE_HEIGHT_PX - 24) {
        // Si es un párrafo de solo texto muy largo, solo empujarlo si es corto (< 140px);
        // Si es una imagen (IMG) o cita (BLOCKQUOTE), SIEMPRE empujarla a la siguiente hoja para no cortarla jamás.
        if (isImageOrQuote || elHeight < 140) {
          const insertTarget =
            el.tagName === 'IMG' &&
            el.parentElement &&
            el.parentElement !== content &&
            el.parentElement.children.length === 1
              ? el.parentElement
              : el;

          const targetRect = insertTarget.getBoundingClientRect();
          const targetTop = targetRect.top - pageRect.top;
          const pushDown = Math.max(0, Math.ceil(pageBreakY - targetTop + 14));

          if (pushDown > 0 && pushDown < PDF_USABLE_PAGE_HEIGHT_PX) {
            const spacer = document.createElement('div');
            spacer.style.height = `${pushDown}px`;
            spacer.style.width = '100%';
            insertTarget.parentNode?.insertBefore(spacer, insertTarget);
          }
        }
      }
    }

    const scale = 2;
    const canvas = await html2canvas(page, {
      backgroundColor: '#ffffff',
      scale,
      useCORS: true,
      logging: false,
      windowWidth: PDF_A4_WIDTH_PX,
    });

    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageWidthMm = pdf.internal.pageSize.getWidth(); // 210 mm
    const pageHeightMm = pdf.internal.pageSize.getHeight(); // 297 mm

    // Márgenes verticales en cada página del PDF (en mm)
    const topMarginMm = 12;
    const bottomMarginMm = 15;
    const usableHeightMm = pageHeightMm - topMarginMm - bottomMarginMm; // 270 mm

    const sourceSliceHeightPx = Math.floor(PDF_USABLE_PAGE_HEIGHT_PX * scale);
    const totalPages = Math.max(1, Math.ceil(canvas.height / sourceSliceHeightPx));

    for (let pageIndex = 0; pageIndex < totalPages; pageIndex++) {
      if (pageIndex > 0) pdf.addPage();

      const offsetY = pageIndex * sourceSliceHeightPx;
      const sliceHeight = Math.min(sourceSliceHeightPx, canvas.height - offsetY);
      if (sliceHeight <= 0) break;

      const slice = document.createElement('canvas');
      slice.width = canvas.width;
      slice.height = sliceHeight;
      const context = slice.getContext('2d');
      if (!context) throw new Error('No se pudo preparar una página del PDF.');

      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, slice.width, slice.height);
      context.drawImage(canvas, 0, offsetY, canvas.width, sliceHeight, 0, 0, canvas.width, sliceHeight);

      const renderedHeightMm = (sliceHeight / sourceSliceHeightPx) * usableHeightMm;

      pdf.addImage(
        slice.toDataURL('image/jpeg', 0.92),
        'JPEG',
        0,
        topMarginMm,
        pageWidthMm,
        renderedHeightMm,
        undefined,
        'FAST'
      );

      // Pie de página con línea divisoria y numeración de hojas ("Hoja X de Y")
      pdf.setDrawColor(226, 232, 240);
      pdf.setLineWidth(0.3);
      pdf.line(14, pageHeightMm - 11, pageWidthMm - 14, pageHeightMm - 11);

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8.5);
      pdf.setTextColor(148, 163, 184);
      const footerLeft = `FocusTasks • ${options.subjectName || 'Materia General'} • ${options.notebookTitle}`;
      const footerRight = `Hoja ${pageIndex + 1} de ${totalPages}`;
      pdf.text(footerLeft.slice(0, 75), 14, pageHeightMm - 6.5);
      pdf.text(footerRight, pageWidthMm - 14, pageHeightMm - 6.5, { align: 'right' });
    }

    pdf.setProperties({ title: options.title || 'Apunte FocusTasks', subject: options.notebookTitle });
    return pdf;
  } finally {
    page.remove();
  }
};

export const exportNotebookPdf = async (options: NotebookPdfOptions): Promise<void> => {
  const pdf = await createPdfDocument(options);
  const safeTitle = (options.title || 'apunte')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  const fileName = `${safeTitle || 'apunte'}.pdf`;

  if (Capacitor.getPlatform() === 'android') {
    const blob = pdf.output('blob');
    const savedFile = await Filesystem.writeFile({
      path: `FocusTasks/${fileName}`,
      data: await toBase64(blob),
      directory: Directory.Cache,
      recursive: true,
    });

    await Share.share({
      title: options.title || 'Apunte FocusTasks',
      text: 'PDF listo para guardar o compartir.',
      url: savedFile.uri,
      dialogTitle: 'Abrir o compartir PDF',
    });
    return;
  }

  pdf.save(fileName);
};
