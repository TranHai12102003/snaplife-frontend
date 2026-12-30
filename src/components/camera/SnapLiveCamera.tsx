import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Animated,
  Platform,
  PanResponder,
  LayoutChangeEvent,
} from 'react-native';
import { CameraView, CameraType, FlashMode, useCameraPermissions } from 'expo-camera';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as Brightness from 'expo-brightness';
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
  onRingLightChange?: (active: boolean) => void;
}

const FLASH_ORDER: FlashMode[] = ['off', 'on', 'auto'];
const MAX_CAMERA_ZOOM = 0.55; // Smoothly maps to 1.0x -> 5.0x on CameraX / AVFoundation
const RING_LIGHT_BRIGHTNESS = 0.82; // Warm studio fill without harsh 100% overexposure
const ZOOM_TICKS = [
  { label: '1×', zoom: 0 },
  { label: '2×', zoom: MAX_CAMERA_ZOOM * 0.25 },
  { label: '3×', zoom: MAX_CAMERA_ZOOM * 0.5 },
  { label: '5×', zoom: MAX_CAMERA_ZOOM },
];

const clampZoom = (value: number): number =>
  Math.max(0, Math.min(MAX_CAMERA_ZOOM, value));

const formatZoomLabel = (zoom: number): string => {
  const multiplier = 1 + (zoom / MAX_CAMERA_ZOOM) * 4;
  return `${multiplier.toFixed(1)}×`;
};

export const SnapLiveCamera: React.FC<SnapLiveCameraProps> = ({
  onPhotoCaptured,
  onPickGallery,
  onRingLightChange,
}) => {
  const isFocused = useIsFocused();
  const [permission, requestPermission] = useCameraPermissions();

  const [facing, setFacing] = useState<CameraType>('back');
  const [flash, setFlash] = useState<FlashMode>('off');
  const [zoom, setZoom] = useState(0);
  const [showZoomSlider, setShowZoomSlider] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [cameraError, setCameraError] = useState(false);

  const cameraRef = useRef<CameraView>(null);
  const shutterScale = useRef(new Animated.Value(1)).current;
  const flashOverlayOpacity = useRef(new Animated.Value(0)).current;
  const prevBrightnessRef = useRef<number | null>(null);
  const onRingLightChangeRef = useRef(onRingLightChange);
  onRingLightChangeRef.current = onRingLightChange;

  const isRingLightActive =
    isFocused &&
    Boolean(permission?.granted) &&
    !cameraError &&
    facing === 'front' &&
    flash === 'on' &&
    Platform.OS !== 'web';

  // Live Ring-Light lifecycle: warm screen fill while composing so AE/AWB locks BEFORE shutter press (0ms lag, zero overexposure)
  useEffect(() => {
    onRingLightChangeRef.current?.(isRingLightActive);

    if (Platform.OS === 'web') return;

    let cancelled = false;
    if (isRingLightActive) {
      (async () => {
        try {
          if (prevBrightnessRef.current === null) {
            prevBrightnessRef.current = await Brightness.getBrightnessAsync();
          }
          if (!cancelled) {
            await Brightness.setBrightnessAsync(RING_LIGHT_BRIGHTNESS);
          }
        } catch {
          // Ignore if brightness API is unavailable on this runtime
        }
      })();
    } else if (prevBrightnessRef.current !== null) {
      const restoreVal = prevBrightnessRef.current;
      prevBrightnessRef.current = null;
      Brightness.setBrightnessAsync(restoreVal).catch(() => {});
    }

    return () => {
      cancelled = true;
    };
  }, [isRingLightActive]);

  // Ensure brightness & ring-light state are always restored on unmount
  useEffect(() => {
    return () => {
      onRingLightChangeRef.current?.(false);
      if (prevBrightnessRef.current !== null) {
        const restoreVal = prevBrightnessRef.current;
        prevBrightnessRef.current = null;
        Brightness.setBrightnessAsync(restoreVal).catch(() => {});
      }
    };
  }, []);

  // Smooth zoom refs (rAF-throttled so Camera2/CameraX never stutters)
  const zoomRef = useRef(0);
  const pendingZoomRef = useRef<number | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const pinchStartDistanceRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef(0);
  const sliderWidthRef = useRef(220);
  const sliderStartZoomRef = useRef(0);

  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
      }
    };
  }, []);

  const scheduleZoomUpdate = (nextRaw: number) => {
    const clamped = clampZoom(nextRaw);
    if (Math.abs(clamped - zoomRef.current) < 0.004 && clamped !== 0 && clamped !== MAX_CAMERA_ZOOM) {
      return;
    }
    pendingZoomRef.current = clamped;
    if (rafIdRef.current === null) {
      rafIdRef.current = requestAnimationFrame(() => {
        rafIdRef.current = null;
        if (pendingZoomRef.current !== null) {
          zoomRef.current = pendingZoomRef.current;
          setZoom(pendingZoomRef.current);
          pendingZoomRef.current = null;
        }
      });
    }
  };

  const setZoomImmediate = (nextRaw: number) => {
    const clamped = clampZoom(nextRaw);
    pendingZoomRef.current = null;
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    zoomRef.current = clamped;
    setZoom(clamped);
  };

  // Two-finger pinch-to-zoom directly on viewfinder
  const pinchResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: (evt) =>
        Platform.OS !== 'web' && evt.nativeEvent.touches.length >= 2,
      onMoveShouldSetPanResponder: (evt) =>
        Platform.OS !== 'web' && evt.nativeEvent.touches.length >= 2,
      onPanResponderGrant: (evt) => {
        const touches = evt.nativeEvent.touches;
        if (touches.length >= 2) {
          const dx = touches[0].pageX - touches[1].pageX;
          const dy = touches[0].pageY - touches[1].pageY;
          pinchStartDistanceRef.current = Math.hypot(dx, dy);
          pinchStartZoomRef.current = zoomRef.current;
        }
      },
      onPanResponderMove: (evt) => {
        const touches = evt.nativeEvent.touches;
        if (touches.length < 2) return;
        const dx = touches[0].pageX - touches[1].pageX;
        const dy = touches[0].pageY - touches[1].pageY;
        const currentDist = Math.hypot(dx, dy);

        if (pinchStartDistanceRef.current === null) {
          pinchStartDistanceRef.current = currentDist;
          pinchStartZoomRef.current = zoomRef.current;
          return;
        }

        // ~240px pinch span traverses full 1.0x -> 5.0x range smoothly
        const delta = (currentDist - pinchStartDistanceRef.current) / 240;
        scheduleZoomUpdate(pinchStartZoomRef.current + delta * MAX_CAMERA_ZOOM);
      },
      onPanResponderRelease: () => {
        pinchStartDistanceRef.current = null;
      },
      onPanResponderTerminate: () => {
        pinchStartDistanceRef.current = null;
      },
    })
  ).current;

  // One-hand smooth zoom slider PanResponder
  const sliderResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt) => {
        const width = Math.max(sliderWidthRef.current, 1);
        const ratio = Math.max(0, Math.min(1, evt.nativeEvent.locationX / width));
        const target = ratio * MAX_CAMERA_ZOOM;
        sliderStartZoomRef.current = target;
        setZoomImmediate(target);
      },
      onPanResponderMove: (_evt, gestureState) => {
        const width = Math.max(sliderWidthRef.current, 1);
        const deltaRatio = gestureState.dx / width;
        scheduleZoomUpdate(sliderStartZoomRef.current + deltaRatio * MAX_CAMERA_ZOOM);
      },
    })
  ).current;

  const handleSliderLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 20) sliderWidthRef.current = w;
  };

  const handleToggleFlash = () => {
    haptics.selection();
    if (facing === 'front') {
      // Front camera uses Live Ring-Light (clean On/Off toggle)
      setFlash((prev) => (prev === 'on' ? 'off' : 'on'));
      return;
    }
    setFlash((prev) => {
      const nextIdx = (FLASH_ORDER.indexOf(prev) + 1) % FLASH_ORDER.length;
      return FLASH_ORDER[nextIdx];
    });
  };

  const handleFlipCamera = () => {
    haptics.light();
    setZoomImmediate(0);
    setShowZoomSlider(false);
    setFacing((prev) => {
      const nextFacing = prev === 'back' ? 'front' : 'back';
      if (nextFacing === 'front' && flash === 'auto') {
        setFlash('off');
      }
      return nextFacing;
    });
  };

  const triggerShutterFeedback = (withCosmeticFlash: boolean) => {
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

    if (withCosmeticFlash) {
      flashOverlayOpacity.setValue(0.5);
      Animated.timing(flashOverlayOpacity, {
        toValue: 0,
        duration: 140,
        useNativeDriver: true,
      }).start();
    }
  };

  const handleTakePicture = async () => {
    if (!cameraRef.current || isCapturing) return;

    setIsCapturing(true);
    haptics.medium();
    // Instant zero-lag capture: when front Live Ring-Light is active, AE/AWB is already locked so no cosmetic white spike
    triggerShutterFeedback(!isRingLightActive);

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

  const zoomPercent = Math.max(0, Math.min(100, (zoom / MAX_CAMERA_ZOOM) * 100));

  return (
    <View style={styles.wrapper}>
      {/* Locket-style 1:1 Live Rounded Square Viewfinder (with 2-finger pinch zoom) */}
      <View
        style={[
          styles.viewfinderFrame,
          isRingLightActive && styles.viewfinderFrameRingLight,
        ]}
        {...pinchResponder.panHandlers}
      >
        {isFocused ? (
          <CameraView
            ref={cameraRef}
            style={styles.cameraView}
            facing={facing}
            flash={facing === 'front' ? 'off' : flash}
            zoom={Platform.OS === 'web' ? 0 : zoom}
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
              <Zap
                color={colors.primary}
                size={18}
                fill={flash === 'on' ? colors.primary : 'none'}
              />
            )}
            {flash === 'auto' ? <Text style={styles.flashAutoText}>A</Text> : null}
          </TouchableOpacity>

          {/* Smooth Manual Zoom Pill (toggles 1-hand zoom slider; long-press resets to 1.0x) */}
          {Platform.OS !== 'web' ? (
            <TouchableOpacity
              style={[
                styles.zoomPillBtn,
                (zoom > 0.01 || showZoomSlider) && styles.overlayPillBtnActive,
              ]}
              onPress={() => {
                haptics.selection();
                setShowZoomSlider((v) => !v);
              }}
              onLongPress={() => {
                haptics.light();
                setZoomImmediate(0);
              }}
              accessibilityRole="button"
              accessibilityLabel={`Mức thu phóng ${formatZoomLabel(zoom)}, chạm để mở thanh kéo zoom`}
              hitSlop={touchTarget.hitSlopSm}
            >
              <Text
                style={[
                  styles.zoomPillText,
                  tabularNums,
                  (zoom > 0.01 || showZoomSlider) && styles.zoomPillTextActive,
                ]}
              >
                {formatZoomLabel(zoom)}
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Smooth 1-Hand Zoom Slider Overlay at Bottom of Viewfinder */}
        {Platform.OS !== 'web' && showZoomSlider ? (
          <View style={styles.zoomSliderWrap}>
            <View style={styles.zoomTicksRow}>
              {ZOOM_TICKS.map((tick) => {
                const isNear = Math.abs(zoom - tick.zoom) < 0.04;
                return (
                  <TouchableOpacity
                    key={tick.label}
                    onPress={() => {
                      haptics.selection();
                      setZoomImmediate(tick.zoom);
                    }}
                    hitSlop={touchTarget.hitSlopSm}
                  >
                    <Text
                      style={[
                        styles.zoomTickLabel,
                        tabularNums,
                        isNear && styles.zoomTickLabelActive,
                      ]}
                    >
                      {tick.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View
              style={styles.sliderTrackTouchArea}
              onLayout={handleSliderLayout}
              {...sliderResponder.panHandlers}
            >
              <View style={styles.sliderTrackBg}>
                <View style={[styles.sliderTrackFill, { width: `${zoomPercent}%` }]} />
              </View>
              <View
                pointerEvents="none"
                style={[styles.sliderThumb, { left: `${zoomPercent}%` }]}
              />
            </View>
          </View>
        ) : null}

        {/* Rear Camera Shutter Flash Feedback */}
        <Animated.View
          pointerEvents="none"
          style={[styles.shutterFlashOverlay, { opacity: flashOverlayOpacity }]}
        />
      </View>

      {/* Bottom Locket-style Thumb-Zone Control Dock */}
      <View style={styles.controlDock}>
        {/* Left: Custom SnapLife Gallery */}
        <TouchableOpacity
          style={[
            styles.sideControlBtn,
            isRingLightActive && styles.sideControlBtnRingLight,
          ]}
          onPress={() => {
            haptics.light();
            onPickGallery();
          }}
          accessibilityRole="button"
          accessibilityLabel="Chọn ảnh từ thư viện SnapLife"
        >
          <ImageIcon color={isRingLightActive ? colors.ringLightInk : colors.text} size={22} />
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
            style={[
              styles.shutterOuterRing,
              isRingLightActive && styles.shutterOuterRingLight,
              { transform: [{ scale: shutterScale }] },
            ]}
          >
            <View
              style={[
                styles.shutterInnerCircle,
                isRingLightActive && styles.shutterInnerCircleLight,
              ]}
            >
              {isCapturing ? (
                <ActivityIndicator
                  color={isRingLightActive ? colors.ringLightBg : colors.onPrimary}
                  size="small"
                />
              ) : null}
            </View>
          </Animated.View>
        </TouchableOpacity>

        {/* Right: Flip Camera */}
        <TouchableOpacity
          style={[
            styles.sideControlBtn,
            isRingLightActive && styles.sideControlBtnRingLight,
          ]}
          onPress={handleFlipCamera}
          accessibilityRole="button"
          accessibilityLabel={
            facing === 'back' ? 'Chuyển sang camera trước' : 'Chuyển sang camera sau'
          }
        >
          <RefreshCw color={isRingLightActive ? colors.ringLightInk : colors.text} size={22} />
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
    borderRadius: 40,
    overflow: 'hidden',
    backgroundColor: '#000000',
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    position: 'relative',
  },
  viewfinderFrameRingLight: {
    borderColor: 'rgba(24, 24, 27, 0.16)',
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
    minWidth: 52,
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
    fontSize: 12.5,
    fontWeight: '700',
  },
  zoomPillTextActive: {
    color: colors.primary,
  },
  zoomSliderWrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 14,
    backgroundColor: 'rgba(12, 12, 15, 0.76)',
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 10,
  },
  zoomTicksRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  zoomTickLabel: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  zoomTickLabelActive: {
    color: colors.primary,
  },
  sliderTrackTouchArea: {
    height: 28,
    justifyContent: 'center',
    position: 'relative',
  },
  sliderTrackBg: {
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.24)',
    overflow: 'hidden',
  },
  sliderTrackFill: {
    height: '100%',
    backgroundColor: colors.primary,
    borderRadius: 2,
  },
  sliderThumb: {
    position: 'absolute',
    top: 4,
    width: 20,
    height: 20,
    marginLeft: -10,
    borderRadius: 10,
    backgroundColor: colors.primary,
    borderWidth: 2.5,
    borderColor: '#0A0A0D',
  },
  shutterFlashOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.white,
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
  sideControlBtnRingLight: {
    backgroundColor: 'rgba(24, 24, 27, 0.10)',
    borderColor: 'rgba(24, 24, 27, 0.18)',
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
  shutterOuterRingLight: {
    borderColor: colors.ringLightInk,
    backgroundColor: 'rgba(24, 24, 27, 0.08)',
  },
  shutterInnerCircle: {
    width: '100%',
    height: '100%',
    borderRadius: 34,
    backgroundColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInnerCircleLight: {
    backgroundColor: colors.ringLightInk,
  },
  fallbackBox: {
    width: '100%',
    aspectRatio: 1,
    backgroundColor: colors.surface,
    borderRadius: 40,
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
