import { useCallback, useEffect, useState } from 'react';
import { formatThaiFullDate, getBangkokTimeHHMM, getBangkokTodayISO } from '../lib/thaiCalendar';
import type { DailyRosterDoc } from '../types/roster';

export type NotificationPermState = NotificationPermission | 'unsupported';

const NOTIFIED_DATE_KEY = 'exec_roster_morning_notified_date';

export function useMorningNotification(
  enabled: boolean,
  notifyTime: string,
  todayRoster: DailyRosterDoc | undefined
) {
  const [permission, setPermission] = useState<NotificationPermState>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    return Notification.permission;
  });

  const [lastTriggeredDate, setLastTriggeredDate] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return localStorage.getItem(NOTIFIED_DATE_KEY) || '';
  });

  const [dismissedBannerDate, setDismissedBannerDate] = useState<string>('');

  const showSystemNotification = useCallback(async (title: string, body: string) => {
    if (typeof window === 'undefined' || !('Notification' in window)) return false;
    if (Notification.permission !== 'granted') return false;

    const options: NotificationOptions = {
      body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: 'morning-executive-roster',
    };

    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.ready;
        if (reg && typeof reg.showNotification === 'function') {
          await reg.showNotification(title, options);
          return true;
        }
      }
      new Notification(title, options);
      return true;
    } catch {
      try {
        new Notification(title, options);
        return true;
      } catch {
        return false;
      }
    }
  }, []);

  const requestPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPermission('unsupported');
      return 'unsupported' as const;
    }
    const result = await Notification.requestPermission();
    setPermission(result);
    return result;
  }, []);

  const triggerTestNotification = useCallback(async () => {
    const todayISO = getBangkokTodayISO();
    const thaiDate = formatThaiFullDate(todayISO);
    const count = todayRoster?.entries.length ?? 0;
    const summary =
      count > 0
        ? `มีข้อมูลผู้บริหาร ${count} ท่าน พร้อมคัดลอกวางลง LINE แล้ว`
        : 'ยังไม่ได้ลงข้อมูลวันนี้ กดเพื่อบันทึกและคัดลอกส่ง LINE';
    return showSystemNotification(`แจ้งเตือนประจำเช้า · ${thaiDate}`, summary);
  }, [showSystemNotification, todayRoster]);

  useEffect(() => {
    if (!enabled) return;

    const checkMorningSchedule = () => {
      const todayISO = getBangkokTodayISO();
      const nowHHMM = getBangkokTimeHHMM();
      const alreadyNotified = localStorage.getItem(NOTIFIED_DATE_KEY) === todayISO;

      if (!alreadyNotified && nowHHMM >= notifyTime) {
        localStorage.setItem(NOTIFIED_DATE_KEY, todayISO);
        setLastTriggeredDate(todayISO);
        const thaiDate = formatThaiFullDate(todayISO);
        const count = todayRoster?.entries.length ?? 0;
        const body =
          count > 0
            ? `บันทึกข้อมูลแล้ว ${count} ท่าน กดเพื่อคัดลอกวางลง LINE`
            : 'ถึงเวลาลงข้อมูลผู้บริหารประจำวัน และคัดลอกส่ง LINE แล้ว';

        void showSystemNotification(`แจ้งเตือนประจำเช้า · ${thaiDate}`, body);
      }
    };

    checkMorningSchedule();
    const interval = window.setInterval(checkMorningSchedule, 30_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        checkMorningSchedule();
      }
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [enabled, notifyTime, showSystemNotification, todayRoster]);

  const todayISO = getBangkokTodayISO();
  const nowHHMM = getBangkokTimeHHMM();
  const isPastMorningTime = nowHHMM >= notifyTime;
  const shouldShowMorningBanner =
    enabled &&
    isPastMorningTime &&
    dismissedBannerDate !== todayISO &&
    !todayRoster?.copiedToLineAt;

  const dismissMorningBanner = useCallback(() => {
    setDismissedBannerDate(getBangkokTodayISO());
  }, []);

  return {
    permission,
    requestPermission,
    triggerTestNotification,
    lastTriggeredDate,
    shouldShowMorningBanner,
    dismissMorningBanner,
  };
}
