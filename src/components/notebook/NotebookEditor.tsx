import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Highlighter,
  Heading1,
  Heading2,
  List,
  ListOrdered,
  Quote,
  FileText,
  Download,
  Save,
  CheckCircle2,
  Clock,
  Sparkles,
  ChevronDown,
  Edit2,
  Check,
  X,
  Bookmark,
  Camera,
  ImagePlus,
  Trash2,
  ZoomIn,
  ZoomOut,
  ArrowUp,
  ArrowDown,
  Maximize2,
  Layers,
} from 'lucide-react';
import {
  compressImageBlob,
  deleteNotebookImage,
  getNotebookImage,
  saveNotebookImage,
} from '../../utils/notebookImages';
import { exportNotebookPdf, PDF_USABLE_PAGE_HEIGHT_PX } from '../../utils/exportNotebookPdf';

export interface NoteData {
  id: string;
  notebookId: string;
  notebookTitle: string;
  subjectName: string;
  subjectColor: string;
  title: string;
  contentHtml: string;
  tags: string[];
  lastSaved: Date;
}

const HIGHLIGHT_PALETTE = [
  { name: 'Amarillo', hex: '#FEF08A', textColor: '#713F12', border: '#FDE047' },
  { name: 'Esmeralda', hex: '#A7F3D0', textColor: '#064E3B', border: '#6EE7B7' },
  { name: 'Turquesa', hex: '#A5F3FC', textColor: '#164E63', border: '#67E8F9' },
  { name: 'Azul Petróleo', hex: '#BAE6FD', textColor: '#0C4A6E', border: '#7DD3FC' },
  { name: 'Rosa', hex: '#FBCFE8', textColor: '#831843', border: '#F472B6' },
  { name: 'Naranja', hex: '#FED7AA', textColor: '#7C2D12', border: '#FDBA74' },
];

// Altura visual de cada hoja A4 dentro del editor (equivalente al área imprimible del PDF)
const VISUAL_PAGE_HEIGHT_PX = PDF_USABLE_PAGE_HEIGHT_PX;

const blobToDataUrl = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error ?? new Error('No se pudo leer la imagen.'));
    reader.readAsDataURL(blob);
  });

export const NotebookEditor: React.FC<{
  initialNote?: NoteData;
  onSave?: (note: NoteData) => void | Promise<boolean | void>;
}> = ({ initialNote, onSave }) => {
  const [title, setTitle] = useState(initialNote?.title || '');
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [tempTitle, setTempTitle] = useState(initialNote?.title || '');
  const [activeColor, setActiveColor] = useState(HIGHLIGHT_PALETTE[1].hex);
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'dirty'>('saved');
  const [stats, setStats] = useState({ words: 0, chars: 0, readingTime: 1 });
  const [pageCount, setPageCount] = useState(1);
  const [showPageGuides, setShowPageGuides] = useState(true);
  const [imageError, setImageError] = useState('');
  const [isAddingImage, setIsAddingImage] = useState(false);
  const [pdfExportError, setPdfExportError] = useState('');
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [imagePreview, setImagePreview] = useState<{ id: string; url: string } | null>(null);
  const [imageZoom, setImageZoom] = useState(1);
  const [imagePan, setImagePan] = useState({ x: 0, y: 0 });

  // Estado para la imagen seleccionada (permite mover arriba/abajo, cambiar tamaño, ampliar o borrar en PC y móvil)
  const [selectedImageEl, setSelectedImageEl] = useState<HTMLImageElement | null>(null);
  const [selectedImageRect, setSelectedImageRect] = useState<{ top: number; left: number; width: number } | null>(
    null
  );
  const [dropIndicatorY, setDropIndicatorY] = useState<number | null>(null);

  const editorRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const sheetContainerRef = useRef<HTMLDivElement>(null);
  const autoSaveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const imageUrlsRef = useRef(new Map<string, string>());
  const savedSelectionRef = useRef<Range | null>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const draggedImageRef = useRef<HTMLImageElement | null>(null);
  const previewImageRef = useRef<HTMLImageElement>(null);
  const previewViewportRef = useRef<HTMLDivElement>(null);
  const imageDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);

  // Configurar atributos interactivos en todas las imágenes del editor
  const decorateEditorImages = useCallback(() => {
    if (!editorRef.current) return;
    const images = editorRef.current.querySelectorAll<HTMLImageElement>('img');
    images.forEach((image) => {
      if (!image.dataset.notebookImage) {
        image.dataset.notebookImage = `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      }
      image.draggable = true;
      image.contentEditable = 'false';
      if (!image.style.maxWidth) image.style.maxWidth = '100%';
      image.style.height = 'auto';
      image.style.display = 'block';
      image.style.borderRadius = '0.75rem';
      if (!image.style.margin) image.style.margin = '1rem auto';
      image.style.cursor = 'grab';
      image.style.userSelect = 'none';
      image.title = 'Clic para opciones (mover, ajustar tamaño o ampliar) • Arrastra para cambiar de lugar';
    });
  }, []);

  // Recalcular cantidad de hojas A4 y asegurar que el último bloque permita seguir escribiendo cómodamente
  const updateStatsAndPages = useCallback(() => {
    if (!editorRef.current) return;
    const text = editorRef.current.innerText || '';
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    const chars = text.length;
    const readingTime = Math.max(1, Math.ceil(words / 200));
    setStats({ words, chars, readingTime });

    // Medir la posición del último elemento real para calcular cuántas hojas ocupa el apunte
    let maxBottom = 200;
    const editorRect = editorRef.current.getBoundingClientRect();
    const children = Array.from(editorRef.current.children) as HTMLElement[];
    if (children.length > 0) {
      for (const child of children) {
        const rect = child.getBoundingClientRect();
        const bottom = rect.bottom - editorRect.top;
        if (bottom > maxBottom) maxBottom = bottom;
      }
    } else {
      maxBottom = editorRef.current.scrollHeight;
    }

    // Sumar margen extra (140px) para que cuando el usuario se acerque al final de una hoja,
    // automáticamente se habilite la siguiente hoja sin tener que presionar Enter repetidamente.
    const calculatedPages = Math.max(1, Math.ceil((maxBottom + 140) / VISUAL_PAGE_HEIGHT_PX));
    setPageCount(calculatedPages);
  }, []);

  // Actualizar posición de la barra flotante sobre la imagen seleccionada
  const updateSelectedImagePosition = useCallback(() => {
    if (!selectedImageEl || !sheetContainerRef.current || !editorRef.current?.contains(selectedImageEl)) {
      setSelectedImageRect(null);
      return;
    }
    const containerRect = sheetContainerRef.current.getBoundingClientRect();
    const imgRect = selectedImageEl.getBoundingClientRect();
    setSelectedImageRect({
      top: Math.max(8, imgRect.top - containerRect.top - 46),
      left: Math.max(8, imgRect.left - containerRect.left),
      width: imgRect.width,
    });
  }, [selectedImageEl]);

  useEffect(() => {
    updateSelectedImagePosition();
    const scrollEl = scrollContainerRef.current;
    if (!scrollEl) return;
    scrollEl.addEventListener('scroll', updateSelectedImagePosition, { passive: true });
    window.addEventListener('resize', updateSelectedImagePosition);
    return () => {
      scrollEl.removeEventListener('scroll', updateSelectedImagePosition);
      window.removeEventListener('resize', updateSelectedImagePosition);
    };
  }, [updateSelectedImagePosition]);

  // Resaltar visualmente la imagen seleccionada
  useEffect(() => {
    if (!editorRef.current) return;
    editorRef.current.querySelectorAll<HTMLImageElement>('img').forEach((img) => {
      if (img === selectedImageEl) {
        img.style.outline = '3px solid #008779';
        img.style.outlineOffset = '3px';
      } else {
        img.style.outline = 'none';
        img.style.outlineOffset = '0px';
      }
    });
  }, [selectedImageEl]);

  // Inicializar contenido SOLAMENTE si cambia el ID del apunte
  useEffect(() => {
    if (!initialNote || !editorRef.current) return;

    setTitle(initialNote.title || '');
    setTempTitle(initialNote.title || '');
    setIsEditingTitle(false);
    setImageError('');
    setSelectedImageEl(null);
    editorRef.current.innerHTML = initialNote.contentHtml || '<p><br></p>';
    decorateEditorImages();
    updateStatsAndPages();
    setSaveStatus('saved');

    let isCurrentNote = true;
    const savedImages = editorRef.current.querySelectorAll<HTMLImageElement>('img');

    const loadAndOptimizeImages = async () => {
      let needsResave = false;
      for (const image of Array.from(savedImages)) {
        const imageId = image.dataset.notebookImage;
        const currentSrc = image.getAttribute('src') || '';

        // Caso 1: La imagen ya viene con data:image/... desde Supabase (sincronizada entre PC y Android)
        if (currentSrc.startsWith('data:image/')) {
          if (imageId) {
            imageUrlsRef.current.set(imageId, currentSrc);
          }
          // Si es una imagen PNG gigante pegada sin comprimir (> 350KB), comprimirla automáticamente
          // para destrabar el autoguardado y sincronizarla con el celular
          if (currentSrc.length > 350_000) {
            try {
              const res = await fetch(currentSrc);
              const rawBlob = await res.blob();
              const { dataUrl, blob } = await compressImageBlob(rawBlob);
              if (!isCurrentNote) return;
              image.src = dataUrl;
              if (imageId) {
                imageUrlsRef.current.set(imageId, dataUrl);
                void saveNotebookImage(blob);
              }
              needsResave = true;
            } catch (e) {
              console.warn('No se pudo optimizar imagen existente:', e);
            }
          }
          continue;
        }

        // Caso 2: La imagen solo tenía ID de IndexedDB local (apuntes anteriores) -> cargarla y convertirla a dataUrl comprimido
        if (imageId && (!currentSrc || currentSrc.startsWith('blob:'))) {
          try {
            const blob = await getNotebookImage(imageId);
            if (!isCurrentNote) return;
            if (blob) {
              const { dataUrl } = await compressImageBlob(blob);
              if (!isCurrentNote) return;
              imageUrlsRef.current.set(imageId, dataUrl);
              image.src = dataUrl;
              needsResave = true; // Guardar en Supabase con dataUrl para que aparezca en el celular y PC
            } else {
              image.alt = 'Foto guardada en otro dispositivo';
            }
          } catch (error) {
            if (!isCurrentNote) return;
            console.error('Error al cargar una foto del cuaderno:', error);
          }
        }
      }

      if (isCurrentNote) {
        updateStatsAndPages();
        if (needsResave) {
          triggerAutoSave();
        }
      }
    };

    void loadAndOptimizeImages();

    return () => {
      isCurrentNote = false;
      imageUrlsRef.current.forEach((url) => {
        if (url.startsWith('blob:')) URL.revokeObjectURL(url);
      });
      imageUrlsRef.current.clear();
    };
  }, [initialNote?.id]);

  const handleConfirmTitle = () => {
    const cleanTitle = tempTitle.trim() || 'Nuevo Apunte';
    setTitle(cleanTitle);
    triggerAutoSave(cleanTitle);
    setIsEditingTitle(false);
  };

  const handleCancelTitle = () => {
    setTempTitle(title);
    setIsEditingTitle(false);
  };

  useEffect(() => {
    return () => {
      if (autoSaveTimeoutRef.current) {
        clearTimeout(autoSaveTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!imagePreview) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeImagePreview();
    };
    const handlePopState = () => {
      setImagePreview(null);
      setImageZoom(1);
      setImagePan({ x: 0, y: 0 });
    };

    const currentHistoryState =
      window.history.state && typeof window.history.state === 'object' ? window.history.state : {};
    window.history.pushState({ ...currentHistoryState, notebookImagePreview: true }, '');
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('popstate', handlePopState);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('popstate', handlePopState);
    };
  }, [imagePreview]);

  const closeImagePreview = () => {
    if (window.history.state?.notebookImagePreview) {
      window.history.back();
    } else {
      setImagePreview(null);
      setImageZoom(1);
      setImagePan({ x: 0, y: 0 });
    }
  };

  const changeImageZoom = (change: number) => {
    setImageZoom((zoom) => {
      const nextZoom = Math.min(4, Math.max(1, zoom + change));
      if (nextZoom === 1) setImagePan({ x: 0, y: 0 });
      return nextZoom;
    });
  };

  const handlePreviewPointerDown = (event: React.PointerEvent<HTMLImageElement>) => {
    if (imageZoom <= 1) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    imageDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: imagePan.x,
      originY: imagePan.y,
    };
  };

  const handlePreviewPointerMove = (event: React.PointerEvent<HTMLImageElement>) => {
    const drag = imageDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const image = previewImageRef.current;
    const viewport = previewViewportRef.current;
    if (!image || !viewport) return;

    const maxX = Math.max(0, (image.offsetWidth * imageZoom - viewport.clientWidth) / 2);
    const maxY = Math.max(0, (image.offsetHeight * imageZoom - viewport.clientHeight) / 2);
    const nextX = drag.originX + event.clientX - drag.startX;
    const nextY = drag.originY + event.clientY - drag.startY;
    setImagePan({
      x: Math.min(maxX, Math.max(-maxX, nextX)),
      y: Math.min(maxY, Math.max(-maxY, nextY)),
    });
  };

  const handlePreviewPointerUp = (event: React.PointerEvent<HTMLImageElement>) => {
    if (imageDragRef.current?.pointerId === event.pointerId) {
      imageDragRef.current = null;
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    }
  };

  // Obtener HTML limpio y persistible CON las imágenes comprimidas incluidas
  // para que se sincronicen entre PC y celular en Supabase sin quedar truncadas.
  const getPersistableContent = () => {
    if (!editorRef.current) return '';

    const content = editorRef.current.cloneNode(true) as HTMLDivElement;
    content.querySelectorAll<HTMLImageElement>('img').forEach((image) => {
      image.style.outline = 'none';
      image.style.outlineOffset = '0px';
      const imageId = image.dataset.notebookImage;
      const cachedDataUrl = imageId ? imageUrlsRef.current.get(imageId) : undefined;
      if (cachedDataUrl && cachedDataUrl.startsWith('data:image/')) {
        image.src = cachedDataUrl;
      }
    });
    return content.innerHTML;
  };

  // Guardado reactivo automático continuo con manejo seguro de promesas (nunca se queda congelado en "Guardando...")
  const triggerAutoSave = (newTitle?: string) => {
    setSaveStatus('saving');
    if (autoSaveTimeoutRef.current) {
      clearTimeout(autoSaveTimeoutRef.current);
    }

    autoSaveTimeoutRef.current = setTimeout(async () => {
      if (!editorRef.current || !onSave || !initialNote) {
        setSaveStatus('saved');
        return;
      }
      const currentTitle = newTitle !== undefined ? newTitle : title;
      try {
        await onSave({
          ...initialNote,
          title: currentTitle,
          contentHtml: getPersistableContent(),
          lastSaved: new Date(),
        });
      } catch (err) {
        console.error('Error en auto-guardado:', err);
      } finally {
        setSaveStatus('saved');
      }
    }, 450);
  };

  const handleContentChange = () => {
    decorateEditorImages();
    updateStatsAndPages();
    updateSelectedImagePosition();
    triggerAutoSave();
  };

  const captureEditorSelection = () => {
    const selection = window.getSelection();
    if (!editorRef.current || !selection?.rangeCount) return;

    const range = selection.getRangeAt(0);
    if (editorRef.current.contains(range.commonAncestorContainer)) {
      savedSelectionRef.current = range.cloneRange();
    }
  };

  // Asegurar que exista siempre un párrafo editable antes y después de una imagen
  const ensureParagraphsAroundImage = (image: HTMLImageElement) => {
    const editor = editorRef.current;
    if (!editor) return;

    const containingBlock = image.closest('p, h1, h2, h3, h4, blockquote, li') as HTMLElement | null;
    if (containingBlock && containingBlock !== editor && containingBlock.tagName === 'P') {
      // Si la imagen quedó dentro de un <p> vacío, sacarla como bloque independiente para moverla fácilmente
      if ((containingBlock.textContent || '').trim() === '' && containingBlock.children.length === 1) {
        containingBlock.parentNode?.insertBefore(image, containingBlock);
        containingBlock.remove();
      }
    }

    if (!image.previousElementSibling) {
      const prevP = document.createElement('p');
      prevP.appendChild(document.createElement('br'));
      image.parentNode?.insertBefore(prevP, image);
    }

    if (!image.nextElementSibling || image.nextElementSibling.tagName === 'IMG') {
      const nextP = document.createElement('p');
      nextP.appendChild(document.createElement('br'));
      image.parentNode?.insertBefore(nextP, image.nextSibling);
    }
  };

  // Insertar una imagen (desde botón Foto, Cámara, Pegar Ctrl+V o Arrastrar archivo) comprimida
  const insertImageBlob = async (sourceBlob: Blob, altName = 'Foto del apunte', targetRange?: Range | null) => {
    setIsAddingImage(true);
    setImageError('');
    try {
      const { dataUrl, blob } = await compressImageBlob(sourceBlob, 1100, 0.78);
      const imageId = await saveNotebookImage(blob);
      const finalDataUrl = dataUrl || (await blobToDataUrl(blob));
      imageUrlsRef.current.set(imageId, finalDataUrl);

      const editor = editorRef.current;
      if (!editor) {
        throw new Error('No se encontró el editor para insertar la foto.');
      }

      const image = document.createElement('img');
      image.src = finalDataUrl;
      image.alt = altName;
      image.dataset.notebookImage = imageId;
      image.draggable = true;
      image.contentEditable = 'false';
      image.style.maxWidth = '100%';
      image.style.width = '100%';
      image.style.height = 'auto';
      image.style.display = 'block';
      image.style.borderRadius = '0.75rem';
      image.style.margin = '1rem auto';
      image.style.cursor = 'grab';
      image.style.userSelect = 'none';

      const selection = window.getSelection();
      const range = targetRange ?? savedSelectionRef.current;
      if (range && editor.contains(range.commonAncestorContainer)) {
        range.deleteContents();
        range.insertNode(image);
      } else {
        editor.appendChild(image);
      }

      ensureParagraphsAroundImage(image);

      const nextSibling = image.nextElementSibling;
      if (nextSibling) {
        const newRange = document.createRange();
        newRange.setStart(nextSibling, 0);
        newRange.collapse(true);
        selection?.removeAllRanges();
        selection?.addRange(newRange);
      }

      savedSelectionRef.current = null;
      window.getSelection()?.removeAllRanges();
      editor.blur();
      setSelectedImageEl(image);
      handleContentChange();
      setTimeout(() => {
        updateStatsAndPages();
        updateSelectedImagePosition();
      }, 60);
    } catch (error) {
      console.error('Error al añadir una foto al cuaderno:', error);
      setImageError(error instanceof Error ? error.message : 'No se pudo añadir la foto.');
    } finally {
      setIsAddingImage(false);
    }
  };

  const handleImageSelected = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setImageError('Selecciona un archivo de imagen para añadirlo al apunte.');
      return;
    }
    await insertImageBlob(file, file.name || 'Foto del apunte');
  };

  // Interceptar Pegar (Ctrl+V) de capturas de pantalla en PC para comprimirlas y hacerlas movibles
  const handleEditorPaste = async (event: React.ClipboardEvent<HTMLDivElement>) => {
    const items = event.clipboardData?.items;
    if (!items) return;

    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        event.preventDefault();
        const file = item.getAsFile();
        if (file) {
          captureEditorSelection();
          await insertImageBlob(file, 'Captura de clase');
        }
        return;
      }
    }
  };

  // Mover imagen seleccionada hacia arriba o hacia abajo entre párrafos/bloques
  const moveSelectedImage = (direction: 'up' | 'down') => {
    const editor = editorRef.current;
    if (!editor || !selectedImageEl || !editor.contains(selectedImageEl)) return;

    ensureParagraphsAroundImage(selectedImageEl);

    if (direction === 'up') {
      const prev = selectedImageEl.previousElementSibling;
      if (prev) {
        prev.parentNode?.insertBefore(selectedImageEl, prev);
      }
    } else {
      const next = selectedImageEl.nextElementSibling;
      if (next) {
        next.parentNode?.insertBefore(selectedImageEl, next.nextElementSibling);
      }
    }

    ensureParagraphsAroundImage(selectedImageEl);
    handleContentChange();
    setTimeout(() => {
      selectedImageEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      updateSelectedImagePosition();
    }, 30);
  };

  // Cambiar el tamaño visual de la imagen (50%, 75%, 100%)
  const resizeSelectedImage = (widthPercent: '50%' | '75%' | '100%') => {
    if (!selectedImageEl) return;
    selectedImageEl.style.width = widthPercent;
    selectedImageEl.style.maxWidth = widthPercent;
    selectedImageEl.style.margin = '1rem auto';
    handleContentChange();
    setTimeout(updateSelectedImagePosition, 30);
  };

  // Soporte Drag & Drop nativo para arrastrar imágenes con el mouse en PC
  const handleEditorDragStart = (event: React.DragEvent<HTMLDivElement>) => {
    const target = event.target;
    if (target instanceof HTMLImageElement) {
      draggedImageRef.current = target;
      setSelectedImageEl(target);
      event.dataTransfer.effectAllowed = 'move';
      try {
        event.dataTransfer.setData('text/plain', target.dataset.notebookImage || 'notebook-image');
      } catch {
        // Ignorar en navegadores restringidos
      }
    }
  };

  const handleEditorDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    if (!draggedImageRef.current && !event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = draggedImageRef.current ? 'move' : 'copy';

    if (sheetContainerRef.current) {
      const rect = sheetContainerRef.current.getBoundingClientRect();
      setDropIndicatorY(event.clientY - rect.top);
    }
  };

  const handleEditorDragLeave = () => {
    setDropIndicatorY(null);
  };

  const handleEditorDrop = async (event: React.DragEvent<HTMLDivElement>) => {
    setDropIndicatorY(null);
    const editor = editorRef.current;
    if (!editor) return;

    // Caso 1: Soltar un archivo de imagen desde la PC
    if (!draggedImageRef.current && event.dataTransfer.files && event.dataTransfer.files.length > 0) {
      const file = event.dataTransfer.files[0];
      if (file.type.startsWith('image/')) {
        event.preventDefault();
        await insertImageBlob(file, file.name);
      }
      return;
    }

    // Caso 2: Reordenar una imagen existente arrastrándola dentro del apunte
    const draggedImg = draggedImageRef.current;
    draggedImageRef.current = null;
    if (!draggedImg || !editor.contains(draggedImg)) return;

    event.preventDefault();
    const dropY = event.clientY;

    // Buscar el bloque hijo del editor más cercano a la coordenada Y donde se soltó el mouse
    const children = Array.from(editor.children).filter((el) => el !== draggedImg) as HTMLElement[];
    let inserted = false;

    for (const child of children) {
      const rect = child.getBoundingClientRect();
      const midY = rect.top + rect.height / 2;
      if (dropY < midY) {
        editor.insertBefore(draggedImg, child);
        inserted = true;
        break;
      }
    }

    if (!inserted) {
      editor.appendChild(draggedImg);
    }

    ensureParagraphsAroundImage(draggedImg);
    setSelectedImageEl(draggedImg);
    handleContentChange();
    setTimeout(updateSelectedImagePosition, 40);
  };

  const removeNotebookImage = async (image: HTMLImageElement): Promise<boolean> => {
    const imageId = image.dataset.notebookImage;
    if (!window.confirm('¿Eliminar esta foto del apunte?')) return false;

    try {
      if (imageId) {
        await deleteNotebookImage(imageId);
        const cachedUrl = imageUrlsRef.current.get(imageId);
        if (cachedUrl && cachedUrl.startsWith('blob:')) {
          URL.revokeObjectURL(cachedUrl);
        }
        imageUrlsRef.current.delete(imageId);
      }

      if (selectedImageEl === image) {
        setSelectedImageEl(null);
      }

      const parentBlock = image.parentElement;
      image.remove();
      if (
        parentBlock &&
        parentBlock !== editorRef.current &&
        !parentBlock.textContent?.trim() &&
        !parentBlock.querySelector('img')
      ) {
        parentBlock.remove();
      }
      handleContentChange();
      return true;
    } catch (error) {
      console.error('Error al eliminar una foto del cuaderno:', error);
      setImageError(error instanceof Error ? error.message : 'No se pudo eliminar la foto.');
      return false;
    }
  };

  const openImagePreview = (image: HTMLImageElement) => {
    const imageId = image.dataset.notebookImage || 'preview';
    const imageUrl = (imageId ? imageUrlsRef.current.get(imageId) : undefined) || image.src;
    if (!imageUrl) return;
    setImageZoom(1);
    setImagePreview({ id: imageId, url: imageUrl });
  };

  const dismissKeyboardForImage = (image: HTMLImageElement) => {
    const editor = editorRef.current;
    window.getSelection()?.removeAllRanges();
    if (editor) {
      editor.contentEditable = 'false';
      editor.blur();
    }
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setSelectedImageEl(image);
    setTimeout(updateSelectedImagePosition, 15);
  };

  const handleEditorPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    const target = event.target;
    const editor = editorRef.current;
    if (!editor) return;

    if (target instanceof HTMLImageElement) {
      if (event.pointerType === 'touch' || event.pointerType === 'pen') {
        // Evitar que Android WebView reactive el foco del contentEditable y abra el teclado virtual al tocar una imagen
        event.preventDefault();
        event.stopPropagation();
        dismissKeyboardForImage(target);
      } else {
        window.getSelection()?.removeAllRanges();
        setSelectedImageEl(target);
        setTimeout(updateSelectedImagePosition, 15);
      }
      return;
    }

    // Si toca texto (cualquier elemento que no sea imagen), habilitar edición inmediatamente para que el teclado funcione normal
    if (editor.contentEditable !== 'true') {
      editor.contentEditable = 'true';
    }
    if (selectedImageEl) {
      setSelectedImageEl(null);
    }
  };

  const handleEditorClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target;
    const editor = editorRef.current;
    if (target instanceof HTMLImageElement) {
      event.preventDefault();
      event.stopPropagation();
      window.getSelection()?.removeAllRanges();
      if (editor) {
        editor.blur();
      }
      setSelectedImageEl(target);
      setTimeout(updateSelectedImagePosition, 10);
      return;
    }

    if (editor && editor.contentEditable !== 'true') {
      editor.contentEditable = 'true';
    }
    if (selectedImageEl) {
      setSelectedImageEl(null);
    }
  };

  const handleEditorDoubleClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target;
    if (target instanceof HTMLImageElement) {
      event.preventDefault();
      openImagePreview(target);
    }
  };

  // Si el usuario hace clic en la zona blanca libre al final de la hoja (debajo del último texto o foto),
  // colocar el cursor automáticamente en un párrafo nuevo al final para que nunca tenga que presionar Enter antes.
  const handleSheetBackgroundClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (event.target !== sheetContainerRef.current && event.target !== scrollContainerRef.current) return;
    setSelectedImageEl(null);
    const editor = editorRef.current;
    if (!editor) return;

    if (editor.contentEditable !== 'true') {
      editor.contentEditable = 'true';
    }

    const lastChild = editor.lastElementChild;
    if (!lastChild || lastChild.tagName === 'IMG') {
      const p = document.createElement('p');
      p.appendChild(document.createElement('br'));
      editor.appendChild(p);
    }

    editor.focus();
    const selection = window.getSelection();
    if (selection && editor.lastElementChild) {
      const range = document.createRange();
      range.selectNodeContents(editor.lastElementChild);
      range.collapse(false);
      selection.removeAllRanges();
      selection.addRange(range);
    }
  };

  const handleEditorFocus = () => {
    if (editorRef.current) {
      const text = editorRef.current.innerText.trim();
      if (
        text.includes('Título del Tema') ||
        text === 'Comienza a escribir o resaltar tus ideas clave...' ||
        text.includes('Comienza a escribir o resaltar tus ideas clave...')
      ) {
        editorRef.current.innerHTML = '<p><br></p>';
        handleContentChange();
      }
    }
  };

  const executeCommand = (command: string, value: string | undefined = undefined) => {
    if (editorRef.current && editorRef.current.contentEditable !== 'true') {
      editorRef.current.contentEditable = 'true';
    }
    document.execCommand(command, false, value);
    if (editorRef.current) {
      editorRef.current.focus();
      handleContentChange();
    }
  };

  const applyHighlight = (colorHex: string) => {
    setActiveColor(colorHex);
    setShowColorPicker(false);

    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
      return;
    }

    const range = selection.getRangeAt(0);
    const selectedContent = range.extractContents();

    const mark = document.createElement('mark');
    mark.style.backgroundColor = colorHex;
    mark.style.padding = '2px 4px';
    mark.style.borderRadius = '4px';
    mark.style.fontWeight = '500';

    const paletteMatch = HIGHLIGHT_PALETTE.find((p) => p.hex.toLowerCase() === colorHex.toLowerCase());
    mark.style.color = paletteMatch ? paletteMatch.textColor : '#1E293B';

    mark.appendChild(selectedContent);
    range.insertNode(mark);

    selection.removeAllRanges();
    handleContentChange();
  };

  const removeHighlight = () => {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;

    const range = selection.getRangeAt(0);
    let container: Node | null = range.commonAncestorContainer;

    if (container.nodeType === Node.TEXT_NODE && container.parentElement) {
      container = container.parentElement;
    }

    if (container instanceof HTMLElement && container.tagName.toLowerCase() === 'mark') {
      const parent = container.parentNode;
      while (container.firstChild) {
        parent?.insertBefore(container.firstChild, container);
      }
      parent?.removeChild(container);
    } else {
      document.execCommand('removeFormat', false);
    }

    handleContentChange();
  };

  const handleManualSave = async () => {
    if (autoSaveTimeoutRef.current) clearTimeout(autoSaveTimeoutRef.current);
    setSaveStatus('saving');
    try {
      if (editorRef.current && onSave && initialNote) {
        await onSave({
          ...initialNote,
          title,
          contentHtml: getPersistableContent(),
          lastSaved: new Date(),
        });
      }
    } catch (err) {
      console.error('Error al guardar manualmente:', err);
    } finally {
      setSaveStatus('saved');
    }
  };

  const handleExportMarkdown = () => {
    if (!editorRef.current) return;

    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = editorRef.current.innerHTML;

    let md = `---
title: "${title || 'Apunte'}"
subject: "${initialNote?.subjectName || 'General'}"
notebook: "${initialNote?.notebookTitle || 'FocusTasks Notebook'}"
date: "${new Date().toISOString()}"
tags: [${(initialNote?.tags || ['FocusTasks']).map((t) => `"${t}"`).join(', ')}]
---

# ${title || 'Apunte sin título'}

`;

    let html = tempDiv.innerHTML;
    html = html.replace(/<h1>(.*?)<\/h1>/gi, '# $1\n\n');
    html = html.replace(/<h2>(.*?)<\/h2>/gi, '## $1\n\n');
    html = html.replace(/<h3>(.*?)<\/h3>/gi, '### $1\n\n');
    html = html.replace(/<strong>(.*?)<\/strong>/gi, '**$1**');
    html = html.replace(/<b>(.*?)<\/b>/gi, '**$1**');
    html = html.replace(/<em>(.*?)<\/em>/gi, '*$1*');
    html = html.replace(/<i>(.*?)<\/i>/gi, '*$1*');
    html = html.replace(/<mark.*?>(.*?)<\/mark>/gi, '==$1==');
    html = html.replace(/<blockquote>(.*?)<\/blockquote>/gi, '> $1\n\n');
    html = html.replace(/<li>(.*?)<\/li>/gi, '- $1\n');
    html = html.replace(/<ul>/gi, '\n');
    html = html.replace(/<\/ul>/gi, '\n');
    html = html.replace(/<p>(.*?)<\/p>/gi, '$1\n\n');
    html = html.replace(/<br\s*\/?>/gi, '\n');

    const cleanText = html.replace(/<[^>]+>/g, '');
    md += cleanText.trim();

    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `${(title || 'apunte').toLowerCase().replace(/[^a-z0-9]/gi, '_')}.md`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const handleExportPdf = async () => {
    if (!editorRef.current || isExportingPdf) return;

    setSelectedImageEl(null);
    setIsExportingPdf(true);
    setPdfExportError('');
    try {
      await exportNotebookPdf({
        title,
        notebookTitle: initialNote?.notebookTitle || 'Cuaderno FocusTasks',
        subjectName: initialNote?.subjectName || 'Materia General',
        subjectColor: initialNote?.subjectColor || '#008779',
        content: editorRef.current,
      });
    } catch (error) {
      console.error('Error al exportar el apunte a PDF:', error);
      setPdfExportError(error instanceof Error ? error.message : 'No se pudo generar el PDF.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div className="flex flex-col h-full w-full max-w-5xl mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-xl overflow-hidden transition-colors">
      {/* 1. Header Superior del Cuaderno */}
      <div className="flex flex-col gap-2.5 px-4 py-3 md:px-6 md:py-4 bg-slate-50/90 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex items-center gap-1.5 min-w-0 text-slate-700 dark:text-slate-200">
              <Bookmark
                className="w-4 h-4 shrink-0"
                style={{ color: initialNote?.subjectColor || '#008779' }}
              />
              <span className="text-xs md:text-sm font-bold truncate">
                {initialNote?.notebookTitle || 'Cuaderno'}
              </span>
            </div>

            {initialNote?.subjectName && initialNote.subjectName !== 'Materia General' && (
              <span
                className="text-[10px] md:text-xs font-semibold px-2 py-0.5 rounded-full truncate max-w-[140px] shrink-0"
                style={{
                  backgroundColor: `${initialNote.subjectColor}15`,
                  color: initialNote.subjectColor,
                  border: `1px solid ${initialNote.subjectColor}30`,
                }}
              >
                {initialNote.subjectName}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1">
              {saveStatus === 'saved' && (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span className="hidden sm:inline text-emerald-600 dark:text-emerald-400 font-semibold">
                    Guardado
                  </span>
                </>
              )}
              {saveStatus === 'saving' && (
                <>
                  <Clock className="w-3.5 h-3.5 text-amber-500 animate-spin" />
                  <span className="hidden sm:inline text-amber-500">Guardando...</span>
                </>
              )}
              {saveStatus === 'dirty' && (
                <span className="text-amber-600 dark:text-amber-400">• Pendiente</span>
              )}
            </div>

            <button
              onClick={() => void handleManualSave()}
              title="Guardar cambios ahora"
              className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition active:scale-95"
            >
              <Save className="w-4 h-4" />
            </button>

            <button
              onClick={handleExportMarkdown}
              title="Exportar a Markdown (.md)"
              className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-200/80 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-lg transition active:scale-95"
            >
              <FileText className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Markdown</span>
            </button>

            <button
              onClick={() => void handleExportPdf()}
              disabled={isExportingPdf}
              title="Descargar archivo PDF paginado sin cortar imágenes"
              aria-label={isExportingPdf ? 'Creando PDF' : 'Descargar PDF'}
              className="flex shrink-0 items-center gap-1 px-1.5 py-1.5 sm:px-2.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 rounded-lg shadow-sm transition active:scale-95 disabled:cursor-wait disabled:opacity-70"
            >
              <Download className={`w-3.5 h-3.5 ${isExportingPdf ? 'animate-bounce' : ''}`} />
              <span className="hidden sm:inline">{isExportingPdf ? 'Creando PDF…' : 'Descargar PDF'}</span>
            </button>
          </div>
        </div>

        <div className="pt-1">
          {isEditingTitle ? (
            <div className="flex items-center gap-2 w-full animate-fadeIn">
              <input
                autoFocus
                type="text"
                value={tempTitle}
                onChange={(e) => setTempTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleConfirmTitle();
                  if (e.key === 'Escape') handleCancelTitle();
                }}
                placeholder="Título del apunte..."
                className="flex-1 px-3 py-1.5 text-base md:text-lg font-bold rounded-xl border-2 border-focus-teal bg-white dark:bg-slate-800 text-slate-900 dark:text-white outline-none shadow-sm"
              />
              <button
                type="button"
                onClick={handleConfirmTitle}
                className="p-2 bg-focus-teal hover:bg-teal-700 text-white rounded-xl shadow-sm active:scale-95 transition"
                title="Guardar nombre"
              >
                <Check className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleCancelTitle}
                className="p-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl active:scale-95 transition"
                title="Cancelar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 group">
              <h1 className="text-lg md:text-xl font-extrabold text-slate-900 dark:text-white tracking-tight truncate">
                {title || 'Nuevo Apunte'}
              </h1>
              <button
                onClick={() => {
                  setTempTitle(title || 'Nuevo Apunte');
                  setIsEditingTitle(true);
                }}
                title="Cambiar título del apunte"
                className="flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-500 hover:text-focus-teal hover:bg-teal-50 dark:hover:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 transition active:scale-95 shrink-0"
              >
                <Edit2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Renombrar</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 2. Barra de Herramientas de Edición & Resaltado */}
      <div className="flex flex-col gap-2 px-3 md:px-4 py-2 bg-slate-100/90 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1">
          <button
            onClick={() => executeCommand('bold')}
            className="p-2 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition"
            title="Negrita"
          >
            <Bold className="w-4 h-4" />
          </button>
          <button
            onClick={() => executeCommand('italic')}
            className="p-2 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition"
            title="Cursiva"
          >
            <Italic className="w-4 h-4" />
          </button>
          <button
            onClick={() => executeCommand('underline')}
            className="p-2 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition"
            title="Subrayado"
          >
            <Underline className="w-4 h-4" />
          </button>
          <button
            onClick={() => executeCommand('strikeThrough')}
            className="p-2 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition"
            title="Tachado"
          >
            <Strikethrough className="w-4 h-4" />
          </button>

          <div className="w-[1px] h-5 bg-slate-300 dark:bg-slate-700 mx-1.5" />

          <button
            onClick={() => executeCommand('formatBlock', '<h2>')}
            className="p-2 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition text-xs font-bold"
            title="Título H2"
          >
            <Heading1 className="w-4 h-4" />
          </button>
          <button
            onClick={() => executeCommand('formatBlock', '<h3>')}
            className="p-2 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition text-xs font-bold"
            title="Subtítulo H3"
          >
            <Heading2 className="w-4 h-4" />
          </button>

          <div className="w-[1px] h-5 bg-slate-300 dark:bg-slate-700 mx-1.5" />

          <button
            onClick={() => executeCommand('insertUnorderedList')}
            className="p-2 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition"
            title="Lista con viñetas"
          >
            <List className="w-4 h-4" />
          </button>
          <button
            onClick={() => executeCommand('insertOrderedList')}
            className="p-2 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition"
            title="Lista numerada"
          >
            <ListOrdered className="w-4 h-4" />
          </button>
          <button
            onClick={() => executeCommand('formatBlock', '<blockquote>')}
            className="p-2 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition"
            title="Cita destacada"
          >
            <Quote className="w-4 h-4" />
          </button>

          <div className="w-[1px] h-5 bg-slate-300 dark:bg-slate-700 mx-1.5" />

          {/* Selector de Resaltado con Colores */}
          <div className="relative">
            <div className="flex items-center bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-0.5 shadow-sm">
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => applyHighlight(activeColor)}
                className="flex items-center space-x-1.5 px-2.5 py-2 rounded hover:bg-slate-100 dark:hover:bg-slate-700 transition"
                title="Resaltar selección"
              >
                <Highlighter className="w-4 h-4" style={{ color: activeColor }} />
                <span
                  className="w-3.5 h-3.5 rounded-full border border-black/20"
                  style={{ backgroundColor: activeColor }}
                />
              </button>
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => setShowColorPicker(!showColorPicker)}
                className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded transition"
                aria-label="Elegir color de resaltado"
                aria-expanded={showColorPicker}
              >
                <ChevronDown className="w-3 h-3" />
              </button>
            </div>

            {showColorPicker && (
              <div className="absolute top-full left-0 mt-2 p-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-50 flex flex-wrap items-center justify-center gap-1.5 w-max max-w-[calc(100vw-2rem)]">
                {HIGHLIGHT_PALETTE.map((item) => (
                  <button
                    type="button"
                    key={item.name}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => applyHighlight(item.hex)}
                    title={`Resaltar ${item.name}`}
                    aria-label={`Resaltar ${item.name}`}
                    aria-pressed={activeColor === item.hex}
                    className="w-8 h-8 shrink-0 rounded-full border-2 transition-transform hover:scale-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
                    style={{
                      backgroundColor: item.hex,
                      borderColor: activeColor === item.hex ? '#0F172A' : item.border,
                      boxShadow: activeColor === item.hex ? 'inset 0 0 0 2px white' : undefined,
                    }}
                  />
                ))}
                <div className="w-[1px] h-5 bg-slate-300 dark:bg-slate-600" />
                <button
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={removeHighlight}
                  className="px-2 py-1.5 text-xs text-rose-600 dark:text-rose-400 hover:underline font-medium whitespace-nowrap"
                >
                  Quitar
                </button>
              </div>
            )}
          </div>

          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            aria-label="Seleccionar foto del dispositivo"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              void handleImageSelected(file);
            }}
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            aria-label="Tomar foto del ejercicio"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              void handleImageSelected(file);
            }}
          />
          <button
            type="button"
            onMouseDown={(event) => {
              event.preventDefault();
              captureEditorSelection();
            }}
            onClick={() => galleryInputRef.current?.click()}
            disabled={isAddingImage}
            className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 transition"
            aria-label="Subir foto del apunte"
            title="Elegir una foto del dispositivo (también puedes pegar con Ctrl+V)"
          >
            <ImagePlus className="w-4 h-4 text-teal-700 dark:text-teal-300" />
            <span>{isAddingImage ? 'Optimizando…' : 'Foto'}</span>
          </button>
          <button
            type="button"
            onMouseDown={(event) => {
              event.preventDefault();
              captureEditorSelection();
            }}
            onClick={() => cameraInputRef.current?.click()}
            disabled={isAddingImage}
            className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 transition"
            aria-label="Tomar foto del ejercicio"
            title="Tomar una foto con la cámara"
          >
            <Camera className="w-4 h-4 text-teal-700 dark:text-teal-300" />
            <span>Cámara</span>
          </button>

          {/* Botón para mostrar/ocultar guías visuales de hojas A4 */}
          <button
            type="button"
            onClick={() => setShowPageGuides((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold border rounded-lg transition ${
              showPageGuides
                ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border-teal-300 dark:border-teal-800'
                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-300 dark:border-slate-700'
            }`}
            title="Mostrar u ocultar divisiones de hojas A4"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>
              {pageCount} {pageCount === 1 ? 'Hoja' : 'Hojas'}
            </span>
          </button>
        </div>

        {/* Métricas de lectura */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] md:text-xs text-slate-500 dark:text-slate-400 font-medium">
          <span>{stats.words} palabras</span>
          <span>•</span>
          <span>{stats.chars} caracteres</span>
          <span>•</span>
          <span className="flex items-center space-x-1">
            <Clock className="w-3 h-3 text-teal-600 dark:text-teal-400" />
            <span>~{stats.readingTime} min</span>
          </span>
        </div>
        {imageError && (
          <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
            {imageError}
          </p>
        )}
        {pdfExportError && (
          <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
            {pdfExportError}
          </p>
        )}
      </div>

      {/* 3. Área de Contenido Enriquecido con Sistema de Hojas Auto-Expansible y Movimiento de Imágenes */}
      <div
        ref={scrollContainerRef}
        onClick={handleSheetBackgroundClick}
        className="flex-1 overflow-y-auto bg-slate-100/70 dark:bg-slate-950/60 p-3 sm:p-6 md:p-8 focus-within:ring-0"
      >
        <div
          ref={sheetContainerRef}
          onClick={handleSheetBackgroundClick}
          style={{
            minHeight: `${pageCount * VISUAL_PAGE_HEIGHT_PX + 240}px`,
          }}
          className="relative mx-auto w-full max-w-[794px] bg-white dark:bg-slate-900 rounded-2xl shadow-md border border-slate-200/90 dark:border-slate-800 px-6 sm:px-12 pt-8 pb-60 transition-all"
        >
          {/* Indicador deHoja 1 en la esquina superior derecha */}
          {showPageGuides && (
            <div
              data-page-guide="true"
              className="pointer-events-none select-none absolute top-2.5 right-4 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800/80 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700"
            >
              Hoja 1 de {pageCount}
            </div>
          )}

          {/* Guías horizontales divisoras de cada Hoja A4 */}
          {showPageGuides &&
            Array.from({ length: Math.max(0, pageCount - 1) }).map((_, idx) => {
              const pageNumber = idx + 1;
              const topPx = pageNumber * VISUAL_PAGE_HEIGHT_PX;
              return (
                <div
                  key={`page-break-${pageNumber}`}
                  data-page-guide="true"
                  style={{ top: `${topPx}px` }}
                  className="pointer-events-none select-none absolute left-0 right-0 z-10 flex items-center justify-between px-4 -translate-y-1/2"
                >
                  <div className="flex-1 border-t-2 border-dashed border-teal-500/35 dark:border-teal-400/30" />
                  <span className="mx-3 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-teal-50 dark:bg-slate-800 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800 shadow-sm">
                    Fin Hoja {pageNumber} • Inicio Hoja {pageNumber + 1}
                  </span>
                  <div className="flex-1 border-t-2 border-dashed border-teal-500/35 dark:border-teal-400/30" />
                </div>
              );
            })}

          {/* Línea indicadora al arrastrar una imagen con el mouse */}
          {dropIndicatorY !== null && (
            <div
              data-page-guide="true"
              style={{ top: `${dropIndicatorY}px` }}
              className="pointer-events-none absolute left-6 right-6 z-30 flex items-center"
            >
              <div className="w-3 h-3 rounded-full bg-focus-teal -ml-1.5 shadow" />
              <div className="flex-1 h-1 bg-focus-teal rounded-full shadow" />
              <span className="ml-2 px-2 py-0.5 text-[10px] font-bold bg-focus-teal text-white rounded shadow">
                Soltar imagen aquí
              </span>
            </div>
          )}

          {/* Barra flotante de controles cuando se selecciona una imagen (Mover arriba/abajo, Tamaño, Ampliar, Borrar) */}
          {selectedImageEl && selectedImageRect && (
            <div
              data-page-guide="true"
              style={{
                top: `${selectedImageRect.top}px`,
                left: `${selectedImageRect.left}px`,
              }}
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onClick={(e) => e.stopPropagation()}
              className="absolute z-30 flex flex-wrap items-center gap-1 px-2 py-1.5 rounded-xl bg-slate-900/95 text-white shadow-xl border border-slate-700 backdrop-blur-sm animate-fadeIn"
            >
              <button
                type="button"
                onClick={() => moveSelectedImage('up')}
                className="flex items-center gap-1 px-2 py-1 text-xs font-semibold rounded-lg hover:bg-white/15 transition"
                title="Mover imagen hacia arriba"
              >
                <ArrowUp className="w-3.5 h-3.5 text-teal-400" />
                <span>Subir</span>
              </button>
              <button
                type="button"
                onClick={() => moveSelectedImage('down')}
                className="flex items-center gap-1 px-2 py-1 text-xs font-semibold rounded-lg hover:bg-white/15 transition"
                title="Mover imagen hacia abajo"
              >
                <ArrowDown className="w-3.5 h-3.5 text-teal-400" />
                <span>Bajar</span>
              </button>

              <div className="w-[1px] h-4 bg-slate-700 mx-0.5" />

              <button
                type="button"
                onClick={() => resizeSelectedImage('50%')}
                className="px-1.5 py-1 text-[11px] font-bold rounded hover:bg-white/15 transition"
                title="Tamaño pequeño (50%)"
              >
                50%
              </button>
              <button
                type="button"
                onClick={() => resizeSelectedImage('75%')}
                className="px-1.5 py-1 text-[11px] font-bold rounded hover:bg-white/15 transition"
                title="Tamaño mediano (75%)"
              >
                75%
              </button>
              <button
                type="button"
                onClick={() => resizeSelectedImage('100%')}
                className="px-1.5 py-1 text-[11px] font-bold rounded hover:bg-white/15 transition"
                title="Tamaño completo (100%)"
              >
                100%
              </button>

              <div className="w-[1px] h-4 bg-slate-700 mx-0.5" />

              <button
                type="button"
                onClick={() => openImagePreview(selectedImageEl)}
                className="flex items-center gap-1 px-2 py-1 text-xs font-semibold rounded-lg hover:bg-white/15 transition"
                title="Ver imagen en pantalla completa"
              >
                <Maximize2 className="w-3.5 h-3.5 text-sky-400" />
                <span className="hidden sm:inline">Ampliar</span>
              </button>

              <button
                type="button"
                onClick={() => void removeNotebookImage(selectedImageEl)}
                className="flex items-center gap-1 px-2 py-1 text-xs font-semibold text-rose-400 rounded-lg hover:bg-rose-500/20 transition"
                title="Eliminar imagen"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Editor ContentEditable */}
          <div
            ref={editorRef}
            contentEditable
            onFocus={handleEditorFocus}
            onInput={handleContentChange}
            onPaste={(event) => void handleEditorPaste(event)}
            onPointerDown={handleEditorPointerDown}
            onClick={handleEditorClick}
            onDoubleClick={handleEditorDoubleClick}
            onDragStart={handleEditorDragStart}
            onDragOver={handleEditorDragOver}
            onDragLeave={handleEditorDragLeave}
            onDrop={(event) => void handleEditorDrop(event)}
            data-placeholder="Haz clic aquí y comienza a redactar tus apuntes (la hoja crecerá automáticamente a medida que escribas o pegues fotos)..."
            className="prose prose-slate dark:prose-invert max-w-none min-h-[760px] pb-32 outline-none text-slate-800 dark:text-slate-100 leading-relaxed font-sans
              empty:before:content-[attr(data-placeholder)] empty:before:text-slate-400 dark:empty:before:text-slate-500 empty:before:pointer-events-none empty:before:block
              prose-h2:text-2xl prose-h2:font-bold prose-h2:text-teal-950 dark:prose-h2:text-teal-200 prose-h2:border-b prose-h2:border-teal-100 dark:prose-h2:border-teal-900/60 prose-h2:pb-2
              prose-h3:text-xl prose-h3:font-semibold prose-h3:text-slate-800 dark:prose-h3:text-slate-200
              prose-blockquote:border-l-4 prose-blockquote:border-teal-600 prose-blockquote:bg-teal-50/50 dark:prose-blockquote:bg-teal-950/20 prose-blockquote:py-1 prose-blockquote:px-4 prose-blockquote:rounded-r-lg prose-blockquote:italic
              prose-ul:list-disc prose-ol:list-decimal selection:bg-teal-200 selection:text-teal-900"
            spellCheck={false}
          />
        </div>
      </div>

      {/* 4. Pie de Página con Atajos y Branding */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-2.5 bg-slate-50 dark:bg-slate-950/80 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-400">
        <div className="flex items-center space-x-2">
          <Sparkles className="w-3.5 h-3.5 text-teal-600" />
          <span>
            Auto-expansión de hojas activa • Sincronización de fotos PC/Android • Clic o arrastra una foto para moverla
          </span>
        </div>
        <div>Exportación PDF inteligente (sin cortar fotos entre hojas)</div>
      </div>

      {imagePreview &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex flex-col overflow-hidden bg-black/95 text-white"
            style={{
              paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.5rem)',
              paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 0.5rem)',
            }}
            role="dialog"
            aria-modal="true"
            aria-label="Vista ampliada de la foto"
            onClick={(event) => {
              if (event.target === event.currentTarget) closeImagePreview();
            }}
          >
            <div className="shrink-0 bg-black/50 px-3 py-2 sm:px-4 sm:py-3">
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate text-sm font-medium">Foto del apunte</span>
                <button
                  type="button"
                  onClick={closeImagePreview}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg hover:bg-white/15"
                  aria-label="Volver al cuaderno"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="mt-1 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => changeImageZoom(-0.5)}
                  disabled={imageZoom <= 1}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-white/15 disabled:opacity-40"
                  aria-label="Alejar foto"
                >
                  <ZoomOut className="w-5 h-5" />
                </button>
                <span className="min-w-12 text-center text-xs">{Math.round(imageZoom * 100)}%</span>
                <button
                  type="button"
                  onClick={() => changeImageZoom(0.5)}
                  disabled={imageZoom >= 4}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-white/15 disabled:opacity-40"
                  aria-label="Ampliar foto"
                >
                  <ZoomIn className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div
              ref={previewViewportRef}
              className="flex min-h-0 flex-1 items-center justify-center overflow-hidden p-4"
            >
              <img
                ref={previewImageRef}
                src={imagePreview.url}
                alt="Foto ampliada del apunte"
                onWheel={(event) => {
                  if (event.deltaY === 0) return;
                  changeImageZoom(event.deltaY < 0 ? 0.25 : -0.25);
                }}
                onPointerDown={handlePreviewPointerDown}
                onPointerMove={handlePreviewPointerMove}
                onPointerUp={handlePreviewPointerUp}
                onPointerCancel={handlePreviewPointerUp}
                className="max-h-full max-w-full select-none object-contain"
                style={{
                  transform: `translate3d(${imagePan.x}px, ${imagePan.y}px, 0) scale(${imageZoom})`,
                  transformOrigin: 'center',
                  touchAction: imageZoom > 1 ? 'none' : 'pan-x pan-y',
                  cursor: imageZoom > 1 ? 'grab' : 'zoom-in',
                }}
              />
            </div>
            <p className="shrink-0 px-3 py-2 text-center text-xs text-white/70">
              {imageZoom > 1 ? 'Arrastra la foto para moverla' : 'Usa + o − para ampliar'}
              {' · '}Atrás o Esc para volver
            </p>
          </div>,
          document.body
        )}
    </div>
  );
};

export default NotebookEditor;
