import {
  context,
  navigateTo,
  requestExpandedMode,
  showToast,
} from '@devvit/web/client';

export function getSafeUsername(): string {
  try {
    return context?.username ?? 'Redditor';
  } catch {
    return 'Redditor';
  }
}

export function safeShowToast(message: string): void {
  try {
    showToast(message);
  } catch {
    // Graceful no-op outside Reddit WebView bridge
  }
}

export function safeNavigateTo(url: string): void {
  try {
    navigateTo(url);
  } catch {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export function safeRequestExpandedMode(
  event: MouseEvent,
  entry: string
): void {
  try {
    void requestExpandedMode(event, entry);
  } catch {
    window.location.href = `/${entry}.html`;
  }
}
