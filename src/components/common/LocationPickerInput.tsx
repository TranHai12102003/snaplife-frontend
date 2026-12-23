import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { MapPin, LocateFixed, X } from 'lucide-react-native';
import { colors, radii, spacing, tabularNums, touchTarget } from '../../theme';
import { getCurrentLocationWithAddress } from '../../services/locationService';
import { haptics } from '../../utils/haptics';

interface LocationPickerInputProps {
  locationName: string;
  latitude?: number;
  longitude?: number;
  onChangeLocation: (next: {
    locationName: string;
    latitude?: number;
    longitude?: number;
  }) => void;
  placeholder?: string;
}

export const LocationPickerInput: React.FC<LocationPickerInputProps> = ({
  locationName,
  latitude,
  longitude,
  onChangeLocation,
  placeholder = 'Ví dụ: Phở Thìn Lò Đúc, Highlands...',
}) => {
  const [isLocating, setIsLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  const hasCoordinates =
    typeof latitude === 'number' &&
    typeof longitude === 'number' &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude);

  const handleTextChange = (text: string) => {
    if (locationError) setLocationError(null);
    if (text.trim().length === 0) {
      // Clearing the location input also clears GPS coordinates so empty posts aren't pinned invisibly
      onChangeLocation({
        locationName: text,
        latitude: undefined,
        longitude: undefined,
      });
      return;
    }
    // Editing the place label (e.g. renaming street address to restaurant name) keeps captured GPS coordinates
    onChangeLocation({
      locationName: text,
      latitude,
      longitude,
    });
  };

  const handleUseCurrentLocation = async () => {
    if (isLocating) return;
    haptics.light();
    setIsLocating(true);
    setLocationError(null);
    try {
      const resolved = await getCurrentLocationWithAddress();
      haptics.success();
      onChangeLocation({
        locationName: resolved.locationName,
        latitude: resolved.latitude,
        longitude: resolved.longitude,
      });
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : 'Không thể lấy vị trí hiện tại. Vui lòng thử lại.';
      setLocationError(message);
    } finally {
      setIsLocating(false);
    }
  };

  const handleClearCoordinates = () => {
    haptics.light();
    onChangeLocation({
      locationName,
      latitude: undefined,
      longitude: undefined,
    });
  };

  return (
    <View style={styles.container}>
      <View style={styles.inputRow}>
        <View style={styles.iconInputWrap}>
          <MapPin
            color={hasCoordinates ? colors.primary : colors.textSecondary}
            size={17}
          />
          <TextInput
            value={locationName}
            onChangeText={handleTextChange}
            placeholder={placeholder}
            placeholderTextColor={colors.textMuted}
            style={styles.iconTextInput}
          />
        </View>

        <TouchableOpacity
          style={[styles.gpsBtn, isLocating && styles.gpsBtnBusy]}
          onPress={handleUseCurrentLocation}
          disabled={isLocating}
          activeOpacity={0.78}
          accessibilityRole="button"
          accessibilityLabel="Lấy vị trí hiện tại"
          hitSlop={touchTarget.hitSlopSm}
        >
          {isLocating ? (
            <ActivityIndicator color={colors.primary} size="small" />
          ) : (
            <>
              <LocateFixed color={colors.primary} size={16} />
              <Text style={styles.gpsBtnText}>Hiện tại</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      {hasCoordinates ? (
        <View style={styles.coordChip}>
          <MapPin color={colors.primary} size={12} />
          <Text style={[styles.coordChipText, tabularNums]} numberOfLines={1}>
            Đã gắn tọa độ bản đồ ({latitude.toFixed(4)}, {longitude.toFixed(4)})
          </Text>
          <TouchableOpacity
            onPress={handleClearCoordinates}
            style={styles.coordClearBtn}
            accessibilityRole="button"
            accessibilityLabel="Xóa tọa độ bản đồ"
            hitSlop={touchTarget.hitSlopSm}
          >
            <X color={colors.textSecondary} size={13} />
          </TouchableOpacity>
        </View>
      ) : null}

      {locationError ? (
        <Text style={styles.errorText}>{locationError}</Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: spacing.base,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surfaceLight,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    height: 48,
  },
  iconTextInput: {
    flex: 1,
    color: colors.text,
    fontSize: 14,
  },
  gpsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 48,
    paddingHorizontal: 12,
    borderRadius: radii.md,
    backgroundColor: colors.primaryTint,
    borderWidth: 1,
    borderColor: colors.photoPillBorder,
    minWidth: 92,
  },
  gpsBtnBusy: {
    opacity: 0.75,
  },
  gpsBtnText: {
    color: colors.primary,
    fontSize: 12.5,
    fontWeight: '700',
  },
  coordChip: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: colors.primaryTint,
    borderWidth: 1,
    borderColor: colors.photoPillBorder,
    borderRadius: radii.pill,
    paddingLeft: 10,
    paddingRight: 6,
    paddingVertical: 4,
    maxWidth: '100%',
  },
  coordChipText: {
    color: colors.text,
    fontSize: 11.5,
    fontWeight: '600',
    flexShrink: 1,
  },
  coordClearBtn: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceLight,
  },
  errorText: {
    marginTop: 6,
    color: colors.error,
    fontSize: 12,
    fontWeight: '500',
  },
});
