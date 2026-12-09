import { useEffect, useState } from 'react';
import QR from 'qrcode';

export function QRCodeImage({ value, size = 240 }: { value: string; size?: number }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    QR.toDataURL(value, { width: size * 2, margin: 1, color: { dark: '#0B1020', light: '#EEF2FF' }, errorCorrectionLevel: 'M' })
      .then(setSrc)
      .catch(() => setSrc(''));
  }, [value, size]);
  return src ? (
    <img src={src} width={size} height={size} alt={`QR code to join: ${value}`} className="rounded-2xl" style={{ imageRendering: 'pixelated' }} />
  ) : (
    <div style={{ width: size, height: size }} className="rounded-2xl bg-bg3 animate-pulse" />
  );
}
