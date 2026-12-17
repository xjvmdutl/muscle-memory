import { Platform } from 'react-native';
import { File } from 'expo-file-system';
import * as VideoThumbnails from 'expo-video-thumbnails';
import { MediaAttachment } from '../ai/types';

export interface ExtractedVideoMedia {
  attachments: MediaAttachment[];
  thumbnailUri?: string;
  mode: 'native_video' | 'keyframes';
  frameCount: number;
}

const MAX_INLINE_VIDEO_BYTES = 12 * 1024 * 1024; // 12MB safe inline payload for Gemini

function formatSeconds(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export async function readUriAsBase64(uri: string): Promise<{
  base64: string;
  mimeType: string;
  sizeBytes: number;
}> {
  if (uri.startsWith('data:')) {
    const [header, data] = uri.split(',');
    const mimeMatch = header.match(/data:([^;]+)/);
    const mimeType = mimeMatch?.[1] ?? 'image/jpeg';
    const raw = data ?? '';
    return {
      base64: raw,
      mimeType,
      sizeBytes: Math.floor((raw.length * 3) / 4),
    };
  }

  if (Platform.OS === 'web') {
    const res = await fetch(uri);
    const blob = await res.blob();
    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const str = typeof reader.result === 'string' ? reader.result : '';
        resolve(str.includes(',') ? str.split(',')[1] : str);
      };
      reader.onerror = () => reject(new Error('파일을 읽지 못했습니다.'));
      reader.readAsDataURL(blob);
    });
    return {
      base64,
      mimeType: blob.type || 'image/jpeg',
      sizeBytes: blob.size,
    };
  }

  const file = new File(uri);
  const base64 = await file.base64();
  const ext = uri.split('.').pop()?.toLowerCase();
  const mimeType =
    ext === 'png'
      ? 'image/png'
      : ext === 'webp'
        ? 'image/webp'
        : ext === 'mov'
          ? 'video/quicktime'
          : ext === 'mp4'
            ? 'video/mp4'
            : 'image/jpeg';

  return {
    base64,
    mimeType,
    sizeBytes: file.size ?? Math.floor((base64.length * 3) / 4),
  };
}

async function extractWebKeyframes(
  videoUri: string,
  frameCount: number
): Promise<{ attachments: MediaAttachment[]; thumbnailUri?: string }> {
  if (typeof document === 'undefined') {
    return { attachments: [] };
  }

  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.crossOrigin = 'anonymous';
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.src = videoUri;

    const cleanup = () => {
      video.pause();
      video.removeAttribute('src');
      video.load();
    };

    const failGracefully = () => {
      cleanup();
      resolve({ attachments: [] });
    };

    video.onerror = failGracefully;

    video.onloadedmetadata = async () => {
      const durationSec = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 6;
      const canvas = document.createElement('canvas');
      const maxWidth = 640;
      const scale = video.videoWidth > maxWidth ? maxWidth / video.videoWidth : 1;
      canvas.width = Math.max(160, Math.round((video.videoWidth || 640) * scale));
      canvas.height = Math.max(160, Math.round((video.videoHeight || 360) * scale));
      const ctx = canvas.getContext('2d');

      if (!ctx) {
        failGracefully();
        return;
      }

      const attachments: MediaAttachment[] = [];
      let thumbnailUri: string | undefined;

      for (let i = 0; i < frameCount; i++) {
        const ratio = frameCount === 1 ? 0.5 : (i + 0.5) / frameCount;
        const targetSec = Math.min(Math.max(0.05, durationSec * ratio), Math.max(0.1, durationSec - 0.05));

        await new Promise<void>((seekDone) => {
          const timer = setTimeout(seekDone, 1800);
          video.onseeked = () => {
            clearTimeout(timer);
            seekDone();
          };
          try {
            video.currentTime = targetSec;
          } catch {
            clearTimeout(timer);
            seekDone();
          }
        });

        try {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
          if (!thumbnailUri) thumbnailUri = dataUrl;
          const base64 = dataUrl.split(',')[1] ?? '';
          if (base64) {
            attachments.push({
              kind: 'image',
              mimeType: 'image/jpeg',
              base64,
              label: `${formatSeconds(targetSec * 1000)} (프레임 ${i + 1}/${frameCount})`,
            });
          }
        } catch {
          // Ignore tainted canvas frames
        }
      }

      cleanup();
      resolve({ attachments, thumbnailUri });
    };
  });
}

async function extractNativeKeyframes(
  videoUri: string,
  durationMs: number | undefined,
  frameCount: number
): Promise<{ attachments: MediaAttachment[]; thumbnailUri?: string }> {
  const safeDurationMs = durationMs && durationMs > 500 ? durationMs : 8000;
  const attachments: MediaAttachment[] = [];
  let thumbnailUri: string | undefined;

  for (let i = 0; i < frameCount; i++) {
    const ratio = (i + 0.5) / frameCount;
    const timeMs = Math.round(safeDurationMs * ratio);
    try {
      const thumb = await VideoThumbnails.getThumbnailAsync(videoUri, {
        time: timeMs,
        quality: 0.65,
      });
      if (!thumbnailUri) thumbnailUri = thumb.uri;
      const encoded = await readUriAsBase64(thumb.uri);
      attachments.push({
        kind: 'image',
        mimeType: 'image/jpeg',
        base64: encoded.base64,
        label: `${formatSeconds(timeMs)} (프레임 ${i + 1}/${frameCount})`,
      });
    } catch {
      // Skip frame if timestamp is past actual video duration
    }
  }

  return { attachments, thumbnailUri };
}

/**
 * Prepares workout video for the active AI provider:
 * - For Gemini: sends native inline video when <= 12MB, falling back to 6 keyframes if larger.
 * - For OpenAI / Claude / Custom Agents: extracts 6 evenly-spaced timestamped keyframes on-device!
 */
export async function prepareVideoForAI(params: {
  videoUri: string;
  durationMs?: number;
  preferNativeVideo: boolean;
  frameCount?: number;
}): Promise<ExtractedVideoMedia> {
  const frameCount = params.frameCount ?? 6;

  // Always extract at least 1 preview thumbnail or keyframes
  const keyframeResult =
    Platform.OS === 'web'
      ? await extractWebKeyframes(params.videoUri, params.preferNativeVideo ? 2 : frameCount)
      : await extractNativeKeyframes(
          params.videoUri,
          params.durationMs,
          params.preferNativeVideo ? 1 : frameCount
        );

  if (params.preferNativeVideo) {
    try {
      const rawVideo = await readUriAsBase64(params.videoUri);
      if (rawVideo.sizeBytes > 0 && rawVideo.sizeBytes <= MAX_INLINE_VIDEO_BYTES) {
        return {
          attachments: [
            {
              kind: 'video',
              mimeType: rawVideo.mimeType.startsWith('video/') ? rawVideo.mimeType : 'video/mp4',
              base64: rawVideo.base64,
              label: '운동 영상 원본 클립',
            },
          ],
          thumbnailUri: keyframeResult.thumbnailUri,
          mode: 'native_video',
          frameCount: 1,
        };
      }
    } catch {
      // Fall back to keyframes seamlessly
    }
  }

  // Ensure full keyframe set if native video fallback occurred
  const finalFrames =
    keyframeResult.attachments.length >= 2
      ? keyframeResult
      : Platform.OS === 'web'
        ? await extractWebKeyframes(params.videoUri, frameCount)
        : await extractNativeKeyframes(params.videoUri, params.durationMs, frameCount);

  return {
    attachments: finalFrames.attachments,
    thumbnailUri: finalFrames.thumbnailUri,
    mode: 'keyframes',
    frameCount: finalFrames.attachments.length,
  };
}
