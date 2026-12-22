const MAX_ENTRIES = 30;
const previewByKey = new Map<string, string>();

const setBounded = (key: string, value: string) => {
  if (previewByKey.has(key)) {
    previewByKey.delete(key);
  }
  previewByKey.set(key, value);
  while (previewByKey.size > MAX_ENTRIES) {
    const oldestKey = previewByKey.keys().next().value;
    if (oldestKey === undefined) break;
    previewByKey.delete(oldestKey);
  }
};

/**
 * Remember the local file URI for a newly published Snap so FeedScreen can render it
 * immediately (0ms) as a placeholder while the Cloudinary CDN copy warms up in the background.
 */
export const rememberLocalPostPreview = (
  postId: number | undefined,
  remoteUrl: string | undefined,
  localUri: string
) => {
  if (!localUri) return;
  if (typeof postId === 'number' && postId > 0) {
    setBounded(`post:${postId}`, localUri);
  }
  if (remoteUrl) {
    setBounded(`url:${remoteUrl}`, localUri);
  }
};

export const getLocalPostPreview = (
  postId: number,
  remoteUrl?: string | null
): string | null => {
  const byPost = previewByKey.get(`post:${postId}`);
  if (byPost) return byPost;
  if (remoteUrl) {
    return previewByKey.get(`url:${remoteUrl}`) ?? null;
  }
  return null;
};
