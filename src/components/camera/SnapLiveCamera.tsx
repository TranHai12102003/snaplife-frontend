import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Animated,
  Platform,
} from 'react-native';
import { CameraView, CameraType, FlashMode, useCameraPermissions } from 'expo-camera';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { useIsFocused } from '@react-navigation/native';
import {
  Camera,
  Image as ImageIcon,
  RefreshCw,
  Zap,
  ZapOff,
} from 'lucide-react-native';
import { colors, radii, spacing, tabularNums, touchTarget } from '../../theme';
import { haptics } from '../../utils/haptics';

export interface CapturedSnapPhoto {
  uri: string;
  fileName: string;
  mimeType: string;
}

interface SnapLiveCameraProps {
  onPhotoCaptured: (photo: CapturedSnapPhoto) => void;
  onPickGallery: () => void;
}

const ZOOM_STEPS = [
  { label: '1×', value: 0 },
  { label: '1.5×', value: 0.12 },
  { label: '2×', value: 0.25 },
];

const FLASH_ORDER: FlashMode[] = ['off', 'on', 'auto'];

export const SnapLiveCamera: React.FC<SnapLiveCameraProps> = ({
  onPhotoCaptured,
  onPickGallery,
}) => {
  const isFocused = useIsFocused();
  const [permission, requestPermission] = useCameraPermissions();

  const [facing, setFacing] = useState<CameraType>('back');
  const [flash, setFlash] = useState<FlashMode>('off');
  const [zoomIndex, setZoomIndex] = useState(0);
  const [isCapturing, setIsCapturing] = useState(false);
  const [cameraError, setCameraError] = useState(false);

  const cameraRef = useRef<CameraView>(null);
  const shutterScale = useRef(new Animated.Value(1)).current;
  const flashOverlayOpacity = useRef(new Animated.Value(0)).current;

  const currentZoom = ZOOM_STEPS[zoomIndex];

  const handleToggleFlash = () => {
    haptics.selection();
    setFlash((prev) => {
      const nextIdx = (FLASH_ORDER.indexOf(prev) + 1) % FLASH_ORDER.length;
      return FLASH_ORDER[nextIdx];
    });
  };

  const handleCycleZoom = () => {
    haptics.selection();
    setZoomIndex((prev) => (prev + 1) % ZOOM_STEPS.length);
  };

  const handleFlipCamera = () => {
    haptics.light();
    setFacing((prev) => (prev === 'back' ? 'front' : 'back'));
  };

  const triggerShutterFeedback = () => {
    Animated.sequence([
      Animated.timing(shutterScale, {
        toValue: 0.88,
        duration: 70,
        useNativeDriver: true,
      }),
      Animated.spring(shutterScale, {
        toValue: 1,
        friction: 5,
        tension: 180,
        useNativeDriver: true,
      }),
    ]).start();

    flashOverlayOpacity.setValue(0.65);
    Animated.timing(flashOverlayOpacity, {
      toValue: 0,
      duration: 140,
      useNativeDriver: true,
    }).start();
  };

  const handleTakePicture = async () => {
    if (!cameraRef.current || isCapturing) return;

    setIsCapturing(true);
    haptics.medium();
    triggerShutterFeedback();

    try {
      const rawPhoto = await cameraRef.current.takePictureAsync({
        quality: 0.85,
        skipProcessing: false,
      });

      if (!rawPhoto?.uri) {
        return;
      }

      let finalUri = rawPhoto.uri;

      // Center-crop to exact 1:1 square, mirror selfie if front camera, and resize to 1080x1080
      try {
        const ctx = ImageManipulator.manipulate(rawPhoto.uri);
        if (rawPhoto.width && rawPhoto.height && rawPhoto.width !== rawPhoto.height) {
          const side = Math.min(rawPhoto.width, rawPhoto.height);
          ctx.crop({
            originX: Math.floor((rawPhoto.width - side) / 2),
            originY: Math.floor((rawPhoto.height - side) / 2),
            width: side,
            height: side,
          });
        }
        if (facing === 'front') {
          ctx.flip('horizontal');
        }
        const maxSide = Math.min(rawPhoto.width || 1080, rawPhoto.height || 1080, 1080);
        if (maxSide > 0) {
          ctx.resize({ width: maxSide, height: maxSide });
        }
        const rendered = await ctx.renderAsync();
        const saved = await rendered.saveAsync({
          format: SaveFormat.JPEG,
          compress: 0.82,
        });
        if (saved?.uri) {
          finalUri = saved.uri;
        }
      } catch (manipError) {
        // Fallback cleanly to raw captured URI if image manipulation fails on a platform
        console.warn('Square crop skipped, using original capture:', manipError);
      }

      onPhotoCaptured({
        uri: finalUri,
        fileName: `snap_${Date.now()}.jpg`,
        mimeType: 'image/jpeg',
      });
    } catch (error) {
      console.warn('Failed to capture Snap photo:', error);
    } finally {
      setIsCapturing(false);
    }
  };

  // Loading permission state
  if (!permission) {
    return (
      <View style={styles.fallbackBox}>
        <ActivityIndicator color={colors.primary} size="large" />
      </View>
    );
  }

  // Permission not yet granted or camera unavailable (e.g. desktop web without webcam)
  if (!permission.granted || cameraError) {
    return (
      <View style={styles.fallbackBox}>
        <View style={styles.fallbackIconBadge}>
          <Camera color={colors.primary} size={36} />
        </View>
        <Text style={styles.fallbackTitle}>
          {cameraError ? 'Không tìm thấy máy ảnh' : 'Bật máy ảnh SnapLife'}
        </Text>
        <Text style={styles.fallbackSubtitle}>
          {cameraError
            ? 'Thiết bị hiện không hỗ trợ camera trực tiếp. Bạn vẫn có thể chọn ảnh từ thư viện.'
            : 'Cho phép SnapLife sử dụng máy ảnh để chụp nhanh khoảnh khắc và món ăn ngay trong app.'}
        </Text>

        <View style={styles.fallbackBtnRow}>
          {!cameraError ? (
            <TouchableOpacity
              style={styles.primaryActionBtn}
              onPress={() => {
                haptics.light();
                requestPermission();
              }}
              accessibilityRole="button"
              accessibilityLabel="Cho phép truy cập máy ảnh"
            >
              <Camera color={colors.onPrimary} size={19} />
              <Text style={styles.primaryActionText}>Cho phép máy ảnh</Text>
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity
            style={[styles.primaryActionBtn, styles.secondaryActionBtn]}
            onPress={() => {
              haptics.light();
              onPickGallery();
            }}
            accessibilityRole="button"
            accessibilityLabel="Chọn ảnh từ thư viện"
          >
            <ImageIcon color={colors.text} size={19} />
            <Text style={[styles.primaryActionText, { color: colors.text }]}>Thư viện</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.wrapper}>
      {/* Locket-style 1:1 Live Rounded Square Viewfinder */}
      <View style={styles.viewfinderFrame}>
        {isFocused ? (
          <CameraView
            ref={cameraRef}
            style={styles.cameraView}
            facing={facing}
            flash={flash}
            zoom={Platform.OS === 'web' ? 0 : currentZoom.value}
            onMountError={() => setCameraError(true)}
          />
        ) : (
          <View style={styles.cameraPausedPlaceholder} />
        )}

        {/* Top Floating Controls inside Viewfinder */}
        <View style={styles.topControlsRow} pointerEvents="box-none">
          {/* Flash Toggle */}
          <TouchableOpacity
            style={[styles.overlayPillBtn, flash !== 'off' && styles.overlayPillBtnActive]}
            onPress={handleToggleFlash}
            accessibilityRole="button"
            accessibilityLabel={`Đèn flash: ${
              flash === 'off' ? 'tắt' : flash === 'on' ? 'bật' : 'tự động'
            }`}
            hitSlop={touchTarget.hitSlopSm}
          >
            {flash === 'off' ? (
              <ZapOff color={colors.textSecondary} size={18} />
            ) : (
              <Zap color={colors.primary} size={18} fill={flash === 'on' ? colors.primary : 'none'} />
            )}
            {flash === 'auto' ? <Text style={styles.flashAutoText}>A</Text> : null}
          </TouchableOpacity>

          {/* Zoom Quick Pill (Mobile) */}
          {Platform.OS !== 'web' ? (
            <TouchableOpacity
              style={[styles.zoomPillBtn, zoomIndex > 0 && styles.overlayPillBtnActive]}
              onPress={handleCycleZoom}
              accessibilityRole="button"
              accessibilityLabel={`Mức thu phóng ${currentZoom.label}`}
              hitSlop={touchTarget.hitSlopSm}
            >
              <Text
                style={[
                  styles.zoomPillText,
                  tabularNums,
                  zoomIndex > 0 && styles.zoomPillTextActive,
                ]}
              >
                {currentZoom.label}
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Shutter Flash Feedback */}
        <Animated.View
          pointerEvents="none"
          style={[styles.shutterFlashOverlay, { opacity: flashOverlayOpacity }]}
        />
      </View>

      {/* Bottom Locket-style Thumb-Zone Control Dock */}
      <View style={styles.controlDock}>
        {/* Left: Gallery */}
        <TouchableOpacity
          style={styles.sideControlBtn}
          onPress={() => {
            haptics.light();
            onPickGallery();
          }}
          accessibilityRole="button"
          accessibilityLabel="Chọn ảnh từ thư viện"
        >
          <ImageIcon color={colors.text} size={22} />
        </TouchableOpacity>

        {/* Center: Iconic SnapLife Gold Ring Shutter */}
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={handleTakePicture}
          disabled={isCapturing}
          accessibilityRole="button"
          accessibilityLabel="Chụp ảnh Snap"
        >
          <Animated.View
            style={[styles.shutterOuterRing, { transform: [{ scale: shutterScale }] }]}
          >
            <View style={styles.shutterInnerCircle}>
              {isCapturing ? (
                <ActivityIndicator color={colors.onPrimary} size="small" />
              ) : null}
            </View>
          </Animated.View>
        </TouchableOpacity>

        {/* Right: Flip Camera */}
        <TouchableOpacity
          style={styles.sideControlBtn}
          onPress={handleFlipCamera}
          accessibilityRole="button"
          accessibilityLabel={
            facing === 'back' ? 'Chuyển sang camera trước' : 'Chuyển sang camera sau'
          }
        >
          <RefreshCw color={colors.text} size={22} />
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    alignItems: 'center',
  },
  viewfinderFrame: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 28,
    overflow: 'hidden',
    backgroundColor: '#000000',
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    position: 'relative',
  },
  cameraView: {
    width: '100%',
    height: '100%',
  },
  cameraPausedPlaceholder: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  topControlsRow: {
    position: 'absolute',
    top: 14,
    left: 14,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  overlayPillBtn: {
    minWidth: 42,
    height: 42,
    paddingHorizontal: 10,
    borderRadius: 21,
    backgroundColor: colors.photoPill,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  overlayPillBtnActive: {
    borderColor: colors.primary,
  },
  flashAutoText: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: '800',
  },
  zoomPillBtn: {
    minWidth: 46,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: radii.pill,
    backgroundColor: colors.photoPill,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomPillText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '700',
  },
  zoomPillTextActive: {
    color: colors.primary,
  },
  shutterFlashOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: '#FFFFFF',
  },
  controlDock: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-evenly',
    paddingTop: spacing.xl,
    paddingBottom: spacing.md,
  },
  sideControlBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterOuterRing: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 4,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 5,
    backgroundColor: 'rgba(255, 200, 55, 0.10)',
  },
  shutterInnerCircle: {
    width: '100%',
    height: '100%',
    borderRadius: 34,
    backgroundColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallbackBox: {
    width: '100%',
    aspectRatio: 1,
    backgroundColor: colors.surface,
    borderRadius: 28,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  fallbackIconBadge: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.base,
    borderWidth: 1,
    borderColor: colors.photoPillBorder,
  },
  fallbackTitle: {
    color: colors.text,
    fontSize: 19,
    fontWeight: '700',
    marginBottom: 6,
    textAlign: 'center',
  },
  fallbackSubtitle: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginBottom: spacing.xl,
  },
  fallbackBtnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.md,
  },
  primaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    minHeight: 48,
    paddingHorizontal: 18,
    borderRadius: radii.md,
    gap: 8,
  },
  secondaryActionBtn: {
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
  },
  primaryActionText: {
    color: colors.onPrimary,
    fontWeight: '700',
    fontSize: 14,
  },
});
