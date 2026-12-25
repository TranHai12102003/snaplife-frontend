import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  FlatList,
  ScrollView,
  ActivityIndicator,
  Platform,
  Pressable,
  Linking,
  useWindowDimensions,
} from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Image } from 'expo-image';
import * as MediaLibrary from 'expo-media-library/legacy';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { X, ChevronDown, Check, Image as ImageIcon, ShieldAlert, Settings } from 'lucide-react-native';
import { colors, radii, spacing, tabularNums, touchTarget } from '../../theme';
import { haptics } from '../../utils/haptics';
import { snapAlert } from '../../utils/snapAlert';

export interface PickedGalleryPhoto {
  uri: string;
  fileName: string;
  mimeType: string;
}

interface SnapGalleryModalProps {
  visible: boolean;
  cropSquare?: boolean;
  title?: string;
  onClose: () => void;
  onSelectPhoto: (photo: PickedGalleryPhoto) => void;
}

interface AlbumOption {
  id: string | null;
  title: string;
  count?: number;
}

const PAGE_SIZE = 36;
const NUM_COLUMNS = 3;
const GRID_GAP = 2;

const IS_EXPO_GO_RUNTIME =
  Boolean(
    (globalThis as { expo?: { modules?: { ExpoGo?: unknown } } }).expo?.modules?.ExpoGo
  ) || Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

const IS_ANDROID_EXPO_GO = Platform.OS === 'android' && IS_EXPO_GO_RUNTIME;

const SHOULD_AUTO_USE_SYSTEM_PICKER = Platform.OS === 'web' || IS_ANDROID_EXPO_GO;

async function processPhotoUri(
  sourceUri: string,
  cropSquare: boolean,
  width?: number,
  height?: number
): Promise<{ uri: string; processed: boolean }> {
  if (Platform.OS === 'web') return { uri: sourceUri, processed: true };
  let ctx: ReturnType<typeof ImageManipulator.manipulate> | null = null;
  let rendered: Awaited<ReturnType<ReturnType<typeof ImageManipulator.manipulate>['renderAsync']>> | null =
    null;
  try {
    ctx = ImageManipulator.manipulate(sourceUri);
    if (cropSquare && width && height) {
      if (width !== height) {
        const side = Math.min(width, height);
        ctx.crop({
          originX: Math.floor((width - side) / 2),
          originY: Math.floor((height - side) / 2),
          width: side,
          height: side,
        });
      }
      const targetSide = Math.min(width, height, 1080);
      if (targetSide > 0) {
        ctx.resize({ width: targetSide, height: targetSide });
      }
    } else if (width && height) {
      const maxDim = Math.max(width, height);
      if (maxDim > 1440) {
        const scale = 1440 / maxDim;
        ctx.resize({
          width: Math.round(width * scale),
          height: Math.round(height * scale),
        });
      }
    }

    rendered = await ctx.renderAsync();
    const saved = await rendered.saveAsync({
      format: SaveFormat.JPEG,
      compress: 0.84,
    });
    if (saved?.uri) {
      return { uri: saved.uri, processed: true };
    }
    return { uri: sourceUri, processed: false };
  } catch (err) {
    console.warn('Gallery photo processing skipped, using original URI:', err);
    return { uri: sourceUri, processed: false };
  } finally {
    try {
      rendered?.release?.();
      ctx?.release?.();
    } catch {
      // Ignore native shared-object release error
    }
  }
}

export const SnapGalleryModal: React.FC<SnapGalleryModalProps> = ({
  visible,
  cropSquare = true,
  title = 'Chọn ảnh Snap',
  onClose,
  onSelectPhoto,
}) => {
  const { width: windowWidth } = useWindowDimensions();
  const [permissionStatus, setPermissionStatus] = useState<'loading' | 'granted' | 'denied'>(
    'loading'
  );
  const [canAskAgain, setCanAskAgain] = useState(true);
  const [albums, setAlbums] = useState<AlbumOption[]>([{ id: null, title: 'Tất cả ảnh' }]);
  const [selectedAlbum, setSelectedAlbum] = useState<AlbumOption>({
    id: null,
    title: 'Tất cả ảnh',
  });
  const [showAlbumDropdown, setShowAlbumDropdown] = useState(false);

  const [assets, setAssets] = useState<MediaLibrary.Asset[]>([]);
  const [isLoadingAssets, setIsLoadingAssets] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [endCursor, setEndCursor] = useState<string | undefined>(undefined);
  const [isProcessing, setIsProcessing] = useState(false);

  const systemPickerLaunchedRef = useRef(false);
  const loadingMoreRef = useRef(false);

  const openSystemPickerFallback = useCallback(async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: cropSquare,
        aspect: cropSquare ? [1, 1] : undefined,
        quality: 0.85,
      });
      if (!result.canceled && result.assets?.[0]?.uri) {
        const picked = result.assets[0];
        const { uri: finalUri } = await processPhotoUri(
          picked.uri,
          cropSquare,
          picked.width ?? undefined,
          picked.height ?? undefined
        );
        onSelectPhoto({
          uri: finalUri,
          fileName: picked.fileName || `snap_${Date.now()}.jpg`,
          mimeType: picked.mimeType || 'image/jpeg',
        });
      }
    } catch (err) {
      console.warn('System image picker fallback failed:', err);
    } finally {
      onClose();
    }
  }, [cropSquare, onClose, onSelectPhoto]);

  // Web & Android Expo Go (where Google Play restricts READ_MEDIA_IMAGES in Expo Go)
  // automatically use Android's permissionless Photo Picker / Web picker seamlessly.
  useEffect(() => {
    if (!visible) {
      systemPickerLaunchedRef.current = false;
      return;
    }
    if (!SHOULD_AUTO_USE_SYSTEM_PICKER || systemPickerLaunchedRef.current) return;
    systemPickerLaunchedRef.current = true;
    openSystemPickerFallback();
  }, [visible, openSystemPickerFallback]);

  const loadAssets = useCallback(
    async (albumId: string | null, cursor?: string, append = false) => {
      if (append) {
        if (loadingMoreRef.current) return;
        loadingMoreRef.current = true;
        setIsLoadingMore(true);
      } else {
        setIsLoadingAssets(true);
      }

      try {
        const page = await MediaLibrary.getAssetsAsync({
          mediaType: MediaLibrary.MediaType.photo,
          sortBy: [[MediaLibrary.SortBy.creationTime, false]],
          first: PAGE_SIZE,
          after: cursor,
          album: albumId ?? undefined,
        });

        setAssets((prev) => {
          if (!append) return page.assets;
          const seen = new Set(prev.map((a) => a.id));
          return [...prev, ...page.assets.filter((a) => !seen.has(a.id))];
        });
        setHasNextPage(page.hasNextPage);
        setEndCursor(page.endCursor);
      } catch (err) {
        console.warn('Failed to load gallery assets:', err);
      } finally {
        loadingMoreRef.current = false;
        setIsLoadingAssets(false);
        setIsLoadingMore(false);
      }
    },
    []
  );

  const loadAlbums = useCallback(async () => {
    try {
      const rawAlbums = await MediaLibrary.getAlbumsAsync({ includeSmartAlbums: true });
      const filtered = rawAlbums
        .filter((a) => a.assetCount > 0)
        .sort((a, b) => b.assetCount - a.assetCount)
        .map<AlbumOption>((a) => ({
          id: a.id,
          title: a.title,
          count: a.assetCount,
        }));
      setAlbums([{ id: null, title: 'Tất cả ảnh' }, ...filtered]);
    } catch {
      setAlbums([{ id: null, title: 'Tất cả ảnh' }]);
    }
  }, []);

  const requestAndInit = useCallback(async () => {
    setPermissionStatus('loading');
    try {
      // Request ONLY 'photo' granular permission on Android 13+ so OS never demands undeclared AUDIO permission
      const existing = await MediaLibrary.getPermissionsAsync(false, ['photo']);
      let granted = existing.granted;
      let askAgain = existing.canAskAgain ?? true;

      if (!granted && askAgain) {
        const req = await MediaLibrary.requestPermissionsAsync(false, ['photo']);
        granted = req.granted;
        askAgain = req.canAskAgain ?? false;
      }

      setCanAskAgain(askAgain);

      if (!granted) {
        setPermissionStatus('denied');
        return;
      }

      setPermissionStatus('granted');
      setSelectedAlbum({ id: null, title: 'Tất cả ảnh' });
      setShowAlbumDropdown(false);
      await Promise.all([loadAlbums(), loadAssets(null, undefined, false)]);
    } catch (err) {
      console.warn('MediaLibrary unavailable on this runtime, falling back to system picker:', err);
      openSystemPickerFallback();
    }
  }, [loadAlbums, loadAssets, openSystemPickerFallback]);

  useEffect(() => {
    if (visible && !SHOULD_AUTO_USE_SYSTEM_PICKER) {
      requestAndInit();
    }
  }, [visible, requestAndInit]);

  const handlePermissionAction = async () => {
    haptics.light();
    if (!canAskAgain) {
      try {
        await Linking.openSettings();
      } catch {
        openSystemPickerFallback();
      }
      return;
    }
    await requestAndInit();
  };

  const handleChooseAlbum = (album: AlbumOption) => {
    haptics.selection();
    setShowAlbumDropdown(false);
    if (album.id === selectedAlbum.id) return;
    setSelectedAlbum(album);
    loadAssets(album.id, undefined, false);
  };

  const handleLoadMore = () => {
    if (hasNextPage && endCursor && !isLoadingAssets && !isLoadingMore) {
      loadAssets(selectedAlbum.id, endCursor, true);
    }
  };

  const handlePickAsset = async (asset: MediaLibrary.Asset) => {
    if (isProcessing) return;
    haptics.light();
    setIsProcessing(true);

    try {
      let sourceUri = asset.uri;
      let width = asset.width;
      let height = asset.height;

      // On Android 10+, MediaLibrary.getAssetInfoAsync throws UnsupportedOperationException
      // when ACCESS_MEDIA_LOCATION is not declared/granted. Android's asset.uri is already
      // a local file:// URI (with content:// fallback via getAssetContentUriAsync), so only
      // call getAssetInfoAsync on iOS / ph:// URIs.
      if (Platform.OS === 'ios' || sourceUri.startsWith('ph://')) {
        try {
          const info = await MediaLibrary.getAssetInfoAsync(asset.id, {
            shouldDownloadFromNetwork: true,
          });
          if (info?.localUri) sourceUri = info.localUri;
          if (info?.width) width = info.width;
          if (info?.height) height = info.height;
        } catch (infoErr) {
          console.warn('getAssetInfoAsync failed, falling back to asset.uri:', infoErr);
        }
      }

      let result = await processPhotoUri(sourceUri, cropSquare, width, height);

      // On Android scoped storage / partial photo access, file:// may fail while content:// succeeds
      if (!result.processed && Platform.OS === 'android') {
        try {
          const contentUri = await MediaLibrary.getAssetContentUriAsync(asset.id);
          if (contentUri) {
            const retry = await processPhotoUri(contentUri, cropSquare, width, height);
            result = retry.processed ? retry : { uri: contentUri, processed: false };
          }
        } catch (contentErr) {
          console.warn('getAssetContentUriAsync fallback failed:', contentErr);
        }
      }

      if (!result.uri) {
        throw new Error('Không thể đọc đường dẫn ảnh.');
      }

      onSelectPhoto({
        uri: result.uri,
        fileName: asset.filename?.replace(/\.[^.]+$/, '.jpg') || `snap_${Date.now()}.jpg`,
        mimeType: 'image/jpeg',
      });
      onClose();
    } catch (err) {
      console.warn('Failed to pick gallery photo:', err);
      snapAlert.error(
        'Không thể chọn ảnh',
        'Ảnh này không đọc được trên thiết bị. Vui lòng thử ảnh khác hoặc dùng thư viện hệ thống.'
      );
    } finally {
      setIsProcessing(false);
    }
  };

  if (SHOULD_AUTO_USE_SYSTEM_PICKER) {
    return null;
  }

  const sheetWidth = Math.min(windowWidth, 540);
  const tileSize = Math.floor((sheetWidth - GRID_GAP * (NUM_COLUMNS - 1)) / NUM_COLUMNS);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={styles.dismissArea} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handleWrap}>
            <View style={styles.handle} />
          </View>

          {/* Header: Title/Album Picker + Close */}
          <View style={styles.header}>
            {permissionStatus === 'granted' ? (
              <TouchableOpacity
                style={styles.albumPill}
                onPress={() => {
                  haptics.selection();
                  setShowAlbumDropdown((v) => !v);
                }}
                accessibilityRole="button"
                accessibilityLabel="Chọn album ảnh"
              >
                <Text style={styles.albumPillText} numberOfLines={1}>
                  {selectedAlbum.title}
                </Text>
                <ChevronDown color={colors.primary} size={16} />
              </TouchableOpacity>
            ) : (
              <Text style={styles.headerTitle}>{title}</Text>
            )}

            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Đóng thư viện ảnh"
              hitSlop={touchTarget.hitSlopSm}
            >
              <X color={colors.textSecondary} size={21} />
            </TouchableOpacity>
          </View>

          {/* Body */}
          <View style={styles.body}>
            {permissionStatus === 'loading' ? (
              <View style={styles.centerBox}>
                <ActivityIndicator color={colors.primary} size="large" />
              </View>
            ) : permissionStatus === 'denied' ? (
              <View style={styles.centerBox}>
                <View style={styles.permissionIconBox}>
                  <ShieldAlert color={colors.primary} size={30} />
                </View>
                <Text style={styles.permissionTitle}>Cần quyền truy cập ảnh</Text>
                <Text style={styles.permissionSub}>
                  {canAskAgain
                    ? 'Cho phép SnapLife đọc thư viện ảnh trên máy để chọn ảnh nhanh với giao diện tối.'
                    : 'Quyền đọc thư viện ảnh đang bị tắt trong Cài đặt. Bạn có thể bật lại hoặc chọn ảnh qua thư viện hệ thống.'}
                </Text>
                <TouchableOpacity style={styles.permissionBtn} onPress={handlePermissionAction}>
                  {!canAskAgain ? <Settings color={colors.onPrimary} size={16} /> : null}
                  <Text style={styles.permissionBtnText}>
                    {canAskAgain ? 'Cấp quyền thư viện' : 'Mở Cài đặt thiết bị'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.fallbackPickerBtn}
                  onPress={() => {
                    haptics.light();
                    openSystemPickerFallback();
                  }}
                >
                  <ImageIcon color={colors.text} size={16} />
                  <Text style={styles.fallbackPickerText}>Dùng thư viện hệ thống</Text>
                </TouchableOpacity>
              </View>
            ) : isLoadingAssets ? (
              <View style={styles.centerBox}>
                <ActivityIndicator color={colors.primary} size="large" />
                <Text style={styles.loadingText}>Đang tải ảnh từ thiết bị...</Text>
              </View>
            ) : (
              <FlatList
                data={assets}
                numColumns={NUM_COLUMNS}
                keyExtractor={(item) => item.id}
                showsVerticalScrollIndicator={false}
                onEndReached={handleLoadMore}
                onEndReachedThreshold={0.4}
                columnWrapperStyle={styles.gridRow}
                contentContainerStyle={
                  assets.length === 0 ? styles.emptyListContainer : styles.gridContent
                }
                renderItem={({ item }) => (
                  <TouchableOpacity
                    activeOpacity={0.82}
                    onPress={() => handlePickAsset(item)}
                    style={[styles.tile, { width: tileSize, height: tileSize }]}
                    accessibilityRole="button"
                    accessibilityLabel={`Chọn ảnh ${item.filename || ''}`}
                  >
                    <Image
                      source={{ uri: item.uri }}
                      style={styles.tileImage}
                      contentFit="cover"
                      recyclingKey={item.id}
                      cachePolicy="memory-disk"
                    />
                  </TouchableOpacity>
                )}
                ListFooterComponent={
                  isLoadingMore ? (
                    <View style={styles.footerLoader}>
                      <ActivityIndicator color={colors.primary} size="small" />
                    </View>
                  ) : undefined
                }
                ListEmptyComponent={
                  <View style={styles.centerBox}>
                    <ImageIcon color={colors.textMuted} size={32} />
                    <Text style={styles.loadingText}>Album này chưa có ảnh nào.</Text>
                  </View>
                }
              />
            )}

            {/* Album Dropdown Overlay */}
            {showAlbumDropdown ? (
              <View style={styles.albumOverlay}>
                <ScrollView
                  style={styles.albumListScroll}
                  contentContainerStyle={styles.albumListContent}
                  showsVerticalScrollIndicator={false}
                >
                  {albums.map((alb) => {
                    const active = alb.id === selectedAlbum.id;
                    return (
                      <TouchableOpacity
                        key={alb.id ?? 'all'}
                        style={[styles.albumRow, active && styles.albumRowActive]}
                        onPress={() => handleChooseAlbum(alb)}
                      >
                        <Text
                          style={[styles.albumRowText, active && styles.albumRowTextActive]}
                          numberOfLines={1}
                        >
                          {alb.title}
                        </Text>
                        {typeof alb.count === 'number' ? (
                          <Text style={[styles.albumCountText, tabularNums]}>{alb.count}</Text>
                        ) : null}
                        {active ? <Check color={colors.primary} size={16} /> : null}
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}

            {/* Cropping / Processing Overlay */}
            {isProcessing ? (
              <View style={styles.processingOverlay}>
                <View style={styles.processingCard}>
                  <ActivityIndicator color={colors.primary} size="small" />
                  <Text style={styles.processingText}>
                    {cropSquare ? 'Đang căn vuông ảnh...' : 'Đang chuẩn bị ảnh...'}
                  </Text>
                </View>
              </View>
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  dismissArea: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  sheet: {
    width: '100%',
    maxWidth: 540,
    height: '82%',
    backgroundColor: colors.background,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    overflow: 'hidden',
  },
  handleWrap: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 4,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.borderStrong,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: spacing.base,
    paddingRight: 8,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  albumPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.pill,
    paddingHorizontal: 14,
    height: 36,
    maxWidth: '75%',
  },
  albumPillText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
    flexShrink: 1,
  },
  closeBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    position: 'relative',
  },
  gridContent: {
    paddingBottom: 28,
    gap: GRID_GAP,
  },
  gridRow: {
    gap: GRID_GAP,
  },
  emptyListContainer: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  tile: {
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  tileImage: {
    width: '100%',
    height: '100%',
  },
  footerLoader: {
    paddingVertical: 16,
    alignItems: 'center',
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    gap: 10,
  },
  loadingText: {
    color: colors.textSecondary,
    fontSize: 13.5,
  },
  permissionIconBox: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.primaryTint,
    borderWidth: 1,
    borderColor: colors.photoPillBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  permissionTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '700',
  },
  permissionSub: {
    color: colors.textSecondary,
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 19,
  },
  permissionBtn: {
    marginTop: 8,
    flexDirection: 'row',
    gap: 8,
    backgroundColor: colors.primary,
    paddingHorizontal: 20,
    height: 44,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  permissionBtnText: {
    color: colors.onPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  fallbackPickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 42,
    paddingHorizontal: 18,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  fallbackPickerText: {
    color: colors.text,
    fontSize: 13.5,
    fontWeight: '600',
  },
  albumOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.background,
    zIndex: 20,
  },
  albumListScroll: {
    flex: 1,
  },
  albumListContent: {
    padding: spacing.base,
    gap: 8,
  },
  albumRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  albumRowActive: {
    backgroundColor: colors.primaryTint,
    borderColor: colors.photoPillBorder,
  },
  albumRowText: {
    flex: 1,
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  albumRowTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  albumCountText: {
    color: colors.textMuted,
    fontSize: 12.5,
    fontWeight: '600',
  },
  processingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(10, 10, 13, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 30,
  },
  processingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: radii.pill,
  },
  processingText: {
    color: colors.text,
    fontSize: 13.5,
    fontWeight: '600',
  },
});
