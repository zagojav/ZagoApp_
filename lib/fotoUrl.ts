// Entrega de foto de perfil: só a URL, sem tocar no envio (upload_preset do
// Cloudinary não muda aqui — ver services/cloudinary.ts).

/**
 * Acrescenta f_auto,q_auto (formato e qualidade automáticos) numa URL de
 * entrega do Cloudinary. Sem isso, a foto sempre baixa no formato original
 * (JPEG grande), mesmo quando o navegador aceita AVIF/WebP bem menor. URLs
 * que não são do Cloudinary (ou que já têm transformação) voltam sem mudança.
 */
export function otimizarFotoCloudinary(url: string | null | undefined): string | null {
  if (!url) return null;
  const marcador = '/image/upload/';
  const i = url.indexOf(marcador);
  if (i === -1 || url.includes('f_auto') || url.includes('q_auto')) return url;
  const inicio = i + marcador.length;
  return `${url.slice(0, inicio)}f_auto,q_auto/${url.slice(inicio)}`;
}
