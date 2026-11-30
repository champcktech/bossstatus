import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Bell,
  CalendarDays,
  Check,
  ClipboardList,
  Copy,
  Eye,
  Link2,
  LogOut,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { CalendarMonthGrid } from './components/CalendarMonthGrid';
import { DailyRosterPanel } from './components/DailyRosterPanel';
import { MasterRosterView } from './components/MasterRosterView';
import { NotificationSettingsView } from './components/NotificationSettingsView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ReadOnlyViewer } from './components/ReadOnlyViewer';
import { useMorningNotification } from './hooks/useMorningNotification';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  ROOT_ADMIN_EMAIL,
} from './lib/firebase';
import {
  formatLineMessage,
  formatThaiFullDate,
  getBangkokTodayISO,
} from './lib/thaiCalendar';
import {
  deleteAttachmentFromFirestore,
  uploadAttachmentToFirestore,
} from './lib/attachments';
import {
  FIELD_LIMITS,
  INITIAL_EXECUTIVES_SEED,
  sanitizeEntries,
  sanitizeMeetings,
  type AccessRole,
  type AdminUserDoc,
  type AttachmentDoc,
  type AttachmentSection,
  type DailyMeetingsDoc,
  type DailyRosterDoc,
  type ExecutiveDoc,
  type LineFormat,
  type MeetingEntry,
  type RosterEntry,
  type WorkspaceSettingsDoc,
} from './types/roster';

type ActiveTab = 'calendar' | 'daily' | 'executives' | 'settings';

const WORKSPACE_ID = 'default';

function parseReadOnlyRoute(): {
  isReadOnly: boolean;
  lockedSection: 'roster' | 'meetings' | null;
} {
  if (typeof window === 'undefined') {
    return { isReadOnly: false, lockedSection: null };
  }
  const path = window.location.pathname.replace(/\/+$/, '');
  const params = new URLSearchParams(window.location.search);
  const sectionParam = params.get('section');

  if (path === '/view/roster' || path === '/roster') {
    return { isReadOnly: true, lockedSection: 'roster' };
  }
  if (path === '/view/meetings' || path === '/meetings') {
    return { isReadOnly: true, lockedSection: 'meetings' };
  }
  if (path === '/view' || path.startsWith('/view/') || params.get('mode') === 'view') {
    return {
      isReadOnly: true,
      lockedSection:
        sectionParam === 'roster' || sectionParam === 'meetings' ? sectionParam : null,
    };
  }
  return { isReadOnly: false, lockedSection: null };
}

export default function App() {
  const [initialRoute] = useState(() => parseReadOnlyRoute());
  const [isReadOnlyMode, setIsReadOnlyMode] = useState<boolean>(initialRoute.isReadOnly);
  const [lockedViewSection, setLockedViewSection] = useState<'roster' | 'meetings' | null>(
    initialRoute.lockedSection
  );
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authChecking, setAuthChecking] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [accessRole, setAccessRole] = useState<'none' | AccessRole>('none');
  const [isRootAdmin, setIsRootAdmin] = useState(false);
  const [localLineFormat, setLocalLineFormat] = useState<LineFormat | null>(null);

  const canEditDaily = accessRole === 'editor' || accessRole === 'admin';
  const isFullAdmin = accessRole === 'admin';

  const [settings, setSettings] = useState<WorkspaceSettingsDoc | null>(null);
  const [executives, setExecutives] = useState<ExecutiveDoc[]>([]);
  const [admins, setAdmins] = useState<AdminUserDoc[]>([]);
  const [rostersByDate, setRostersByDate] = useState<Record<string, DailyRosterDoc>>({});
  const [meetingsByDate, setMeetingsByDate] = useState<Record<string, DailyMeetingsDoc>>({});
  const [attachmentsByDate, setAttachmentsByDate] = useState<Record<string, AttachmentDoc[]>>({});
  const [dataLoading, setDataLoading] = useState(true);

  const todayISO = getBangkokTodayISO();
  const [initialYear, initialMonth] = todayISO.split('-').map(Number);

  const [viewYear, setViewYear] = useState<number>(initialYear);
  const [viewMonth, setViewMonth] = useState<number>(initialMonth - 1);
  const [selectedDate, setSelectedDate] = useState<string>(todayISO);
  const [activeTab, setActiveTab] = useState<ActiveTab>('calendar');
  const [copiedDateFeedback, setCopiedDateFeedback] = useState<string | null>(null);
  const [copiedViewLink, setCopiedViewLink] = useState(false);

  useEffect(() => {
    const onPopState = () => {
      const next = parseReadOnlyRoute();
      setIsReadOnlyMode(next.isReadOnly);
      setLockedViewSection(next.lockedSection);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Listen to Firebase Auth state and capture any redirect login error
  useEffect(() => {
    void getRedirectResult(auth).catch((error: unknown) => {
      const err = error as { code?: string; message?: string };
      const code = err?.code ?? '';
      if (code === 'auth/unauthorized-domain' && typeof window !== 'undefined') {
        setAuthError(
          `โดเมน "${window.location.hostname}" ยังไม่ได้รับอนุญาตใน Firebase Authentication — กรุณาเพิ่ม "${window.location.hostname}" ใน Firebase Console > Authentication > Settings > Authorized domains (รหัส: ${code})`
        );
      } else if (code) {
        setAuthError(`ไม่สามารถเข้าสู่ระบบด้วย Google ได้ (${code}): ${err?.message ?? ''}`);
      }
    });

    const unsubAuth = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setAuthReady(true);
    });
    return () => unsubAuth();
  }, []);

  // Verify access role against ROOT_ADMIN_EMAIL or /admins/{email}
  useEffect(() => {
    if (!authReady) return;
    let cancelled = false;

    const verifyAccess = async () => {
      const resolvedEmail = (
        currentUser?.email ||
        currentUser?.providerData?.[0]?.email ||
        ''
      )
        .trim()
        .toLowerCase();

      if (!currentUser || !resolvedEmail || !currentUser.emailVerified) {
        setAccessRole('none');
        setIsRootAdmin(false);
        setAuthChecking(false);
        return;
      }

      if (resolvedEmail === ROOT_ADMIN_EMAIL) {
        setIsRootAdmin(true);
        setAccessRole('admin');
        setAuthChecking(false);
        return;
      }

      setAuthChecking(true);
      try {
        const snap = await getDoc(doc(db, 'admins', resolvedEmail));
        if (!cancelled) {
          setIsRootAdmin(false);
          if (snap.exists()) {
            const data = snap.data() as Partial<AdminUserDoc>;
            setAccessRole(data.role === 'editor' ? 'editor' : 'admin');
          } else {
            setAccessRole('none');
          }
        }
      } catch {
        if (!cancelled) {
          setIsRootAdmin(false);
          setAccessRole('none');
        }
      } finally {
        if (!cancelled) {
          setAuthChecking(false);
        }
      }
    };

    void verifyAccess();

    return () => {
      cancelled = true;
    };
  }, [authReady, currentUser]);

  // Bootstrap shared workspace settings & initial seed data on first load (Full Admin only)
  useEffect(() => {
    if (!isFullAdmin || isReadOnlyMode) return;
    let cancelled = false;

    const bootstrapWorkspace = async () => {
      const settingsRef = doc(db, 'settings', WORKSPACE_ID);
      try {
        const snap = await getDoc(settingsRef);
        if (!snap.exists()) {
          await setDoc(settingsRef, {
            workspaceId: WORKSPACE_ID,
            morningNotifyEnabled: true,
            morningNotifyTime: '07:30',
            lineFormat: 'standard',
            lineHeader: '📋 รายงานการปฏิบัติงานผู้บริหาร',
            lineFooter: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          const execCol = collection(db, 'executives');
          await Promise.all(
            INITIAL_EXECUTIVES_SEED.map((item) =>
              addDoc(execCol, {
                workspaceId: WORKSPACE_ID,
                ...item,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              })
            )
          );

          const sampleDate = '2026-11-27';
          const sampleRosterRef = doc(db, 'dailyRosters', sampleDate);
          const sampleSnap = await getDoc(sampleRosterRef);
          if (!sampleSnap.exists()) {
            await setDoc(sampleRosterRef, {
              workspaceId: WORKSPACE_ID,
              date: sampleDate,
              entries: INITIAL_EXECUTIVES_SEED.map((item, idx) => ({
                order: idx + 1,
                firstName: item.firstName,
                lastName: item.lastName,
                position: item.position,
                remark: item.defaultRemark,
              })),
              dayNote: '',
              copiedToLineAt: '',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }
      } catch (error) {
        if (!cancelled) {
          handleFirestoreError(error, OperationType.WRITE, `settings/${WORKSPACE_ID}`);
        }
      }
    };

    void bootstrapWorkspace();

    return () => {
      cancelled = true;
    };
  }, [isFullAdmin, isReadOnlyMode]);

  // Public read-only listeners (accessible by all visitors & admins)
  useEffect(() => {
    const settingsPath = `settings/${WORKSPACE_ID}`;
    const unsubSettings = onSnapshot(
      doc(db, 'settings', WORKSPACE_ID),
      (snap) => {
        if (snap.exists()) {
          setSettings(snap.data() as WorkspaceSettingsDoc);
        }
        setDataLoading(false);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, settingsPath);
      }
    );

    const rosterPath = 'dailyRosters';
    const rosterQuery = query(
      collection(db, 'dailyRosters'),
      where('workspaceId', '==', WORKSPACE_ID)
    );
    const unsubRosters = onSnapshot(
      rosterQuery,
      (snap) => {
        const map: Record<string, DailyRosterDoc> = {};
        snap.docs.forEach((d) => {
          const data = d.data() as DailyRosterDoc;
          map[data.date] = data;
        });
        setRostersByDate(map);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, rosterPath);
      }
    );

    const meetingsPath = 'dailyMeetings';
    const meetingsQuery = query(
      collection(db, 'dailyMeetings'),
      where('workspaceId', '==', WORKSPACE_ID)
    );
    const unsubMeetings = onSnapshot(
      meetingsQuery,
      (snap) => {
        const map: Record<string, DailyMeetingsDoc> = {};
        snap.docs.forEach((d) => {
          const data = d.data() as DailyMeetingsDoc;
          map[data.date] = data;
        });
        setMeetingsByDate(map);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, meetingsPath);
      }
    );

    const attachmentsPath = 'attachments';
    const attachmentsQuery = query(
      collection(db, 'attachments'),
      where('workspaceId', '==', WORKSPACE_ID)
    );
    const unsubAttachments = onSnapshot(
      attachmentsQuery,
      (snap) => {
        const map: Record<string, AttachmentDoc[]> = {};
        snap.docs.forEach((d) => {
          const item: AttachmentDoc = {
            id: d.id,
            ...(d.data() as Omit<AttachmentDoc, 'id'>),
          };
          if (!map[item.date]) {
            map[item.date] = [];
          }
          map[item.date].push(item);
        });
        Object.values(map).forEach((list) =>
          list.sort((a, b) => a.id.localeCompare(b.id))
        );
        setAttachmentsByDate(map);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, attachmentsPath);
      }
    );

    return () => {
      unsubSettings();
      unsubRosters();
      unsubMeetings();
      unsubAttachments();
    };
  }, []);

  // Editor/Admin listeners: Master Executives & Admin Allowlist
  useEffect(() => {
    if (!canEditDaily) {
      setExecutives([]);
      return;
    }

    const execPath = 'executives';
    const execQuery = query(
      collection(db, 'executives'),
      where('workspaceId', '==', WORKSPACE_ID)
    );
    const unsubExec = onSnapshot(
      execQuery,
      (snap) => {
        const list: ExecutiveDoc[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ExecutiveDoc, 'id'>),
        }));
        list.sort((a, b) => a.sortOrder - b.sortOrder);
        setExecutives(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, execPath);
      }
    );

    return () => {
      unsubExec();
    };
  }, [canEditDaily]);

  useEffect(() => {
    if (!isRootAdmin) {
      setAdmins([]);
      return;
    }

    const adminsPath = 'admins';
    const adminsQuery = query(
      collection(db, 'admins'),
      where('workspaceId', '==', WORKSPACE_ID)
    );
    const unsubAdmins = onSnapshot(
      adminsQuery,
      (snap) => {
        const list: AdminUserDoc[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AdminUserDoc, 'id'>),
        }));
        list.sort((a, b) => a.email.localeCompare(b.email));
        setAdmins(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, adminsPath);
      }
    );

    return () => {
      unsubAdmins();
    };
  }, [isRootAdmin]);

  const effectiveSettings: WorkspaceSettingsDoc = useMemo(() => {
    const base = settings ?? {
      workspaceId: WORKSPACE_ID,
      morningNotifyEnabled: true,
      morningNotifyTime: '07:30',
      lineFormat: 'standard',
      lineHeader: '📋 รายงานการปฏิบัติงานผู้บริหาร',
      lineFooter: '',
    };
    return localLineFormat ? { ...base, lineFormat: localLineFormat } : base;
  }, [settings, localLineFormat]);

  const todayRoster = rostersByDate[todayISO];

  const {
    permission,
    requestPermission,
    triggerTestNotification,
    lastTriggeredDate,
    shouldShowMorningBanner,
    dismissMorningBanner,
  } = useMorningNotification(
    effectiveSettings.morningNotifyEnabled,
    effectiveSettings.morningNotifyTime,
    todayRoster
  );

  const previousRoster = useMemo(() => {
    const priorDates = Object.keys(rostersByDate)
      .filter((d) => d < selectedDate && rostersByDate[d].entries.length > 0)
      .sort();
    if (priorDates.length === 0) return undefined;
    return rostersByDate[priorDates[priorDates.length - 1]];
  }, [rostersByDate, selectedDate]);

  const handleSaveRoster = useCallback(
    async (
      dateStr: string,
      entries: RosterEntry[],
      dayNote: string,
      copiedToLineAt?: string
    ) => {
      const path = `dailyRosters/${dateStr}`;
      const ref = doc(db, 'dailyRosters', dateStr);
      const cleanedEntries = sanitizeEntries(entries);
      const cleanNote = dayNote.trim().slice(0, FIELD_LIMITS.DAY_NOTE_MAX);
      const existingDoc = rostersByDate[dateStr];

      try {
        if (existingDoc) {
          await updateDoc(ref, {
            entries: cleanedEntries,
            dayNote: cleanNote,
            ...(copiedToLineAt !== undefined ? { copiedToLineAt } : {}),
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(ref, {
            workspaceId: WORKSPACE_ID,
            date: dateStr,
            entries: cleanedEntries,
            dayNote: cleanNote,
            copiedToLineAt: copiedToLineAt ?? '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    [rostersByDate]
  );

  const handleMarkCopiedToLine = useCallback(
    async (dateStr: string) => {
      const existingDoc = rostersByDate[dateStr];
      if (!existingDoc) return;
      const path = `dailyRosters/${dateStr}`;
      try {
        await updateDoc(doc(db, 'dailyRosters', dateStr), {
          copiedToLineAt: new Date().toISOString().slice(0, 32),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [rostersByDate]
  );

  const handleSaveMeetings = useCallback(
    async (
      dateStr: string,
      meetings: MeetingEntry[],
      copiedToLineAt?: string
    ) => {
      const path = `dailyMeetings/${dateStr}`;
      const ref = doc(db, 'dailyMeetings', dateStr);
      const cleanedMeetings = sanitizeMeetings(meetings);
      const existingDoc = meetingsByDate[dateStr];

      try {
        if (existingDoc) {
          await updateDoc(ref, {
            meetings: cleanedMeetings,
            ...(copiedToLineAt !== undefined ? { copiedToLineAt } : {}),
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(ref, {
            workspaceId: WORKSPACE_ID,
            date: dateStr,
            meetings: cleanedMeetings,
            copiedToLineAt: copiedToLineAt ?? '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    [meetingsByDate]
  );

  const handleMarkMeetingsCopiedToLine = useCallback(
    async (dateStr: string) => {
      const existingDoc = meetingsByDate[dateStr];
      if (!existingDoc) return;
      const path = `dailyMeetings/${dateStr}`;
      try {
        await updateDoc(doc(db, 'dailyMeetings', dateStr), {
          copiedToLineAt: new Date().toISOString().slice(0, 32),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [meetingsByDate]
  );

  const handleUploadAttachments = useCallback(
    async (dateStr: string, section: AttachmentSection, files: FileList) => {
      const existing = (attachmentsByDate[dateStr] ?? []).filter(
        (a) => a.section === section
      );
      const remaining = FIELD_LIMITS.ATTACHMENT_MAX_PER_SECTION - existing.length;
      if (remaining <= 0) {
        throw new Error(
          `แนบได้สูงสุด ${FIELD_LIMITS.ATTACHMENT_MAX_PER_SECTION} ไฟล์ต่อรายการต่อวัน`
        );
      }
      const selectedFiles = Array.from(files).slice(0, remaining);
      for (const file of selectedFiles) {
        await uploadAttachmentToFirestore(dateStr, section, file);
      }
    },
    [attachmentsByDate]
  );

  const handleDeleteAttachment = useCallback(async (attachment: AttachmentDoc) => {
    await deleteAttachmentFromFirestore(attachment);
  }, []);

  const handleQuickCopyDate = useCallback(
    async (dateStr: string) => {
      const roster = rostersByDate[dateStr];
      if (!roster) return;
      const text = formatLineMessage(
        dateStr,
        roster.entries,
        roster.dayNote,
        effectiveSettings.lineFormat,
        effectiveSettings.lineHeader,
        effectiveSettings.lineFooter
      );
      try {
        await navigator.clipboard.writeText(text);
        await handleMarkCopiedToLine(dateStr);
        setCopiedDateFeedback(dateStr);
        window.setTimeout(() => setCopiedDateFeedback(null), 2500);
      } catch {
        setSelectedDate(dateStr);
      }
    },
    [rostersByDate, effectiveSettings, handleMarkCopiedToLine]
  );

  const handleUpdateSettings = useCallback(
    async (updates: {
      morningNotifyEnabled?: boolean;
      morningNotifyTime?: string;
      lineFormat?: LineFormat;
      lineHeader?: string;
      lineFooter?: string;
    }) => {
      const path = `settings/${WORKSPACE_ID}`;
      try {
        await updateDoc(doc(db, 'settings', WORKSPACE_ID), {
          ...updates,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    []
  );

  const handleAddExecutive = useCallback(
    async (data: {
      firstName: string;
      lastName: string;
      position: string;
      defaultRemark: string;
      sortOrder: number;
      isActive: boolean;
    }) => {
      const path = 'executives';
      try {
        await addDoc(collection(db, 'executives'), {
          workspaceId: WORKSPACE_ID,
          ...data,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    []
  );

  const handleUpdateExecutive = useCallback(
    async (
      execId: string,
      data: Partial<Omit<ExecutiveDoc, 'id' | 'workspaceId' | 'createdAt' | 'updatedAt'>>
    ) => {
      const path = `executives/${execId}`;
      try {
        await updateDoc(doc(db, 'executives', execId), {
          ...data,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    []
  );

  const handleDeleteExecutive = useCallback(async (execId: string) => {
    const path = `executives/${execId}`;
    try {
      await deleteDoc(doc(db, 'executives', execId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }, []);

  const handleAddAdmin = useCallback(
    async (email: string, label: string, role: AccessRole) => {
      const normalized = email.trim().toLowerCase();
      const path = `admins/${normalized}`;
      const existing = admins.find((a) => a.email === normalized);
      try {
        if (existing) {
          await updateDoc(doc(db, 'admins', normalized), {
            label,
            role,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'admins', normalized), {
            workspaceId: WORKSPACE_ID,
            email: normalized,
            label,
            role,
            addedBy: currentUser?.email?.trim().toLowerCase() ?? ROOT_ADMIN_EMAIL,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    [admins, currentUser]
  );

  const handleDeleteAdmin = useCallback(async (email: string) => {
    const normalized = email.trim().toLowerCase();
    const path = `admins/${normalized}`;
    try {
      await deleteDoc(doc(db, 'admins', normalized));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }, []);

  const handleGoogleLogin = useCallback(async () => {
    setAuthError(null);

    if (typeof navigator !== 'undefined' && /\bLine\/|\bFBAN|\bFBAV|\bInstagram/i.test(navigator.userAgent)) {
      setAuthError(
        'เบราว์เซอร์ภายในแอป LINE ไม่รองรับการเข้าสู่ระบบด้วย Google — กรุณากดคัดลอกลิงก์แล้วนำไปเปิดใน Chrome หรือ Safari แทน'
      );
      return;
    }

    setAuthChecking(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const signedEmail = (
        cred.user.email ||
        cred.user.providerData?.[0]?.email ||
        ''
      )
        .trim()
        .toLowerCase();

      if (signedEmail === ROOT_ADMIN_EMAIL) {
        if (typeof window !== 'undefined' && parseReadOnlyRoute().isReadOnly) {
          window.history.pushState({}, '', '/');
          setIsReadOnlyMode(false);
          setLockedViewSection(null);
        }
      } else if (signedEmail && cred.user.emailVerified) {
        const snap = await getDoc(doc(db, 'admins', signedEmail));
        if (snap.exists() && typeof window !== 'undefined' && parseReadOnlyRoute().isReadOnly) {
          window.history.pushState({}, '', '/');
          setIsReadOnlyMode(false);
          setLockedViewSection(null);
        }
      }
    } catch (error) {
      const err = error as { code?: string; message?: string };
      const code = err?.code ?? '';
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      const inIframe = typeof window !== 'undefined' && window.self !== window.top;

      if (code === 'auth/popup-blocked' && !inIframe) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch {
          setAuthError(
            `เบราว์เซอร์บล็อกหน้าต่างเข้าสู่ระบบ Google กรุณาอนุญาตป๊อปอัป (Pop-ups) แล้วลองอีกครั้ง (${code})`
          );
          return;
        }
      }

      if (code === 'auth/unauthorized-domain') {
        setAuthError(
          `โดเมน "${host}" ยังไม่ได้รับอนุญาตใน Firebase Authentication — กรุณาเพิ่ม "${host}" ใน Firebase Console > Authentication > Settings > Authorized domains (${code})`
        );
      } else if (code === 'auth/operation-not-allowed') {
        setAuthError(
          `ยังไม่ได้เปิดใช้งาน Google Sign-In ใน Firebase Console > Authentication > Sign-in method (${code})`
        );
      } else if (code === 'auth/popup-blocked') {
        setAuthError(
          `เบราว์เซอร์บล็อกหน้าต่างเข้าสู่ระบบ Google กรุณาอนุญาตป๊อปอัป (Pop-ups) สำหรับเว็บไซต์นี้แล้วลองใหม่ (${code})`
        );
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError(
          `หน้าต่างเข้าสู่ระบบ Google ถูกปิดก่อนเสร็จสิ้น กรุณากดเข้าสู่ระบบใหม่อีกครั้ง (${code})`
        );
      } else if (code === 'auth/network-request-failed') {
        setAuthError(
          `ไม่สามารถเชื่อมต่อบริการเข้าสู่ระบบ Google ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่ (${code})`
        );
      } else {
        setAuthError(
          `ไม่สามารถเข้าสู่ระบบด้วย Google ได้ (${code || 'unknown'}): ${err?.message ?? ''}`
        );
      }
    } finally {
      setAuthChecking(false);
    }
  }, []);

  const handleLogout = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
  }, []);

  const handleSelectDate = (dateStr: string) => {
    setSelectedDate(dateStr);
    const [y, m] = dateStr.split('-').map(Number);
    if (y !== viewYear || m - 1 !== viewMonth) {
      setViewYear(y);
      setViewMonth(m - 1);
    }
  };

  const handleOpenReadOnlyPage = (section: 'roster' | 'meetings' | null = null) => {
    const targetPath =
      section === 'roster' ? '/view/roster' : section === 'meetings' ? '/view/meetings' : '/view';
    window.history.pushState({}, '', targetPath);
    setIsReadOnlyMode(true);
    setLockedViewSection(section);
  };

  const handleEnterAdminMode = () => {
    window.history.pushState({}, '', '/');
    setIsReadOnlyMode(false);
    setLockedViewSection(null);
  };

  const handleCopyReadOnlyLink = async () => {
    const viewUrl = `${window.location.origin}/view`;
    try {
      await navigator.clipboard.writeText(viewUrl);
      setCopiedViewLink(true);
      window.setTimeout(() => setCopiedViewLink(false), 2500);
    } catch {
      handleOpenReadOnlyPage(null);
    }
  };

  // Show Read-Only view for /view, /view/roster, /view/meetings, unauthenticated visitors, and unauthorized Google accounts
  if (isReadOnlyMode || !canEditDaily) {
    return (
      <ReadOnlyViewer
        viewYear={viewYear}
        viewMonth={viewMonth}
        selectedDate={selectedDate}
        todayISO={todayISO}
        rostersByDate={rostersByDate}
        meetingsByDate={meetingsByDate}
        attachmentsByDate={attachmentsByDate}
        settings={effectiveSettings}
        dataLoading={(dataLoading && !settings) || !authReady}
        lockedSection={lockedViewSection}
        userEmail={currentUser?.email ?? currentUser?.providerData?.[0]?.email ?? null}
        isAdmin={canEditDaily}
        authChecking={authChecking}
        authError={authError}
        onGoogleLogin={handleGoogleLogin}
        onLogout={handleLogout}
        onEnterAdmin={handleEnterAdminMode}
        onDismissAuthError={() => setAuthError(null)}
        onChangeMonth={(y, m) => {
          setViewYear(y);
          setViewMonth(m);
        }}
        onSelectDate={handleSelectDate}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-20 lg:pb-10">
      {/* Desktop Top Navigation Bar (3-zone contract) */}
      <header className="hidden lg:flex items-center justify-between gap-8 px-8 h-16 bg-white border-b border-slate-200 sticky top-0 z-30">
        <a
          href="#calendar"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('calendar');
          }}
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          ปฏิทินปฏิบัติงานผู้บริหาร
        </a>

        <nav className="flex items-center gap-7 text-sm font-medium">
          <button
            type="button"
            onClick={() => setActiveTab('calendar')}
            className={`py-5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'calendar' || activeTab === 'daily'
                ? 'border-blue-900 text-blue-900 font-semibold'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            ปฏิทินรายเดือน
          </button>
          {isFullAdmin && (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('executives')}
                className={`py-5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'executives'
                    ? 'border-blue-900 text-blue-900 font-semibold'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                รายชื่อผู้บริหารหลัก
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className={`py-5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'settings'
                    ? 'border-blue-900 text-blue-900 font-semibold'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                ตั้งค่า & คนช่วยลงข้อมูล
              </button>
            </>
          )}
          <a
            href="/view"
            onClick={(e) => {
              e.preventDefault();
              handleOpenReadOnlyPage();
            }}
            className="py-5 border-b-2 border-transparent text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
          >
            <Eye className="w-4 h-4" />
            หน้าดูอย่างเดียว
          </a>
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          <PWAInstallButton />
          <button
            type="button"
            onClick={() => void handleCopyReadOnlyLink()}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedViewLink ? (
              <>
                <Check className="w-4 h-4 text-emerald-700" />
                คัดลอกลิงก์แล้ว
              </>
            ) : (
              <>
                <Link2 className="w-4 h-4 text-blue-900" />
                ลิงก์ดูอย่างเดียว
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              if (todayRoster) {
                void handleQuickCopyDate(todayISO);
              } else {
                handleSelectDate(todayISO);
                setActiveTab('calendar');
              }
            }}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-lg bg-[#06C755] px-4 py-2 text-xs font-semibold text-white hover:bg-[#05B34C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedDateFeedback === todayISO ? (
              <>
                <Check className="w-4 h-4" />
                คัดลอกวันนี้แล้ว
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                คัดลอกวันนี้ลง LINE
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => void handleLogout()}
            title={`ออกจากระบบ Admin (${currentUser?.email ?? ''})`}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-4 h-4 text-slate-600" />
            ออกจากระบบ
          </button>
        </div>
      </header>

      {/* Mobile Compact Top App Bar (56px) */}
      <header className="lg:hidden sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 flex items-center justify-between gap-2">
        <span className="text-base font-bold text-slate-900 truncate">
          {activeTab === 'calendar'
            ? 'ปฏิทินปฏิบัติงาน'
            : activeTab === 'daily'
            ? 'ลงข้อมูลรายวัน'
            : activeTab === 'executives'
            ? 'รายชื่อผู้บริหาร'
            : 'แจ้งเตือน & ตั้งค่า'}
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          <a
            href="/view"
            onClick={(e) => {
              e.preventDefault();
              handleOpenReadOnlyPage();
            }}
            className="min-h-[38px] inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 whitespace-nowrap shrink-0"
          >
            <Eye className="w-3.5 h-3.5 text-blue-900" />
            ดูอย่างเดียว
          </a>
          <PWAInstallButton />
          <button
            type="button"
            onClick={() => void handleLogout()}
            aria-label="ออกจากระบบ Admin"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Morning Briefing Banner */}
      {shouldShowMorningBanner && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4">
          <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-sm text-amber-950">
              <Bell className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                <strong>แจ้งเตือนประจำเช้า:</strong> {formatThaiFullDate(todayISO)} —{' '}
                {todayRoster && todayRoster.entries.length > 0
                  ? `บันทึกข้อมูลแล้ว ${todayRoster.entries.length} ท่าน พร้อมคัดลอกวางลง LINE`
                  : 'ยังไม่ได้ลงข้อมูลวันนี้'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {todayRoster && todayRoster.entries.length > 0 ? (
                <button
                  type="button"
                  onClick={() => void handleQuickCopyDate(todayISO)}
                  className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-[#06C755] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#05B34C] cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  คัดลอกส่ง LINE
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    handleSelectDate(todayISO);
                    setActiveTab('daily');
                  }}
                  className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                >
                  ลงข้อมูลวันนี้
                </button>
              )}
              <button
                type="button"
                onClick={dismissMorningBanner}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-amber-800 hover:bg-amber-100 cursor-pointer"
                aria-label="ปิดการแจ้งเตือนนี้"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Viewport */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
        {dataLoading && !settings ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 h-[440px] rounded-2xl bg-white border border-slate-200 animate-pulse" />
            <div className="lg:col-span-5 h-[440px] rounded-2xl bg-white border border-slate-200 animate-pulse" />
          </div>
        ) : (
          <>
            {(activeTab === 'calendar' || activeTab === 'daily') && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div
                  className={`lg:col-span-7 ${
                    activeTab === 'daily' ? 'hidden lg:block' : 'block'
                  }`}
                >
                  <CalendarMonthGrid
                    viewYear={viewYear}
                    viewMonth={viewMonth}
                    selectedDate={selectedDate}
                    todayISO={todayISO}
                    rostersByDate={rostersByDate}
                    meetingsByDate={meetingsByDate}
                    attachmentsByDate={attachmentsByDate}
                    copiedDateFeedback={copiedDateFeedback}
                    onChangeMonth={(y, m) => {
                      setViewYear(y);
                      setViewMonth(m);
                    }}
                    onSelectDate={(dateStr) => {
                      handleSelectDate(dateStr);
                    }}
                    onQuickCopyDate={(dateStr) => void handleQuickCopyDate(dateStr)}
                  />
                </div>

                <div className="lg:col-span-5 block">
                  <DailyRosterPanel
                    selectedDate={selectedDate}
                    roster={rostersByDate[selectedDate]}
                    meetingsDoc={meetingsByDate[selectedDate]}
                    attachments={attachmentsByDate[selectedDate] ?? []}
                    executives={executives}
                    profile={effectiveSettings}
                    previousRoster={previousRoster}
                    onSaveRoster={handleSaveRoster}
                    onMarkCopiedToLine={handleMarkCopiedToLine}
                    onUpdateLineFormat={async (fmt) => {
                      if (isFullAdmin) {
                        await handleUpdateSettings({ lineFormat: fmt });
                      } else {
                        setLocalLineFormat(fmt);
                      }
                    }}
                    onSaveMeetings={handleSaveMeetings}
                    onMarkMeetingsCopiedToLine={handleMarkMeetingsCopiedToLine}
                    onUploadAttachments={handleUploadAttachments}
                    onDeleteAttachment={handleDeleteAttachment}
                  />
                </div>
              </div>
            )}

            {isFullAdmin && activeTab === 'executives' && (
              <MasterRosterView
                executives={executives}
                onAddExecutive={handleAddExecutive}
                onUpdateExecutive={handleUpdateExecutive}
                onDeleteExecutive={handleDeleteExecutive}
              />
            )}

            {isFullAdmin && activeTab === 'settings' && (
              <NotificationSettingsView
                profile={effectiveSettings}
                permission={permission}
                lastTriggeredDate={lastTriggeredDate}
                currentUserEmail={currentUser?.email ?? null}
                isRootAdmin={isRootAdmin}
                admins={admins}
                onAddAdmin={handleAddAdmin}
                onDeleteAdmin={handleDeleteAdmin}
                onRequestPermission={requestPermission}
                onTriggerTest={triggerTestNotification}
                onSaveSettings={handleUpdateSettings}
              />
            )}
          </>
        )}
      </main>

      {/* Mobile Fixed Bottom Navigation Bar (64px) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe">
        <div className={`grid h-16 items-center ${isFullAdmin ? 'grid-cols-4' : 'grid-cols-2'}`}>
          <button
            type="button"
            onClick={() => setActiveTab('calendar')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 ${
              activeTab === 'calendar' ? 'text-blue-900 font-semibold' : 'text-slate-500'
            }`}
          >
            <CalendarDays className="w-5 h-5" />
            <span className="text-[11px] tracking-tight">ปฏิทิน</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('daily')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 ${
              activeTab === 'daily' ? 'text-blue-900 font-semibold' : 'text-slate-500'
            }`}
          >
            <ClipboardList className="w-5 h-5" />
            <span className="text-[11px] tracking-tight">ลงข้อมูล</span>
          </button>
          {isFullAdmin && (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('executives')}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 ${
                  activeTab === 'executives' ? 'text-blue-900 font-semibold' : 'text-slate-500'
                }`}
              >
                <Users className="w-5 h-5" />
                <span className="text-[11px] tracking-tight">รายชื่อ</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 ${
                  activeTab === 'settings' ? 'text-blue-900 font-semibold' : 'text-slate-500'
                }`}
              >
                <Settings className="w-5 h-5" />
                <span className="text-[11px] tracking-tight">ตั้งค่า</span>
              </button>
            </>
          )}
        </div>
      </nav>

      <OfflineIndicator />
    </div>
  );
}
