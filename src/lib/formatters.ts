export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, exp);
  return `${val >= 100 || exp === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[exp]}`;
}

export function formatMB(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  return `${mb >= 100 ? mb.toFixed(0) : mb.toFixed(1)} MB`;
}

export function formatDateShort(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toISOString().slice(0, 10);
}

export function formatTimestamp(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
}

export function sanitizeExternalUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function getExternalUrlHost(url: string | null | undefined): string | null {
  const safe = sanitizeExternalUrl(url);
  if (!safe) return null;
  try {
    return new URL(safe).hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
}

export function getExtensionCategory(ext: string): string {
  const e = ext.toLowerCase();
  if (e === '.link') return 'EXTERNAL LINK';
  if (e === '.toe' || e === '.tox') return 'TOUCHDESIGNER';
  if (e === '.avc' || e === '.avp') return 'RESOLUME';
  if (e === '.glsl' || e === '.html' || e === '.js') return 'CODE / SHADER';
  if (['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(e)) return 'IMAGE';
  if (['.mp4', '.webm', '.mov'].includes(e)) return 'VIDEO';
  if (['.wav', '.mp3'].includes(e)) return 'AUDIO';
  if (['.obj', '.fbx', '.glb'].includes(e)) return '3D MESH';
  if (['.zip', '.rar'].includes(e)) return 'ARCHIVE';
  if (['.pdf', '.txt'].includes(e)) return 'DOCUMENT';
  return 'FILE';
}

const IMAGE_PREVIEW_EXTS = ['.png', '.jpg', '.jpeg', '.webp', '.gif'];
const VIDEO_PREVIEW_EXTS = ['.mp4', '.webm'];

export function isNativeImageExtension(ext: string): boolean {
  return IMAGE_PREVIEW_EXTS.includes(ext.toLowerCase());
}

export function isNativeVideoExtension(ext: string): boolean {
  return VIDEO_PREVIEW_EXTS.includes(ext.toLowerCase());
}

export function fileHasPreviewMedia(file: {
  extension: string;
  preview_storage_path: string | null;
}): boolean {
  return (
    Boolean(file.preview_storage_path) ||
    isNativeImageExtension(file.extension) ||
    isNativeVideoExtension(file.extension)
  );
}

export function filePreviewIsVideo(file: {
  extension: string;
  preview_storage_path: string | null;
  preview_mime_type: string | null;
}): boolean {
  if (file.preview_storage_path) {
    return (
      Boolean(file.preview_mime_type?.startsWith('video/')) ||
      /\.(mp4|webm|mov)$/i.test(file.preview_storage_path)
    );
  }
  return isNativeVideoExtension(file.extension);
}
