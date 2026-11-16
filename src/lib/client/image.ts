/** Nén ảnh về JPEG ≤ maxSide px, chất lượng q; kèm dòng đóng dấu thời gian (tuỳ chọn). */
export async function compressImage(file: Blob, { maxSide = 1080, q = 0.72, label }: { maxSide?: number; q?: number; label?: string } = {}): Promise<string> {
  const bmp = await createImageBitmap(file).catch(async () => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  });
  const w0 = (bmp as any).width as number, h0 = (bmp as any).height as number;
  const r = Math.min(1, maxSide / Math.max(w0, h0));
  const w = Math.round(w0 * r), h = Math.round(h0 * r);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  g.drawImage(bmp as CanvasImageSource, 0, 0, w, h);
  if (label) {
    const fs = Math.max(14, Math.round(w / 32));
    g.fillStyle = "rgba(0,0,0,.55)";
    g.fillRect(0, h - fs * 2, w, fs * 2);
    g.fillStyle = "#fff";
    g.font = `600 ${fs}px system-ui, sans-serif`;
    g.fillText(label, fs * 0.6, h - fs * 0.65);
  }
  return c.toDataURL("image/jpeg", q);
}
