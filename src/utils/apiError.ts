/**
 * Extracts a clean Vietnamese/API error message from Axios or ResponseResult failures.
 */
export function extractApiErrorMessage(
  err: unknown,
  fallback = 'Đã xảy ra lỗi, vui lòng thử lại.'
): string {
  if (err && typeof err === 'object') {
    const maybeAxios = err as {
      response?: { data?: { Message?: string; message?: string; title?: string } };
      message?: string;
    };
    const apiMsg =
      maybeAxios.response?.data?.Message ||
      maybeAxios.response?.data?.message ||
      maybeAxios.response?.data?.title;
    if (apiMsg && typeof apiMsg === 'string') {
      return apiMsg;
    }
    if (maybeAxios.message && typeof maybeAxios.message === 'string') {
      return maybeAxios.message;
    }
  }
  return fallback;
}
