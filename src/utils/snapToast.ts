export type SnapToastVariant = 'success' | 'error' | 'info';

export interface SnapToastAction {
  label: string;
  onPress: () => void;
}

export interface SnapToastOptions {
  message: string;
  variant?: SnapToastVariant;
  durationMs?: number;
  action?: SnapToastAction;
}

type SnapToastListener = (options: SnapToastOptions | null) => void;

let activeListener: SnapToastListener | null = null;

export const registerSnapToastListener = (listener: SnapToastListener): (() => void) => {
  activeListener = listener;
  return () => {
    if (activeListener === listener) {
      activeListener = null;
    }
  };
};

export const snapToast = {
  show(options: SnapToastOptions) {
    activeListener?.(options);
  },

  success(message: string, action?: SnapToastAction, durationMs?: number) {
    this.show({
      message,
      variant: 'success',
      action,
      durationMs: durationMs ?? (action ? 3800 : 2800),
    });
  },

  error(message: string, durationMs = 3200) {
    this.show({
      message,
      variant: 'error',
      durationMs,
    });
  },

  info(message: string, durationMs = 2800) {
    this.show({
      message,
      variant: 'info',
      durationMs,
    });
  },

  hide() {
    activeListener?.(null);
  },
};
