export type SnapAlertTone = 'info' | 'success' | 'warning' | 'error' | 'destructive';

export type SnapAlertButtonVariant = 'primary' | 'secondary' | 'destructive';

export interface SnapAlertButton {
  text: string;
  variant?: SnapAlertButtonVariant;
  onPress?: () => void;
}

export interface SnapAlertOptions {
  title: string;
  message?: string;
  tone?: SnapAlertTone;
  buttons?: SnapAlertButton[];
  dismissible?: boolean;
}

type SnapAlertListener = (options: SnapAlertOptions | null) => void;

let activeListener: SnapAlertListener | null = null;
let queuedAlert: SnapAlertOptions | null = null;

export function registerSnapAlertListener(listener: SnapAlertListener): () => void {
  activeListener = listener;
  if (queuedAlert) {
    const pending = queuedAlert;
    queuedAlert = null;
    listener(pending);
  }
  return () => {
    if (activeListener === listener) {
      activeListener = null;
    }
  };
}

function dispatch(options: SnapAlertOptions) {
  if (activeListener) {
    activeListener(options);
  } else {
    queuedAlert = options;
  }
}

export const snapAlert = {
  show(options: SnapAlertOptions) {
    dispatch(options);
  },

  dismiss() {
    activeListener?.(null);
  },

  info(title: string, message?: string, buttonText = 'Đã hiểu', onPress?: () => void) {
    dispatch({
      title,
      message,
      tone: 'info',
      dismissible: true,
      buttons: [{ text: buttonText, variant: 'primary', onPress }],
    });
  },

  success(title: string, message?: string, buttonText = 'Tiếp tục', onPress?: () => void) {
    dispatch({
      title,
      message,
      tone: 'success',
      dismissible: !onPress,
      buttons: [{ text: buttonText, variant: 'primary', onPress }],
    });
  },

  warning(title: string, message?: string, buttonText = 'Đã hiểu', onPress?: () => void) {
    dispatch({
      title,
      message,
      tone: 'warning',
      dismissible: true,
      buttons: [{ text: buttonText, variant: 'primary', onPress }],
    });
  },

  error(title: string, message?: string, buttonText = 'Đóng', onPress?: () => void) {
    dispatch({
      title,
      message,
      tone: 'error',
      dismissible: true,
      buttons: [{ text: buttonText, variant: 'primary', onPress }],
    });
  },

  confirm(params: {
    title: string;
    message?: string;
    confirmText?: string;
    cancelText?: string;
    destructive?: boolean;
    onConfirm: () => void;
    onCancel?: () => void;
  }) {
    const destructive = params.destructive ?? true;
    dispatch({
      title: params.title,
      message: params.message,
      tone: destructive ? 'destructive' : 'warning',
      dismissible: true,
      buttons: [
        {
          text: params.cancelText || 'Hủy',
          variant: 'secondary',
          onPress: params.onCancel,
        },
        {
          text: params.confirmText || 'Xác nhận',
          variant: destructive ? 'destructive' : 'primary',
          onPress: params.onConfirm,
        },
      ],
    });
  },
};
