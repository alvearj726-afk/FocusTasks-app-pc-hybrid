const DATABASE_NAME = 'focustasks-notebook-images';
const STORE_NAME = 'images';
const DATABASE_VERSION = 1;

let databasePromise: Promise<IDBDatabase> | null = null;

const openDatabase = (): Promise<IDBDatabase> => {
  if (!('indexedDB' in window)) {
    return Promise.reject(new Error('Este navegador no permite guardar fotos en el dispositivo.'));
  }

  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);

      request.onupgradeneeded = () => {
        request.result.createObjectStore(STORE_NAME);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        databasePromise = null;
        reject(request.error ?? new Error('No se pudo abrir el almacenamiento de fotos.'));
      };
      request.onblocked = () => {
        databasePromise = null;
        reject(new Error('Cierra otras pestañas de FocusTasks e inténtalo de nuevo.'));
      };
    });
  }

  return databasePromise;
};

/**
 * Comprime cualquier imagen (Archivo o captura pegada) a un JPEG optimizado
 * para que sincronice rápido con Supabase entre PC y Android sin saturar la memoria.
 */
export const compressImageBlob = async (
  source: Blob,
  maxDimension = 1100,
  quality = 0.78
): Promise<{ dataUrl: string; blob: Blob }> => {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(source);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      try {
        let width = img.naturalWidth || img.width || 800;
        let height = img.naturalHeight || img.height || 600;

        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('No se pudo procesar la imagen.'));
          return;
        }

        // Fondo blanco para capturas con transparencia al convertir a JPEG
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        canvas.toBlob(
          (compressedBlob) => {
            if (!compressedBlob) {
              reject(new Error('No se pudo comprimir la imagen.'));
              return;
            }
            resolve({ dataUrl, blob: compressedBlob });
          },
          'image/jpeg',
          quality
        );
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('No se pudo leer el archivo de imagen.'));
    };
    img.src = objectUrl;
  });
};

export const saveNotebookImage = async (image: Blob): Promise<string> => {
  const id = crypto.randomUUID ? crypto.randomUUID() : `img-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  try {
    const database = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).put(image, id);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error('No se pudo guardar la foto.'));
      transaction.onabort = () => reject(transaction.error ?? new Error('Se canceló el guardado de la foto.'));
    });
  } catch (err) {
    console.warn('IndexedDB fallback warning:', err);
  }

  return id;
};

export const getNotebookImage = async (id: string): Promise<Blob | null> => {
  try {
    const database = await openDatabase();
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, 'readonly');
      const request = transaction.objectStore(STORE_NAME).get(id);
      request.onsuccess = () => resolve(request.result instanceof Blob ? request.result : null);
      request.onerror = () => reject(request.error ?? new Error('No se pudo leer una foto guardada.'));
    });
  } catch {
    return null;
  }
};

export const deleteNotebookImage = async (id: string): Promise<void> => {
  try {
    const database = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).delete(id);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error('No se pudo borrar la foto.'));
      transaction.onabort = () => reject(transaction.error ?? new Error('Se canceló el borrado de la foto.'));
    });
  } catch (err) {
    console.warn('Error borrando imagen de IndexedDB:', err);
  }
};
