import { useCallback, useEffect, useRef, useState } from 'react';
import { fileHasPreviewMedia } from './formatters';
import { useCollectiveSession } from './sessionContext';
import { storageProvider } from './storageProvider';
import { ArchiveFile } from '../types/platform';

interface SignedPreviewState {
  previewUrl: string | null;
  loading: boolean;
  error: string | null;
  ensureFreshUrl: () => Promise<string | null>;
  handleMediaError: () => void;
}

/**
 * Fetches and automatically refreshes temporary signed preview URLs from the private
 * Supabase storage bucket for images, videos, and files with attached preview media.
 */
export function useSignedPreviewUrl(
  file: ArchiveFile,
  enabled: boolean,
  configured: boolean,
): SignedPreviewState {
  const { token } = useCollectiveSession();
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const expiresAtRef = useRef<number>(0);
  const inFlightRef = useRef<Promise<string | null> | null>(null);
  const retryAttemptedRef = useRef<boolean>(false);

  const hasPreview = fileHasPreviewMedia(file);

  useEffect(() => {
    setPreviewUrl(null);
    setError(null);
    expiresAtRef.current = 0;
    retryAttemptedRef.current = false;
  }, [file.id, file.preview_storage_path, file.updated_at, token]);

  const fetchSignedPreview = useCallback(async (): Promise<string | null> => {
    if (!configured || !hasPreview) return null;
    if (inFlightRef.current) return inFlightRef.current;

    const promise = (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await storageProvider.getSignedAccess(file.id, 'preview', token);
        const url = res.previewUrl ?? null;
        const ttlMs = Math.max(60, res.expiresInSeconds || 600) * 1000;
        expiresAtRef.current = Date.now() + ttlMs;
        setPreviewUrl(url);
        return url;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Preview unavailable');
        return null;
      } finally {
        setLoading(false);
        inFlightRef.current = null;
      }
    })();

    inFlightRef.current = promise;
    return promise;
  }, [configured, hasPreview, file.id, token]);

  const ensureFreshUrl = useCallback(async (): Promise<string | null> => {
    if (previewUrl && Date.now() < expiresAtRef.current - 35_000) {
      return previewUrl;
    }
    return fetchSignedPreview();
  }, [previewUrl, fetchSignedPreview]);

  useEffect(() => {
    if (!enabled || !configured || !hasPreview) return;
    if (!previewUrl || Date.now() >= expiresAtRef.current - 35_000) {
      fetchSignedPreview();
    }
  }, [enabled, configured, hasPreview, previewUrl, fetchSignedPreview]);

  // Proactively refresh before the signed URL expires while rendered
  useEffect(() => {
    if (!enabled || !configured || !hasPreview || !previewUrl || !expiresAtRef.current) return;
    const msUntilRefresh = Math.max(15_000, expiresAtRef.current - Date.now() - 35_000);
    const timer = window.setTimeout(() => {
      retryAttemptedRef.current = false;
      fetchSignedPreview();
    }, msUntilRefresh);
    return () => window.clearTimeout(timer);
  }, [enabled, configured, hasPreview, previewUrl, fetchSignedPreview]);

  const handleMediaError = useCallback(() => {
    if (retryAttemptedRef.current) return;
    retryAttemptedRef.current = true;
    fetchSignedPreview();
  }, [fetchSignedPreview]);

  return {
    previewUrl,
    loading,
    error,
    ensureFreshUrl,
    handleMediaError,
  };
}
