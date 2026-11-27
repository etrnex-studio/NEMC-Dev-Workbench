/** 把图片按目标尺寸等比铺满、居中裁切，输出 PNG；图片无法加载时返回 null。 */
export function fitImage(
  url: string,
  size: { width: number; height: number }
): Promise<Uint8Array | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = size.width
      canvas.height = size.height
      const ctx = canvas.getContext('2d')
      if (!ctx) return resolve(null)
      const scale = Math.max(size.width / img.width, size.height / img.height)
      const w = img.width * scale
      const h = img.height * scale
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(img, (size.width - w) / 2, (size.height - h) / 2, w, h)
      canvas.toBlob((blob) => {
        if (!blob) return resolve(null)
        void blob.arrayBuffer().then((buffer) => resolve(new Uint8Array(buffer)))
      }, 'image/png')
    }
    img.onerror = () => resolve(null)
    img.src = url
  })
}
