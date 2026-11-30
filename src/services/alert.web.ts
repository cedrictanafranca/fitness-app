import type { AlertButton } from 'react-native';

export const Alert = {
  alert(title: string, message?: string, buttons: AlertButton[] = []) {
    const text = [title, message].filter(Boolean).join('\n\n');
    const cancel = buttons.find(button => button.style === 'cancel');
    const action = buttons.find(button => button.style !== 'cancel');
    if (cancel && !window.confirm(text)) return cancel.onPress?.();
    if (!cancel) window.alert(text);
    action?.onPress?.();
  }
};
