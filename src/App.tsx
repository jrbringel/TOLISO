import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';
import type {
  AppRoute,
  AssistantJobBanner,
  AttachedReceipt,
  ChatMessageRecord,
  ExpenseCategory,
  ExpenseRecord,
  ParsedAssistantItem,
  PendingDuplicateReview,
  UserProfile,
} from './types';
import {
  DEFAULT_BUDGET,
  DEFAULT_MONTH_KEY,
  LIMITS,
  formatBRL,
  formatMonthLabel,
  getCurrentTimeLabel,
  getDefaultDateForMonth,
  getMonthKeyFromBrDate,
  getWeekOfMonthFromBrDate,
  isDuplicateExpense,
  sanitizeIdSegment,
} from './types';
import { SAMPLE_EXPENSES, SAMPLE_MESSAGES } from './data/seedData';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginView } from './components/LoginView';
import { Sidebar } from './components/Sidebar';
import { BackgroundJobBanner } from './components/BackgroundJobBanner';
import { AssistantView } from './components/AssistantView';
import { SpreadsheetView } from './components/SpreadsheetView';
import { DashboardView } from './components/DashboardView';

function TolisoApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [profileReady, setProfileReady] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [route, setRoute] = useState<AppRoute>('assistente');
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(DEFAULT_MONTH_KEY);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [seeding, setSeeding] = useState(false);

  // Lifted Assistant & Background Processing state (persists across tab switches!)
  const [assistantInputText, setAssistantInputText] = useState('');
  const [attachedReceipt, setAttachedReceipt] = useState<AttachedReceipt | null>(null);
  const [assistantSubmitting, setAssistantSubmitting] = useState(false);
  const [assistantError, setAssistantError] = useState<string | null>(null);
  const [pendingDuplicate, setPendingDuplicate] = useState<PendingDuplicateReview | null>(null);
  const [jobBanner, setJobBanner] = useState<AssistantJobBanner>({ status: 'idle', message: '' });

  // Synchronous ref lock prevents accidental double-submission / duplicate receipt entries
  const submittingRef = useRef(false);
  const expensesRef = useRef<ExpenseRecord[]>([]);
  useEffect(() => {
    expensesRef.current = expenses;
  }, [expenses]);

  // Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (!currentUser) {
        setProfile(null);
        setProfileReady(false);
        setExpenses([]);
        setMessages([]);
        setAttachedReceipt(null);
        setAssistantInputText('');
        setPendingDuplicate(null);
        setJobBanner({ status: 'idle', message: '' });
      }
    });
    return unsubscribe;
  }, []);

  // Ensure user profile doc exists before subcollection writes (Master Gate)
  useEffect(() => {
    if (!authReady || !user) return;
    const uid = user.uid;
    let cancelled = false;

    const ensureProfile = async () => {
      const profileRef = doc(db, 'users', uid);
      try {
        const snap = await getDoc(profileRef);
        if (cancelled) return;
        if (snap.exists()) {
          setProfile(snap.data() as UserProfile);
        } else {
          const initialName = (user.displayName || 'Mariana Costa')
            .trim()
            .slice(0, LIMITS.DISPLAY_NAME_MAX);
          const initialProfile: UserProfile = {
            ownerId: uid,
            displayName: initialName,
            planLabel: 'Plano Familiar',
            monthlyBudget: DEFAULT_BUDGET,
          };
          await setDoc(profileRef, {
            ...initialProfile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          if (!cancelled) {
            setProfile(initialProfile);
          }
        }
        if (!cancelled) {
          setProfileReady(true);
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
      }
    };

    void ensureProfile();
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // Live expenses listener (owner-scoped + bounded limit; filtered/sorted client-side)
  useEffect(() => {
    if (!authReady || !user || !profileReady) return;
    const uid = user.uid;
    const expPath = `users/${uid}/expenses`;
    const q = query(collection(db, expPath), where('ownerId', '==', uid), limit(300));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const rows: ExpenseRecord[] = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...(docSnap.data() as Omit<ExpenseRecord, 'id'>),
        }));
        rows.sort((a, b) => {
          const ta = a.createdAt?.toMillis?.() ?? 0;
          const tb = b.createdAt?.toMillis?.() ?? 0;
          return tb - ta;
        });
        setExpenses(rows);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, expPath);
      },
    );
    return unsubscribe;
  }, [authReady, user, profileReady]);

  // Live chat messages listener
  useEffect(() => {
    if (!authReady || !user || !profileReady) return;
    const uid = user.uid;
    const msgPath = `users/${uid}/messages`;
    const q = query(collection(db, msgPath), where('ownerId', '==', uid), limit(100));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const rows: ChatMessageRecord[] = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...(docSnap.data() as Omit<ChatMessageRecord, 'id'>),
        }));
        rows.sort((a, b) => {
          const ta = a.createdAt?.toMillis?.() ?? 0;
          const tb = b.createdAt?.toMillis?.() ?? 0;
          if (ta !== tb) return ta - tb;
          return a.role === 'user' ? -1 : 1;
        });
        setMessages(rows);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, msgPath);
      },
    );
    return unsubscribe;
  }, [authReady, user, profileReady]);

  const monthExpenses = useMemo(
    () => expenses.filter((row) => row.monthKey === selectedMonthKey),
    [expenses, selectedMonthKey],
  );

  const handleGoogleSignIn = useCallback(async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      setRoute('assistente');
    } catch (error) {
      const code =
        error && typeof error === 'object' && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user') {
        setAuthError('Login cancelado. Clique em "Continuar com Google" quando estiver pronto.');
      } else {
        setAuthError('Não foi possível entrar com o Google. Tente novamente.');
      }
    } finally {
      setSigningIn(false);
    }
  }, []);

  const handleLogout = useCallback(async () => {
    await signOut(auth);
  }, []);

  const handleSeedSampleData = useCallback(async () => {
    if (!user || !profileReady || seeding) return;
    const uid = user.uid;
    setSeeding(true);
    try {
      const batch = writeBatch(db);
      for (const exp of SAMPLE_EXPENSES) {
        const ref = doc(db, `users/${uid}/expenses`, exp.id);
        batch.set(ref, {
          ownerId: uid,
          date: exp.date,
          monthKey: exp.monthKey,
          description: exp.description,
          category: exp.category,
          source: exp.source,
          amount: exp.amount,
          weekOfMonth: exp.weekOfMonth,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const msg of SAMPLE_MESSAGES) {
        const ref = doc(db, `users/${uid}/messages`, msg.id);
        batch.set(ref, {
          ownerId: uid,
          role: msg.role,
          content: msg.content,
          timeLabel: msg.timeLabel,
          extractedItems: msg.extractedItems,
          extractedTotal: msg.extractedTotal,
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
    } finally {
      setSeeding(false);
    }
  }, [user, profileReady, seeding]);

  const handleAddManualExpense = useCallback(
    async (input: {
      description: string;
      category: ExpenseCategory;
      amount: number;
      date: string;
    }) => {
      if (!user || !profileReady) return;
      const uid = user.uid;
      const id = sanitizeIdSegment('exp');
      const path = `users/${uid}/expenses/${id}`;
      try {
        await setDoc(doc(db, `users/${uid}/expenses`, id), {
          ownerId: uid,
          date: input.date,
          monthKey: getMonthKeyFromBrDate(input.date),
          description: input.description.trim().slice(0, LIMITS.DESCRIPTION_MAX),
          category: input.category,
          source: 'Manual',
          amount: Math.round(input.amount * 100) / 100,
          weekOfMonth: getWeekOfMonthFromBrDate(input.date),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [user, profileReady],
  );

  const handleUpdateExpense = useCallback(
    async (
      id: string,
      input: {
        description: string;
        category: ExpenseCategory;
        amount: number;
        date: string;
      },
    ) => {
      if (!user || !profileReady) return;
      const uid = user.uid;
      const path = `users/${uid}/expenses/${id}`;
      try {
        await updateDoc(doc(db, `users/${uid}/expenses`, id), {
          date: input.date,
          monthKey: getMonthKeyFromBrDate(input.date),
          description: input.description.trim().slice(0, LIMITS.DESCRIPTION_MAX),
          category: input.category,
          amount: Math.round(input.amount * 100) / 100,
          weekOfMonth: getWeekOfMonthFromBrDate(input.date),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [user, profileReady],
  );

  const handleDeleteExpense = useCallback(
    async (id: string) => {
      if (!user || !profileReady) return;
      const uid = user.uid;
      const path = `users/${uid}/expenses/${id}`;
      try {
        await deleteDoc(doc(db, `users/${uid}/expenses`, id));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [user, profileReady],
  );

  const handleUpdateBudget = useCallback(
    async (monthlyBudget: number) => {
      if (!user || !profileReady) return;
      const uid = user.uid;
      const path = `users/${uid}`;
      try {
        await updateDoc(doc(db, 'users', uid), {
          monthlyBudget,
          updatedAt: serverTimestamp(),
        });
        setProfile((prev) => (prev ? { ...prev, monthlyBudget } : prev));
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [user, profileReady],
  );

  const writeAssistantTurnBatch = useCallback(
    async (
      userText: string | null,
      assistantReply: string,
      itemsToSave: ParsedAssistantItem[],
      fallbackMonthKey: string,
    ) => {
      if (!user || !profileReady) return;
      const uid = user.uid;
      const timeLabel = getCurrentTimeLabel().slice(0, LIMITS.TIME_LABEL_MAX);
      const safeItems = itemsToSave.slice(0, LIMITS.MAX_EXTRACTED_ITEMS);
      const defaultDate = getDefaultDateForMonth(fallbackMonthKey);
      const extractedTotal =
        Math.round(safeItems.reduce((sum, item) => sum + item.amount, 0) * 100) / 100;

      try {
        const batch = writeBatch(db);

        if (userText) {
          const userMsgId = sanitizeIdSegment('msgu');
          batch.set(doc(db, `users/${uid}/messages`, userMsgId), {
            ownerId: uid,
            role: 'user',
            content: userText.trim().slice(0, LIMITS.CONTENT_MAX),
            timeLabel,
            extractedItems: [],
            extractedTotal: 0,
            createdAt: serverTimestamp(),
          });
        }

        for (const item of safeItems) {
          const expId = sanitizeIdSegment('expa');
          const dateBr =
            item.date && /^[0-9]{2}\/[0-9]{2}\/[0-9]{4}$/.test(item.date)
              ? item.date
              : defaultDate;
          batch.set(doc(db, `users/${uid}/expenses`, expId), {
            ownerId: uid,
            date: dateBr,
            monthKey: getMonthKeyFromBrDate(dateBr),
            description: item.description.trim().slice(0, LIMITS.DESCRIPTION_MAX),
            category: item.category,
            source: 'Via assistente',
            amount: Math.round(item.amount * 100) / 100,
            weekOfMonth: getWeekOfMonthFromBrDate(dateBr),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        const botMsgId = sanitizeIdSegment('msgb');
        batch.set(doc(db, `users/${uid}/messages`, botMsgId), {
          ownerId: uid,
          role: 'assistant',
          content: assistantReply.trim().slice(0, LIMITS.CONTENT_MAX),
          timeLabel,
          extractedItems: safeItems.map((it) => ({
            description: it.description.trim().slice(0, LIMITS.DESCRIPTION_MAX),
            category: it.category,
            amount: Math.round(it.amount * 100) / 100,
          })),
          extractedTotal,
          createdAt: serverTimestamp(),
        });

        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `users/${uid}/messages`);
      }
    },
    [user, profileReady],
  );

  // Background-safe submission handler lifted above tab unmounts
  const handleSubmitAssistantTurn = useCallback(async () => {
    if (submittingRef.current || !user || !profileReady) return;
    const trimmed = assistantInputText.trim().slice(0, LIMITS.CONTENT_MAX);
    const receipt = attachedReceipt;
    if (!trimmed && !receipt) return;

    const targetMonthKey = selectedMonthKey;
    const targetMonthLabel = formatMonthLabel(targetMonthKey);
    const targetDefaultDate = getDefaultDateForMonth(targetMonthKey);
    const monthlyBudget = profile?.monthlyBudget ?? DEFAULT_BUDGET;
    const currentMonthItems = expensesRef.current.filter((e) => e.monthKey === targetMonthKey);
    const monthTotal = currentMonthItems.reduce((sum, e) => sum + e.amount, 0);

    submittingRef.current = true;
    setAssistantSubmitting(true);
    setAssistantError(null);
    setPendingDuplicate(null);
    setJobBanner({
      status: 'processing',
      message: receipt
        ? `Processando comprovante "${receipt.name}" para ${targetMonthLabel}...`
        : `Processando gasto para ${targetMonthLabel}...`,
      monthKey: targetMonthKey,
    });

    try {
      const existingSummary = `Total gasto em ${targetMonthLabel}: ${formatBRL(monthTotal)} de um orçamento de ${formatBRL(monthlyBudget)} (${currentMonthItems.length} lançamentos).`;

      const response = await fetch('/api/assistant/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          imageBase64: receipt?.base64,
          imageMimeType: receipt?.mimeType,
          monthLabel: targetMonthLabel,
          defaultDate: targetDefaultDate,
          existingSummary,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        reply?: string;
        items?: ParsedAssistantItem[];
      };

      if (!response.ok) {
        throw new Error(data.error || 'Erro ao conversar com o assistente.');
      }

      const userLabel =
        trimmed || (receipt ? `Comprovante anexado: ${receipt.name}` : 'Novo comprovante');
      const rawItems = Array.isArray(data.items) ? data.items : [];
      const reply = data.reply || 'Pronto, analisei sua mensagem.';

      // Layer 3 duplicate guard: check against existing expenses in the latest snapshot
      const latestExpenses = expensesRef.current;
      const newItems: ParsedAssistantItem[] = [];
      const duplicateItems: ParsedAssistantItem[] = [];

      for (const item of rawItems) {
        const candidateDate =
          item.date && /^[0-9]{2}\/[0-9]{2}\/[0-9]{4}$/.test(item.date)
            ? item.date
            : targetDefaultDate;
        const candidate = {
          description: item.description,
          category: item.category,
          amount: item.amount,
          date: candidateDate,
        };
        if (isDuplicateExpense(candidate, latestExpenses)) {
          duplicateItems.push(candidate);
        } else {
          newItems.push(candidate);
        }
      }

      if (duplicateItems.length > 0) {
        if (newItems.length > 0) {
          await writeAssistantTurnBatch(userLabel, reply, newItems, targetMonthKey);
        } else {
          await writeAssistantTurnBatch(
            userLabel,
            'Identifiquei um lançamento muito parecido já cadastrado nesta data e valor. Confirme abaixo se deseja duplicar.',
            [],
            targetMonthKey,
          );
        }
        setPendingDuplicate({
          userText: userLabel,
          assistantReply: reply,
          monthKey: targetMonthKey,
          duplicateItems,
          savedCount: newItems.length,
        });
        setJobBanner({
          status: 'duplicate',
          message: `Possível duplicidade detectada em ${targetMonthLabel}. Revise no Assistente antes de salvar.`,
          monthKey: targetMonthKey,
        });
      } else {
        await writeAssistantTurnBatch(userLabel, reply, newItems, targetMonthKey);
        setJobBanner({
          status: 'success',
          message:
            newItems.length > 0
              ? `${newItems.length} ${newItems.length === 1 ? 'lançamento adicionado' : 'lançamentos adicionados'} em ${targetMonthLabel}.`
              : `Resposta do assistente pronta para ${targetMonthLabel}.`,
          monthKey: targetMonthKey,
        });
      }

      setAssistantInputText('');
      setAttachedReceipt(null);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Não foi possível enviar sua mensagem. Tente novamente.';
      setAssistantError(message);
      setJobBanner({
        status: 'error',
        message,
        monthKey: targetMonthKey,
      });
    } finally {
      submittingRef.current = false;
      setAssistantSubmitting(false);
    }
  }, [
    user,
    profileReady,
    assistantInputText,
    attachedReceipt,
    selectedMonthKey,
    profile?.monthlyBudget,
    writeAssistantTurnBatch,
  ]);

  const handleConfirmDuplicates = useCallback(async () => {
    if (!pendingDuplicate) return;
    const { duplicateItems, monthKey } = pendingDuplicate;
    await writeAssistantTurnBatch(
      null,
      `Adicionado conforme sua confirmação (${duplicateItems.length} ${duplicateItems.length === 1 ? 'item' : 'itens'}).`,
      duplicateItems,
      monthKey,
    );
    setPendingDuplicate(null);
    setJobBanner({
      status: 'success',
      message: `${duplicateItems.length} ${duplicateItems.length === 1 ? 'lançamento confirmado' : 'lançamentos confirmados'} em ${formatMonthLabel(monthKey)}.`,
      monthKey,
    });
  }, [pendingDuplicate, writeAssistantTurnBatch]);

  const handleDismissDuplicates = useCallback(() => {
    setPendingDuplicate(null);
    setJobBanner({ status: 'idle', message: '' });
  }, []);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-light-surface flex items-center justify-center">
        <div className="flex items-center gap-gutter-sm text-light-on-surface-variant font-body text-body-md">
          <span
            className="material-symbols-outlined text-[20px] text-light-primary animate-spin"
            aria-hidden="true"
          >
            progress_activity
          </span>
          <span>Carregando Toliso...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <LoginView
        onGoogleSignIn={handleGoogleSignIn}
        signingIn={signingIn}
        authError={authError}
      />
    );
  }

  const displayName = profile?.displayName || user.displayName || 'Mariana Costa';
  const monthlyBudget = profile?.monthlyBudget ?? DEFAULT_BUDGET;

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-light-surface text-light-on-surface">
      <Sidebar
        route={route}
        onNavigate={setRoute}
        profile={profile}
        fallbackName={displayName}
        onLogout={() => void handleLogout()}
        mobileOpen={mobileOpen}
        onSetMobileOpen={setMobileOpen}
        assistantProcessing={assistantSubmitting}
      />

      <main className="flex-1 p-gutter-md lg:p-gutter-xl min-w-0">
        <BackgroundJobBanner
          banner={jobBanner}
          currentRoute={route}
          onNavigate={setRoute}
          onDismiss={() => setJobBanner({ status: 'idle', message: '' })}
        />

        {route === 'assistente' && (
          <AssistantView
            messages={messages}
            expenses={monthExpenses}
            monthKey={selectedMonthKey}
            onChangeMonth={setSelectedMonthKey}
            monthlyBudget={monthlyBudget}
            userName={displayName}
            inputText={assistantInputText}
            onInputTextChange={setAssistantInputText}
            attachedReceipt={attachedReceipt}
            onAttachReceipt={setAttachedReceipt}
            submitting={assistantSubmitting}
            errorMsg={assistantError}
            onSetErrorMsg={setAssistantError}
            pendingDuplicate={pendingDuplicate}
            onConfirmDuplicates={handleConfirmDuplicates}
            onDismissDuplicates={handleDismissDuplicates}
            onSubmitTurn={handleSubmitAssistantTurn}
            onNavigate={setRoute}
            onSeedSampleData={handleSeedSampleData}
            seeding={seeding}
          />
        )}

        {route === 'planilha' && (
          <SpreadsheetView
            expenses={monthExpenses}
            monthKey={selectedMonthKey}
            onChangeMonth={setSelectedMonthKey}
            monthlyBudget={monthlyBudget}
            onAddManualExpense={handleAddManualExpense}
            onUpdateExpense={handleUpdateExpense}
            onDeleteExpense={handleDeleteExpense}
            onSeedSampleData={handleSeedSampleData}
            onNavigate={setRoute}
            seeding={seeding}
          />
        )}

        {route === 'dashboard' && (
          <DashboardView
            expenses={monthExpenses}
            monthKey={selectedMonthKey}
            onChangeMonth={setSelectedMonthKey}
            monthlyBudget={monthlyBudget}
            onUpdateBudget={handleUpdateBudget}
            onNavigate={setRoute}
          />
        )}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <TolisoApp />
    </ErrorBoundary>
  );
}
