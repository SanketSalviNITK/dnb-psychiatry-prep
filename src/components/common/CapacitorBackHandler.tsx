'use client';

import { useEffect } from 'react';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';

/**
 * Maps Android hardware/gesture Back button to in-app history navigation
 * when running inside the packaged Capacitor Android APK.
 */
export function CapacitorBackHandler() {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let cancelled = false;
    let removeListener: (() => Promise<void>) | null = null;

    void App.addListener('backButton', ({ canGoBack }) => {
      if (canGoBack && window.location.pathname !== '/') {
        window.history.back();
      } else {
        void App.exitApp();
      }
    }).then((handle) => {
      if (cancelled) {
        void handle.remove();
      } else {
        removeListener = () => handle.remove();
      }
    });

    return () => {
      cancelled = true;
      if (removeListener) {
        void removeListener();
      }
    };
  }, []);

  return null;
}
