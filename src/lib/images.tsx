import { useEffect, useState } from 'react'
import { fileUrl, putFile } from './files'
import { uid } from './store'

/** Shrinks a photo to at most `max` px on the long side and stores it in IndexedDB. */
export async function storeImage(file: File, max = 1800): Promise<string> {
  const bmp = await createImageBitmap(file)
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * k)
  c.height = Math.round(bmp.height * k)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/jpeg', 0.82))
  const id = `img-${uid()}`
  await putFile(id, blob)
  return `idb:${id}`
}

export function useImage(src?: string) {
  const [url, setUrl] = useState<string | undefined>(src && !src.startsWith('idb:') ? src : undefined)
  useEffect(() => {
    if (!src) return setUrl(undefined)
    if (!src.startsWith('idb:')) return setUrl(src)
    let live = true
    fileUrl(src.slice(4)).then((u) => live && setUrl(u))
    return () => {
      live = false
    }
  }, [src])
  return url
}

export function Pic({ src, alt = '', className }: { src?: string; alt?: string; className?: string }) {
  const url = useImage(src)
  return url ? <img src={url} alt={alt} className={className} /> : <span className={`pic-wait ${className || ''}`} aria-hidden="true" />
}
