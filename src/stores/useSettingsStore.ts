import { create } from 'zustand';
import { API_CONFIG } from '../constants/config';
import { userApi } from '../api/userApi';
import { UpdateUserSettingsRequest, UserSettingsVModel } from '../types/user.types';
import { getStorageItem, setStorageItem } from '../utils/storage';

interface StoredLocalSettings {
  inAppMessageBannerEnabled?: boolean;
}

interface SettingsState {
  // Local device preferences (persisted per device)
  inAppMessageBannerEnabled: boolean;
  isLocalLoaded: boolean;

  // Remote synced user settings (persisted in Backend DB)
  isPrivate: boolean;
  monthlyExpenseBudget: number | null;
  isRemoteLoaded: boolean;
  isLoadingRemote: boolean;
  isUpdatingRemote: boolean;

  initLocalSettings: () => Promise<void>;
  setInAppMessageBannerEnabled: (enabled: boolean) => Promise<void>;

  fetchRemoteSettings: () => Promise<UserSettingsVModel | null>;
  updateRemoteSettings: (payload: UpdateUserSettingsRequest) => Promise<{
    ok: boolean;
    message?: string;
    data?: UserSettingsVModel;
  }>;
  resetRemoteSettings: () => void;
}

const persistLocal = async (data: Required<StoredLocalSettings>) => {
  await setStorageItem(API_CONFIG.LOCAL_SETTINGS_KEY, JSON.stringify(data));
};

export const useSettingsStore = create<SettingsState>((set, get) => ({
  inAppMessageBannerEnabled: true,
  isLocalLoaded: false,

  isPrivate: false,
  monthlyExpenseBudget: null,
  isRemoteLoaded: false,
  isLoadingRemote: false,
  isUpdatingRemote: false,

  initLocalSettings: async () => {
    try {
      const raw = await getStorageItem(API_CONFIG.LOCAL_SETTINGS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as StoredLocalSettings;
        const banner =
          typeof parsed.inAppMessageBannerEnabled === 'boolean'
            ? parsed.inAppMessageBannerEnabled
            : true;
        set({
          inAppMessageBannerEnabled: banner,
          isLocalLoaded: true,
        });
        return;
      }
    } catch {
      // Fall back safely to defaults
    }

    set({ isLocalLoaded: true });
  },

  setInAppMessageBannerEnabled: async (enabled: boolean) => {
    set({ inAppMessageBannerEnabled: enabled });
    await persistLocal({
      inAppMessageBannerEnabled: enabled,
    });
  },

  fetchRemoteSettings: async () => {
    if (get().isLoadingRemote) return null;
    set({ isLoadingRemote: true });
    try {
      const res = await userApi.getSettings();
      if (res.IsSuccess && res.Data) {
        const nextBudget =
          typeof res.Data.MonthlyExpenseBudget === 'number' &&
          res.Data.MonthlyExpenseBudget > 0
            ? res.Data.MonthlyExpenseBudget
            : null;
        set({
          isPrivate: Boolean(res.Data.IsPrivate),
          monthlyExpenseBudget: nextBudget,
          isRemoteLoaded: true,
        });
        return res.Data;
      }
      return null;
    } catch {
      return null;
    } finally {
      set({ isLoadingRemote: false });
    }
  },

  updateRemoteSettings: async (payload: UpdateUserSettingsRequest) => {
    const prevIsPrivate = get().isPrivate;
    const prevBudget = get().monthlyExpenseBudget;

    // Optimistic UI update for instant switch responsiveness
    set({
      isUpdatingRemote: true,
      ...(typeof payload.IsPrivate === 'boolean' ? { isPrivate: payload.IsPrivate } : {}),
      ...(payload.ClearMonthlyExpenseBudget
        ? { monthlyExpenseBudget: null }
        : typeof payload.MonthlyExpenseBudget === 'number'
        ? { monthlyExpenseBudget: payload.MonthlyExpenseBudget }
        : {}),
    });

    try {
      const res = await userApi.updateSettings(payload);
      if (res.IsSuccess && res.Data) {
        const nextBudget =
          typeof res.Data.MonthlyExpenseBudget === 'number' &&
          res.Data.MonthlyExpenseBudget > 0
            ? res.Data.MonthlyExpenseBudget
            : null;
        set({
          isPrivate: Boolean(res.Data.IsPrivate),
          monthlyExpenseBudget: nextBudget,
          isRemoteLoaded: true,
          isUpdatingRemote: false,
        });
        return { ok: true, message: res.Message ?? undefined, data: res.Data };
      }

      // Rollback on failure
      set({
        isPrivate: prevIsPrivate,
        monthlyExpenseBudget: prevBudget,
        isUpdatingRemote: false,
      });
      return { ok: false, message: res.Message || 'Không thể lưu cài đặt.' };
    } catch (err: any) {
      set({
        isPrivate: prevIsPrivate,
        monthlyExpenseBudget: prevBudget,
        isUpdatingRemote: false,
      });
      const apiMsg =
        err?.response?.data?.Message ||
        err?.response?.data?.message ||
        'Đã xảy ra lỗi khi lưu cài đặt.';
      return { ok: false, message: apiMsg };
    }
  },

  resetRemoteSettings: () => {
    set({
      isPrivate: false,
      monthlyExpenseBudget: null,
      isRemoteLoaded: false,
      isLoadingRemote: false,
      isUpdatingRemote: false,
    });
  },
}));
