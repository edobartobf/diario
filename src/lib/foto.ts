// Foto allegate alle note: prima di cifrarle e caricarle si riducono (lato lungo 2000 px, JPEG, 200–600 KB).

const LATO_MASSIMO = 2000
const QUALITA = 0.82


/** Lato lungo al massimo `lato` px, senza ingrandire. */
export function misureRidotte(larghezza: number, altezza: number, lato = LATO_MASSIMO): { larghezza: number; altezza: number } {
  const scala = Math.min(1, lato / Math.max(larghezza, altezza))
  return { larghezza: Math.round(larghezza * scala), altezza: Math.round(altezza * scala) }
}

async function apriImmagine(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  try {
    // rispetta la rotazione salvata dalla fotocamera (EXIF)
    return await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    const url = URL.createObjectURL(file)
    try {
      const img = new Image()
      img.src = url
      await img.decode()
      return img
    } finally {
      URL.revokeObjectURL(url)
    }
  }
}

/** Riduce una foto per il caricamento. */
export async function riduciFoto(file: Blob): Promise<Blob> {
  let img: ImageBitmap | HTMLImageElement
  try {
    img = await apriImmagine(file)
  } catch {
    throw new Error('Non riesco a leggere questa immagine: prova con un’altra foto')
  }
  const { larghezza, altezza } = misureRidotte(img.width, img.height)
  const tela = document.createElement('canvas')
  tela.width = larghezza
  tela.height = altezza
  tela.getContext('2d')!.drawImage(img, 0, 0, larghezza, altezza)
  if ('close' in img) img.close()
  const blob = await new Promise<Blob | null>((ok) => tela.toBlob(ok, 'image/jpeg', QUALITA))
  if (!blob) throw new Error('Non riesco a preparare la foto')
  return blob
}
