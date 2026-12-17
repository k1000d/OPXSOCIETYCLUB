import { getAnonKey, getEdgeFunctionUrl, isSupabaseConfigured } from './supabaseClient';
import { ArchiveFile, StorageStats } from '../types/platform';

export interface UploadRequestInput {
  folderId: string;
  file: File;
  title?: string;
  description?: string;
  contributorName?: string;
  externalUrl?: string | null;
  previewFile?: File | null;
  sessionToken: string;
  onProgress?: (percent: number) => void;
}

export interface UploadResult {
  file: ArchiveFile;
  stats: StorageStats;
}

export interface SignedMediaResult {
  downloadUrl: string | null;
  previewUrl: string | null;
  expiresInSeconds: number;
}

/**
 * Modular StorageProvider interface.
 * UI components depend strictly on this interface so Supabase Storage can be
 * replaced with Cloudflare R2 or any S3-compatible provider without redesigning the UI.
 */
export interface StorageProvider {
  uploadFile(input: UploadRequestInput): Promise<UploadResult>;
  uploadPreviewForFile(
    fileId: string,
    previewFile: File,
    sessionToken: string,
    onProgress?: (percent: number) => void,
  ): Promise<UploadResult>;
  removePreviewForFile(fileId: string, sessionToken: string): Promise<UploadResult>;
  getSignedAccess(
    fileId: string,
    action: 'download' | 'preview',
    sessionToken: string | null,
  ): Promise<SignedMediaResult>;
}

async function callEdgeFunction<T>(
  name: string,
  body: unknown,
  sessionToken: string | null,
): Promise<T> {
  if (!isSupabaseConfigured) {
    throw new Error('External infrastructure is not configured. Connect Supabase first.');
  }
  const url = getEdgeFunctionUrl(name);
  const anonKey = getAnonKey();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    apikey: anonKey,
    Authorization: `Bearer ${anonKey}`,
  };
  if (sessionToken) {
    headers['x-collective-session'] = sessionToken;
  }

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  const payload = await res.json().catch(() => ({}));
  if (res.status === 401 && sessionToken && name !== 'auth-session') {
    window.dispatchEvent(new CustomEvent('collective-session-invalidated'));
  }
  if (!res.ok) {
    throw new Error(payload?.error || `Request failed (${res.status})`);
  }
  return payload as T;
}

function uploadBlobWithProgress(
  signedUrl: string,
  file: File,
  onProgress?: (loaded: number, total: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', signedUrl, true);
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && onProgress) {
        onProgress(ev.loaded, ev.total);
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        reject(new Error(`Storage upload failed with HTTP ${xhr.status}`));
      }
    };
    xhr.onerror = () => reject(new Error('Network error during file upload'));
    xhr.send(file);
  });
}

export class SupabaseStorageProvider implements StorageProvider {
  async uploadFile(input: UploadRequestInput): Promise<UploadResult> {
    const {
      folderId,
      file,
      title,
      description,
      contributorName,
      externalUrl,
      previewFile,
      sessionToken,
      onProgress,
    } = input;

    // 1. Server-side validation, atomic quota reservation & signed upload URL issuance
    const signed = await callEdgeFunction<{
      fileId: string;
      mainUpload: { signedUrl: string };
      previewUpload: { signedUrl: string } | null;
    }>(
      'storage-sign-upload',
      {
        folderId,
        fileName: file.name,
        fileSize: file.size,
        mimeType: file.type || 'application/octet-stream',
        title,
        description,
        contributorName,
        externalUrl: externalUrl || null,
        previewFileName: previewFile?.name || null,
        previewSize: previewFile?.size || 0,
        previewMimeType: previewFile?.type || null,
      },
      sessionToken,
    );

    const totalBytes = file.size + (previewFile?.size || 0);
    let mainLoaded = 0;
    let previewLoaded = 0;

    const emitProgress = () => {
      if (onProgress && totalBytes > 0) {
        onProgress(Math.min(99, Math.round(((mainLoaded + previewLoaded) / totalBytes) * 100)));
      }
    };

    try {
      await uploadBlobWithProgress(signed.mainUpload.signedUrl, file, (loaded) => {
        mainLoaded = loaded;
        emitProgress();
      });

      if (previewFile && signed.previewUpload) {
        await uploadBlobWithProgress(signed.previewUpload.signedUrl, previewFile, (loaded) => {
          previewLoaded = loaded;
          emitProgress();
        });
      }

      // 2. Confirm object metadata on server & release quota reservation
      const completed = await callEdgeFunction<UploadResult>(
        'storage-complete-upload',
        { fileId: signed.fileId, aborted: false },
        sessionToken,
      );
      if (onProgress) onProgress(100);
      return completed;
    } catch (err) {
      // Clean up pending record & quota reservation if upload failed
      await callEdgeFunction(
        'storage-complete-upload',
        { fileId: signed.fileId, aborted: true },
        sessionToken,
      ).catch(() => {});
      throw err;
    }
  }

  async createExternalLinkEntry(input: {
    folderId: string;
    externalUrl: string;
    title?: string;
    description?: string;
    contributorName?: string;
    sessionToken: string;
  }): Promise<UploadResult> {
    return callEdgeFunction<UploadResult>(
      'storage-sign-upload',
      {
        folderId: input.folderId,
        fileName: '',
        fileSize: 0,
        title: input.title,
        description: input.description,
        contributorName: input.contributorName,
        externalUrl: input.externalUrl,
      },
      input.sessionToken,
    );
  }

  async uploadPreviewForFile(
    fileId: string,
    previewFile: File,
    sessionToken: string,
    onProgress?: (percent: number) => void,
  ): Promise<UploadResult> {
    const signed = await callEdgeFunction<{
      previewUpload: { signedUrl: string };
      previewStoragePath: string;
    }>(
      'admin-manage',
      {
        op: 'sign_preview_upload',
        fileId,
        previewFileName: previewFile.name,
        previewSize: previewFile.size,
      },
      sessionToken,
    );

    try {
      await uploadBlobWithProgress(signed.previewUpload.signedUrl, previewFile, (loaded, total) => {
        if (onProgress && total > 0) {
          onProgress(Math.min(99, Math.round((loaded / total) * 100)));
        }
      });

      const completed = await callEdgeFunction<UploadResult>(
        'admin-manage',
        {
          op: 'complete_preview_upload',
          fileId,
          previewStoragePath: signed.previewStoragePath,
          previewMimeType: previewFile.type || null,
          previewSize: previewFile.size,
          aborted: false,
        },
        sessionToken,
      );
      if (onProgress) onProgress(100);
      return completed;
    } catch (err) {
      await callEdgeFunction(
        'admin-manage',
        {
          op: 'complete_preview_upload',
          fileId,
          previewStoragePath: signed.previewStoragePath,
          aborted: true,
        },
        sessionToken,
      ).catch(() => {});
      throw err;
    }
  }

  async removePreviewForFile(fileId: string, sessionToken: string): Promise<UploadResult> {
    return callEdgeFunction<UploadResult>(
      'admin-manage',
      { op: 'remove_file_preview', fileId },
      sessionToken,
    );
  }

  async deleteFile(
    fileId: string,
    sessionToken: string,
  ): Promise<{ ok: boolean; deletedFileId: string; deletedPaths: string[]; stats: StorageStats | null }> {
    if (!sessionToken) {
      throw new Error('Administrator session token is missing. Please sign in again.');
    }
    const res = await callEdgeFunction<{
      ok?: boolean;
      deletedFileId?: string;
      deletedPaths?: string[];
      stats?: StorageStats | null;
      error?: string;
    }>('admin-manage', { op: 'delete_file', fileId }, sessionToken);

    if (!res || res.ok !== true) {
      throw new Error(res?.error || 'Backend did not confirm file deletion.');
    }

    return {
      ok: true,
      deletedFileId: res.deletedFileId || fileId,
      deletedPaths: Array.isArray(res.deletedPaths) ? res.deletedPaths : [],
      stats: res.stats ?? null,
    };
  }

  async getSignedAccess(
    fileId: string,
    action: 'download' | 'preview',
    sessionToken: string | null,
  ): Promise<SignedMediaResult> {
    return callEdgeFunction<SignedMediaResult>(
      'storage-sign-download',
      { fileId, action },
      sessionToken,
    );
  }

  async uploadCollectiveMedia(input: {
    scope: 'logo' | 'member';
    file: File;
    memberId?: string;
    replacingPath?: string | null;
    sessionToken: string;
  }): Promise<{ storagePath: string; sizeBytes: number }> {
    const signed = await callEdgeFunction<{
      signedUpload: { signedUrl: string };
      storagePath: string;
      reservationId: string | null;
    }>(
      'admin-manage',
      {
        op: 'sign_collective_media_upload',
        scope: input.scope,
        fileName: input.file.name,
        fileSize: input.file.size,
        memberId: input.memberId,
        replacingPath: input.replacingPath || undefined,
      },
      input.sessionToken,
    );

    try {
      await uploadBlobWithProgress(signed.signedUpload.signedUrl, input.file);
      const completed = await callEdgeFunction<{
        ok: boolean;
        storagePath: string;
        sizeBytes: number;
      }>(
        'admin-manage',
        {
          op: 'complete_collective_media_upload',
          storagePath: signed.storagePath,
          reservationId: signed.reservationId,
          fileSize: input.file.size,
          aborted: false,
        },
        input.sessionToken,
      );
      return {
        storagePath: completed.storagePath,
        sizeBytes: completed.sizeBytes,
      };
    } catch (err) {
      await callEdgeFunction(
        'admin-manage',
        {
          op: 'complete_collective_media_upload',
          storagePath: signed.storagePath,
          reservationId: signed.reservationId,
          aborted: true,
        },
        input.sessionToken,
      ).catch(() => {});
      throw err;
    }
  }

  async getCollectiveMediaUrls(): Promise<Record<string, string>> {
    const res = await callEdgeFunction<{ urls?: Record<string, string> }>(
      'storage-sign-download',
      { action: 'collective_media_urls' },
      null,
    );
    return res?.urls ?? {};
  }
}

export const storageProvider = new SupabaseStorageProvider();
export async function deleteFileFromVault(fileId: string, sessionToken: string) {
  return storageProvider.deleteFile(fileId, sessionToken);
}
export { callEdgeFunction };
