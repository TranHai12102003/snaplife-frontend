import { Platform } from 'react-native';
import { apiClient } from './client';

export interface UploadFileResponse {
  FileId: number;
  FileName: string;
  FilePath: string;
  FileUrl: string;
  FileType?: string;
  MimeType?: string;
  FileSize?: number;
  CreatedDate?: string;
}

const getExtensionFromMime = (mimeType: string): string => {
  switch (mimeType.toLowerCase()) {
    case 'image/png':
      return '.png';
    case 'image/webp':
      return '.webp';
    case 'image/gif':
      return '.gif';
    case 'video/mp4':
      return '.mp4';
    case 'video/quicktime':
      return '.mov';
    case 'video/webm':
      return '.webm';
    default:
      return '.jpg';
  }
};

export const mediaApi = {
  uploadFile: async (
    fileUri: string,
    fileName: string = 'snap.jpg',
    mimeType: string = 'image/jpeg',
    subFolder: string = 'snaps'
  ): Promise<UploadFileResponse> => {
    const formData = new FormData();

    if (Platform.OS === 'web') {
      const fileResponse = await fetch(fileUri);
      const blob = await fileResponse.blob();
      const resolvedMime = blob.type || mimeType;
      const baseName = fileName.replace(/\.[^/.]+$/, '') || 'snap';
      const resolvedName = `${baseName}${getExtensionFromMime(resolvedMime)}`;
      const file = new File([blob], resolvedName, { type: resolvedMime });
      formData.append('File', file);
    } else {
      const hasExt = /\.[a-zA-Z0-9]+$/.test(fileName);
      const resolvedName = hasExt ? fileName : `${fileName}${getExtensionFromMime(mimeType)}`;
      formData.append('File', {
        uri: fileUri,
        name: resolvedName,
        type: mimeType,
      } as any);
    }

    formData.append('SubFolder', subFolder);

    // Content-Type is automatically handled for FormData in client.ts request interceptor
    const response = await apiClient.post<UploadFileResponse>('/api/File/Upload', formData, {
      timeout: 60000,
    });
    return response.data;
  },
};
