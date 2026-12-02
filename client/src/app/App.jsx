import { FriendlyDateInput } from '../components/FriendlyDateInput.jsx';
import { workspaceText } from '../lib/workspace-text.js';
import { calendarDate, friendlyDate, friendlyDateRange } from '../lib/friendly-date.js';
import { setManifestLanguage } from '../lib/manifest-language.js';
import { GettingStarted } from '../features/demo/GettingStarted.jsx';
import { TutorialDialog } from '../features/demo/TutorialDialog.jsx';
import { DemoGuides } from '../features/demo/DemoGuides.jsx';
import { CreationGuide } from '../features/demo/CreationGuide.jsx';
import { GuideAvatar } from '../features/demo/GuideAvatar.jsx';
import { MoneyDateField } from '../components/MoneyDateField.jsx';
import { priorMonthIncomeDate } from '../../../shared/money-dates.js';
import { IncomeAllocation } from '../components/IncomeAllocation.jsx';
import { WithdrawalAmount } from '../components/WithdrawalAmount.jsx';
import { randomId } from '../../../shared/id.js';
import { formText } from '../../../shared/companion-form-language.js';
import { WorkspaceReceiptScan } from '../features/assistant/ReceiptScan.jsx';
import { receiptReview } from '../features/assistant/receipt-review.js';
import { Currencies, CurrencyFields } from '../features/settings/Currencies.jsx';
import { CurrencyReport } from '../components/CurrencyReport.jsx';
import { TransactionDetailsDialog } from '../features/money/TransactionDetailsDialog.jsx';
import { ExpenseCategoryPick } from '../features/money/ExpenseCategoryPick.jsx';
import { moneyCategories } from '../features/money/MoneyCategoryField.jsx';
import { ReceiptSplits, prepareReceiptLines } from '../features/money/ReceiptSplits.jsx';
import { WorkspaceTabs } from '../components/WorkspaceTabs.jsx';
import {
  budgetSpending,
  entryCategories,
  workspaceMoneyCategories,
} from '../../../shared/expense-splits.js';
import { PhoneQuickActions } from '../components/PhoneQuickActions.jsx';
import { MoneyReviewQueue, ReceiptDraftList } from '../features/money/MoneyReviewQueue.jsx';
import { TransactionRegister } from '../features/money/TransactionRegister.jsx';
import { receiptDrafts, removeReceiptDraft, storeReceiptDraft } from '../lib/receipt-review.js';
import { BudgetOverview } from '../features/money/BudgetOverview.jsx';
import { SpendingBalance, TodayMoneySummary } from '../components/SpendingBalance.jsx';
import {
  formatMoney,
  rateLabel,
  currencyOf,
  captureRates,
  savedRates,
  currencyCatalog,
} from '../../../shared/currency.js';
import { Everyday } from '../features/today/Everyday.jsx';
import { Sessions } from '../features/settings/Sessions.jsx';
import { InstallApp } from '../features/settings/InstallApp.jsx';
import { ReportEmails } from '../features/settings/ReportEmails.jsx';
import { ThemePreference } from '../features/settings/ThemePreference.jsx';
import { WorkspaceControls } from '../features/settings/WorkspaceControls.jsx';
import { PasswordForm } from '../features/auth/PasswordForm.jsx';
import { WorkspaceSkeleton } from '../features/auth/WorkspaceLoading.jsx';
import { CompanionChat } from '../features/assistant/CompanionChat.jsx';
import {
  CompanionLook,
  CompanionLookProvider,
  useCompanionLook,
} from '../features/assistant/CompanionLook.jsx';
import { companionName } from '../features/assistant/Character.jsx';
import { CompanionGuide } from '../features/demo/CompanionGuide.jsx';
import { SavedItems } from '../features/money/SavedItems.jsx';
import { SavedItemIcon } from '../features/money/SavedItemIcon.jsx';
import { CompanionChangeReview } from '../features/assistant/CompanionChangeReview.jsx';
import { RecordStatus } from '../features/assistant/RecordStatus.jsx';
import { useRecordReviewViewport } from '../features/assistant/useRecordReviewViewport.js';
import {
  canReviewChange,
  changeCandidates,
  changeTable,
  companionChangeSchema,
} from '../../../shared/companion-changes.js';

import { Stat, CardTitle, Empty, Donut, Field, HelpNote } from '../components/ui.jsx';
import { LaunchSettings } from '../features/settings/LaunchSettings.jsx';
import { AccountTrust } from '../features/settings/AccountTrust.jsx';
import { SetupStatus } from '../features/settings/SetupStatus.jsx';
import { mutateAndRefresh, SaveStateError } from '../lib/mutation.js';
import {
  canSyncOffline,
  newOfflineEntry,
  offlineAccount,
  offlineKind,
  pendingEntries,
  queueChanged,
  rememberOfflineAccount,
  retryableEntryError,
  storeOfflineEntry,
  syncOfflineEntries,
} from '../lib/offline-entries.js';
import { OfflineQueue } from '../features/settings/OfflineQueue.jsx';
import { offlineStatus } from '../lib/offline-status.js';
import { TodayScreen } from '../features/today/Today.jsx';
import { closeDayValues } from '../../../shared/today.js';
import '../styles/today.css';
import { DailyLife } from '../features/daily/DailyLife.jsx';
import { mergePlan, captureSchema, rescheduleSchema, rescheduled } from '../../../shared/daily.js';
import '../styles/daily.css';
import {
  BudgetAlerts,
  DayCheckIn,
  Forecasts,
  SubscriptionReview,
  History,
} from '../features/insights/Insights.jsx';
import { checkVoid } from '../../../shared/insights.js';
import '../styles/insights.css';
import React, { lazy, useState, useEffect, useRef, useMemo } from 'react';
import { LazySection } from '../components/ErrorBoundary.jsx';
import { recoverableImport } from '../lib/chunk-recovery.js';
import { flushSync } from 'react-dom';

import {
  Camera,
  LayoutDashboard,
  Wallet,
  CheckSquare,
  Sparkles,
  Settings,
  ArrowUpRight,
  ArrowDownLeft,
  Plus,
  ChevronRight,
  ArrowRight,
  X,
  Search,
  Bell,
  CalendarDays,
  PiggyBank,
  MoreHorizontal,
  ShoppingBag,
  Repeat,
  Mail,
  Check,
  LogOut,
  Target,
  Leaf,
  Users,
  Play,
  Compass,
  Menu,
  FileChartColumn,
  WifiOff,
  RefreshCw,
  CheckCircle2,
  CircleAlert,
} from 'lucide-react';
import {
  balances,
  cents,
  today,
  periodSummary,
  checkEntry,
  expensePayment,
  settleEntry,
  nextRenewal,
  daysUntil,
  DEFAULT_TASK_CATEGORIES,
  taskCategory,
} from '../../../shared/domain.js';
import { demoData } from '../features/demo/data.js';
import {
  entrySchema,
  expenseItem,
  schemas,
  taskCategorySchema,
} from '../../../shared/validation.js';
import { request, demoAdmin } from '../features/auth/Auth.jsx';
import { DemoTrailer } from '../features/demo/DemoTrailer.jsx';
import { hasAccess, visibleData, APP_LABELS } from '../../../shared/access.js';
import '../styles/styles.css';
import '../styles/access.css';
import '../features/settings/settings-workspace.css';
import '../styles/navigation.css';
import { TaskCategoryField, TaskCategoryBreakdown } from '../features/tasks/TaskCategories.jsx';
import {
  PlanningTaskRow,
  SavingsGoals,
  WeeklyReview,
  PlanningCalendar,
} from '../features/planning/Planning.jsx';
import {
  completeDemoTask,
  checkGoalMove,
  checkUnassignedWithdrawal,
  PlannerError,
} from '../../../shared/planner.js';
import { subtaskSchema } from '../../../shared/validation.js';
import '../styles/planning.css';
const Reports = lazy(() =>
  recoverableImport(() => import('../features/reports/Reports.jsx')).then((module) => ({
    default: module.Reports,
  }))
);
const UserManager = lazy(() =>
  recoverableImport(() => import('../features/users/UserManager.jsx')).then((module) => ({
    default: module.UserManager,
  }))
);
const MonthlyMoneyView = lazy(() =>
  recoverableImport(() => import('../features/money/MonthlyMoney.jsx')).then((module) => ({
    default: module.MonthlyMoney,
  }))
);
function MonthlyMoney(props) {
  return (
    <LazySection
      component="MonthlyMoney"
      language={props.language}
      fallback={
        <div className="finance-chart-skeleton" style={{ minBlockSize: 280 }} aria-hidden="true" />
      }
    >
      <MonthlyMoneyView {...props} />
    </LazySection>
  );
}
const money = formatMoney;
const categories = moneyCategories;
const pages = {
  overview: { name: 'Overview', icon: LayoutDashboard },
  money: { name: 'Money', icon: Wallet },
  tasks: { name: 'Tasks', icon: CheckSquare },
  reports: { name: 'Reports', icon: FileChartColumn },
  users: { name: 'Users & access', icon: Users },
  settings: { name: 'Settings', icon: Settings },
};
export default function App({ session }) {
  const account = `daywell-companion:${session.mode}:${session.user.id}`;
  return (
    <CompanionLookProvider key={account} account={account}>
      <Workspace session={session} />
    </CompanionLookProvider>
  );
}

function Workspace({ session }) {
  const { mode, onLogout, onExpired, onPreview } = session,
    user = session.user;
  const can = (app) => hasAccess(user, app);
  const allowed = (page) =>
    page !== 'assistant' &&
    (page === 'overview' ||
      page === 'settings' ||
      (page === 'users'
        ? user.role === 'admin'
        : page === 'reports'
          ? can('money') || can('tasks')
          : can(page)));
  const demoKey = user.id === 'demo-admin' ? 'daywell-demo' : 'daywell-demo-' + user.id;
  const [isPhone, setIsPhone] = useState(() => window.matchMedia('(max-width:700px)').matches),
    [sidebarOpen, setSidebarOpen] = useState(() => !window.matchMedia('(max-width:700px)').matches);
  const navigationToggle = useRef();
  const phoneNavigation = useRef(null);
  const viewTransition = useRef();
  useEffect(() => {
    const bar = phoneNavigation.current;
    if (!bar) return;
    const root = document.documentElement;
    const measure = () =>
      root.style.setProperty('--phone-bar-height', bar.getBoundingClientRect().height + 'px');
    const observer = new ResizeObserver(measure);
    measure();
    observer.observe(bar);
    return () => {
      observer.disconnect();
      root.style.removeProperty('--phone-bar-height');
    };
  }, [isPhone]);
  useEffect(() => {
    const skip = () => viewTransition.current?.skipTransition();
    window.addEventListener('scroll', skip, true);
    window.addEventListener('wheel', skip, { passive: true });
    return () => {
      window.removeEventListener('scroll', skip, true);
      window.removeEventListener('wheel', skip);
    };
  }, []);
  const languageKey = 'yawmeh:workspace-language:' + mode + ':' + user.id;
  const [language, setLanguage] = useState(() => {
    try {
      const saved = localStorage.getItem(languageKey);
      if (saved === 'en' || saved === 'ar') return saved;
    } catch {}
    return document.documentElement.lang === 'ar' ? 'ar' : 'en';
  });
  useEffect(() => setManifestLanguage(language), [language]);
  const t = workspaceText(language || document.documentElement.lang);
  const pageLoading = (
    <section className="page-loading" role="status">
      <span className="sr-only">{t('Loading…')}</span>
      <WorkspaceSkeleton />
    </section>
  );
  const [receiptQueue, setReceiptQueue] = useState(() =>
    mode === 'live' && can('money') ? receiptDrafts(user.id) : []
  );
  useEffect(() => {
    if (mode !== 'live' || !can('money')) return;
    const reloadDrafts = (event) => {
      if (event.key === null || event.key.startsWith('yawmeh:receipt-review:' + user.id + ':'))
        setReceiptQueue(receiptDrafts(user.id));
    };
    window.addEventListener('storage', reloadDrafts);
    return () => window.removeEventListener('storage', reloadDrafts);
  }, [mode, user.id, user.permissions]);
  function switchLanguage() {
    const next = (language || document.documentElement.lang) === 'ar' ? 'en' : 'ar';
    setLanguage(next);
    try {
      localStorage.setItem(languageKey, next);
      localStorage.setItem('daywell-companion:' + mode + ':' + user.id + ':language', next);
    } catch {}
    window.dispatchEvent(new CustomEvent('yawmeh:workspace-language', { detail: next }));
  }
  useEffect(() => {
    const media = window.matchMedia('(max-width:700px)'),
      resize = () => {
        setIsPhone(media.matches);
        setSidebarOpen(!media.matches);
      };
    media.addEventListener('change', resize);
    return () => media.removeEventListener('change', resize);
  }, []);
  useEffect(() => {
    if (!sidebarOpen) return;
    const escape = (event) => {
      if (event.key === 'Escape' && !document.querySelector('dialog[open],.companion-chat-panel')) {
        closeNavigation();
      }
    };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [sidebarOpen]);
  function closeNavigation() {
    setSidebarOpen(false);
    requestAnimationFrame(() => navigationToggle.current?.focus());
  }
  function showTutorials() {
    if (isPhone) closeNavigation();
    setTutorials(true);
  }
  function showTrailer() {
    if (isPhone) closeNavigation();
    setTrailer(true);
  }
  function showGuide() {
    if (isPhone) closeNavigation();
    setGettingStarted(true);
  }
  const [gettingStarted, setGettingStarted] = useState(false),
    [guideActive, setGuideActive] = useState(false);
  const [firstTaskId, setFirstTaskId] = useState(null);
  const [tutorials, setTutorials] = useState(false),
    [trailer, setTrailer] = useState(false),
    [overviewTab, setOverviewTab] = useState('checkin');
  const [transactionType, setTransactionType] = useState('');
  const [reportArea, setReportArea] = useState(null);
  const activeReportArea = reportArea || (can('money') ? 'money' : 'tasks');
  const learningKey = `daywell-companion:${mode}:${user.id}:learned`;
  const [learning, setLearning] = useState(null),
    [guideScan, setGuideScan] = useState(false);
  const [learned, setLearned] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(learningKey));
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });
  async function signOut() {
    try {
      await onLogout();
    } catch (e) {
      setError(e.message);
    }
  }
  const [page, setPage] = useState(() => {
      const view = new URLSearchParams(location.hash.slice(1)).get('view');
      if (view === 'users' && user.role === 'admin') {
        history.replaceState(null, '', location.pathname + location.search);
        return 'users';
      }
      return 'overview';
    }),
    [data, setData] = useState(() => {
      if (mode === 'live') return visibleData(session.data, user);
      let saved;
      try {
        saved = JSON.parse(localStorage.getItem(demoKey));
      } catch {}
      return visibleData(
        saved || { ...demoData(), settings: { name: user.name, email: '' } },
        user
      );
    }),
    [launcher, setLauncher] = useState(false),
    [modal, setModal] = useState(null),
    [lastSaved, setLastSaved] = useState(null),
    [toast, setToast] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [filter, setFilter] = useState(can('money') ? (can('tasks') ? 'all' : 'money') : 'tasks'),
    [tab, setTab] = useState('transactions'),
    [query, setQuery] = useState(''),
    [taskFilter, setTaskFilter] = useState('all'),
    [categoryFilter, setCategoryFilter] = useState('');
  const mutationBusy = useRef(false),
    refreshLock = useRef(false);
  const [needsRefresh, setNeedsRefresh] = useState(false),
    [, tickClock] = useState(0);
  const offlineMoney = mode === 'live' && can('money'),
    offlineTasks = mode === 'live' && can('tasks');
  const offlineEnabled = offlineMoney || offlineTasks;
  const [offline, setOffline] = useState(() => !navigator.onLine),
    [queued, setQueued] = useState([]),
    [offlineReady, setOfflineReady] = useState(false);
  const [syncingOffline, setSyncingOffline] = useState(false);
  const showOfflinePanel = offline || queued.some((record) => record.error);
  const retrySync = useRef(() => {});

  useEffect(() => {
    if (mode !== 'live') return;
    rememberOfflineAccount(
      offlineEnabled
        ? {
            id: String(user.id),
            tasks: offlineTasks,
            currency: data.settings.last_currency,
            currencies: offlineMoney
              ? currencyCatalog(data.settings).map(({ code, rate }) => ({ code, rate }))
              : [],
          }
        : null
    );
  }, [
    mode,
    user.id,
    offlineEnabled,
    offlineMoney,
    offlineTasks,
    data.settings.current_rate,
    data.settings.custom_currencies,
    data.settings.last_currency,
  ]);
  useEffect(() => {
    if (!offlineEnabled || !import.meta.env.PROD || !navigator.serviceWorker || !window.caches)
      return;
    let active = true;
    const check = async () => {
      const cached = await caches.match('/offline.html', { ignoreSearch: true }).catch(() => null);
      if (active)
        setOfflineReady(
          !!(
            navigator.serviceWorker.controller &&
            offlineAccount()?.id === String(user.id) &&
            cached
          )
        );
    };
    navigator.serviceWorker.addEventListener('controllerchange', check);
    void check();
    return () => {
      active = false;
      navigator.serviceWorker.removeEventListener('controllerchange', check);
    };
  }, [offlineEnabled, user.id]);
  useEffect(() => {
    if (!offlineEnabled) return;
    const controller = new AbortController();
    const canSyncRecord = (record) =>
      canSyncOffline(record, { money: offlineMoney, tasks: offlineTasks });
    const update = () => setQueued(pendingEntries(user.id).filter(canSyncRecord));
    const sync = async () => {
      setOffline(!navigator.onLine);
      if (
        !navigator.onLine ||
        mutationBusy.current ||
        !pendingEntries(user.id).some((record) => !record.error && canSyncRecord(record))
      )
        return;
      mutationBusy.current = true;
      setBusy(true);
      setSyncingOffline(true);
      let saved = 0;
      try {
        await syncOfflineEntries(
          user.id,
          (value, kind) => api('/' + kind, 'POST', value, { signal: controller.signal }),
          () => {
            saved++;
          },
          canSyncRecord
        );
        if (saved && !controller.signal.aborted) {
          setData(await api('/data', 'GET', undefined, { signal: controller.signal }));
          refreshLock.current = false;
          setNeedsRefresh(false);
          setLastSaved(new Date());
          setToast({ offlineNotice: { synced: saved } });
        }
      } catch (e) {
        if (!controller.signal.aborted) {
          if (saved) {
            refreshLock.current = true;
            setNeedsRefresh(true);
          }
          setError(
            saved ? 'Offline records synced. Refresh to see your latest records.' : e.message
          );
        }
      } finally {
        mutationBusy.current = false;
        setBusy(false);
        setSyncingOffline(false);
        if (!controller.signal.aborted) update();
      }
    };
    retrySync.current = sync;
    const timer = setInterval(sync, 15000);
    const events = ['online', 'offline', 'focus'];
    for (const event of events) window.addEventListener(event, sync);
    window.addEventListener(queueChanged, update);
    window.addEventListener('storage', update);
    update();
    void sync();
    return () => {
      controller.abort();
      retrySync.current = () => {};
      clearInterval(timer);
      for (const event of events) window.removeEventListener(event, sync);
      window.removeEventListener(queueChanged, update);
      window.removeEventListener('storage', update);
    };
  }, [offlineEnabled, offlineMoney, offlineTasks, user.id]);
  useEffect(() => {
    const tick = () => tickClock((n) => n + 1);
    const id = setInterval(tick, 30000);
    window.addEventListener('focus', tick);
    return () => {
      clearInterval(id);
      window.removeEventListener('focus', tick);
    };
  }, []);
  const current = today(data.settings.timezone);
  const [start, setStart] = useState(current.slice(0, 7) + '-01'),
    [end, setEnd] = useState(
      new Date(Number(current.slice(0, 4)), Number(current.slice(5, 7)), 0, 12).toLocaleDateString(
        'en-CA'
      )
    );
  const taskCategories = useMemo(
    () => [...new Set([...DEFAULT_TASK_CATEGORIES, ...data.tasks.map(taskCategory)])],
    [data.tasks]
  );
  const filteredTasks = useMemo(() => {
    if (page !== 'tasks') return [];
    const search = query.toLowerCase();
    return data.tasks
      .filter((task) => {
        const category = taskCategory(task);
        return (
          (!categoryFilter || category === categoryFilter) &&
          (taskFilter === 'all' ||
            (taskFilter === 'today'
              ? task.due === current
              : taskFilter === 'completed'
                ? !!task.completed
                : !task.completed)) &&
          (task.title + ' ' + category).toLowerCase().includes(search)
        );
      })
      .sort((a, b) => a.completed - b.completed || a.due.localeCompare(b.due));
  }, [page, data.tasks, categoryFilter, taskFilter, current, query]);
  useEffect(() => {
    if (mode === 'demo') {
      try {
        localStorage.setItem(demoKey, JSON.stringify(data));
      } catch {
        setError(
          'This browser could not save the demo records. Export your data before closing the page.'
        );
      }
    }
  }, [data, mode]);
  useEffect(() => {
    if (categoryFilter && !taskCategories.includes(categoryFilter)) setCategoryFilter('');
  }, [data.tasks, categoryFilter]);
  useEffect(() => {
    if (!toast || busy) return;
    const timer = setTimeout(() => setToast(null), toast.undoId == null ? 4000 : 10000);
    return () => clearTimeout(timer);
  }, [toast, busy]);
  const b = useMemo(() => balances(data.entries), [data.entries]),
    summary = useMemo(
      () => periodSummary(data, start, end),
      [data.entries, data.tasks, start, end]
    );
  const upcoming = data.subscriptions
    .filter((s) => s.active)
    .sort((a, right) => a.renewal.localeCompare(right.renewal));
  async function api(path, method = 'GET', body, options) {
    try {
      return await request(path, method, body, options);
    } catch (e) {
      if (e.code === 'ACCOUNT_INACTIVE') session.onInactive?.();
      else if (e.status === 401) onExpired();
      if (e.code === 'RECEIPT_SCHEMA_MISSING') e.message = t(e.message);
      throw e;
    }
  }

  function notify(message, undoId, entryId, recordState) {
    setToast({ message, undoId, entryId, recordState });
  }
  async function refreshRecords() {
    if (mutationBusy.current) return;
    mutationBusy.current = true;
    setBusy(true);
    try {
      setData(await api('/data'));
      refreshLock.current = false;
      setNeedsRefresh(false);
      setError('');
      notify('Records refreshed. Review the latest changes before retrying.');
    } catch (e) {
      setError(e.message);
    } finally {
      mutationBusy.current = false;
      setBusy(false);
    }
  }
  async function change(action) {
    if (mutationBusy.current) return false;
    if (refreshLock.current && !action.offlineEntry) {
      setError('Refresh your records before making another change.');
      return false;
    }
    mutationBusy.current = true;
    setError('');
    setBusy(true);
    let receipt;
    try {
      if (mode === 'live') {
        if (action.offlineEntry && globalThis.crypto?.randomUUID) {
          const kind = action.path.slice(1);
          const record = newOfflineEntry(
            user.id,
            kind === 'inbox' ? { ...action.value, captured_on: current } : action.value,
            kind,
            action.value.offline_sync?.id
          );
          let queuedLocally =
            !navigator.onLine ||
            pendingEntries(user.id).some((entry) => !entry.error && offlineKind(entry) === kind);
          if (!queuedLocally) {
            try {
              receipt = await api(action.path, 'POST', record.value);
            } catch (e) {
              if (!retryableEntryError(e)) throw e;
              queuedLocally = true;
            }
          }
          if (queuedLocally) {
            storeOfflineEntry(record);
            action.onQueued?.();
            modal?.review?.onQueued?.();
            setModal(null);
            if (modal?.review) notify('Record saved', undefined, undefined, 'device');
            else setToast({ offlineNotice: { saved: true, pending: 1 } });
            return true;
          }
          try {
            setData(await api('/data'));
            refreshLock.current = false;
            setNeedsRefresh(false);
          } catch {
            throw new SaveStateError(
              'Your change was saved, but the latest records could not be loaded. Refresh your records before making another change.',
              'saved'
            );
          }
        } else
          setData(
            await mutateAndRefresh(api, action, (result) => {
              receipt = result;
            })
          );
      } else {
        const next = structuredClone(data);
        receipt = action.demo(next);
        setData(next);
      }
      const savedState = mode === 'live' ? 'workspace' : 'device';
      modal?.onSaved?.(receipt, savedState);
      setModal(null);
      setLastSaved(new Date());
      const message =
        typeof action.message === 'function' ? action.message(receipt) : action.message;
      const entryId = action.path === '/entries' ? receipt?.id : action.editedEntryId;
      notify(
        message || (modal?.review ? 'Record saved' : 'Saved successfully'),
        action.undoPurchase ? receipt?.id : undefined,
        entryId,
        modal?.review ? savedState : undefined
      );
      return true;
    } catch (e) {
      if (e instanceof SaveStateError) {
        refreshLock.current = true;
        setNeedsRefresh(true);
        if (e.state === 'saved') {
          modal?.onSaved?.(receipt, 'workspace');
          setModal(null);
          if (modal?.review) notify('Record saved', undefined, undefined, 'workspace');
        }
      }
      setError(e.message);
      return e instanceof SaveStateError && e.state === 'saved';
    } finally {
      mutationBusy.current = false;
      setBusy(false);
    }
  }

  function addEntry(value, message = 'Transaction recorded', undoPurchase = false) {
    const { save_as_item, item_price_usd } = value;
    const draftId = modal?.type === 'expense' ? modal.initial.receipt?.draftId : undefined;
    const offlineEntry =
      offlineMoney && ['income', 'expense'].includes(value.type) && !!globalThis.crypto?.randomUUID;
    let item;
    value = {
      note: '',
      category: 'Other',
      ...value,
      amount: Number(value.amount),
      saved: Number(value.saved || 0),
    };
    try {
      value = entrySchema.parse(value);
      item = expenseItem(value, { save_as_item, item_price_usd });
      const captured = captureRates(value, data.settings);
      if (
        offlineEntry &&
        (!navigator.onLine ||
          pendingEntries(user.id).some((entry) => !entry.error && offlineKind(entry) === 'entries'))
      ) {
        if (value.saved > value.amount) throw new Error('Savings allocation cannot exceed income.');
      } else settleEntry(captured, data.entries);
      checkUnassignedWithdrawal(value, data.entries, data.goal_moves);
      if (value.date > current) throw new Error('Transactions cannot be dated in the future.');
    } catch (e) {
      if (value.type === 'expense' && e.message.startsWith('Insufficient spending balance')) {
        const { available, usd } = expensePayment(captureRates(value, data.settings), data.entries);
        const catalog = currencyCatalog(data.settings);
        setError(
          workspaceText(modal?.language || language || document.documentElement.lang)(
            value.currency === 'USD'
              ? 'Not enough spending money. You have {first}. Record money you already have first.'
              : 'Not enough spending money. You have {first} and {second}. Record money you already have first.',
            {
              first: formatMoney(available, value.currency, catalog),
              second: formatMoney(usd, 'USD', catalog),
            }
          )
        );
      } else setError(e.issues?.map((i) => i.message).join('; ') || e.message);
      return;
    }
    const payload = item ? { ...value, save_as_item: true, item_price_usd: item.amount } : value;
    return change({
      path: '/entries',
      value: draftId
        ? { ...payload, offline_sync: { id: draftId, account: String(user.id) } }
        : payload,
      offlineEntry,
      onQueued: draftId ? () => clearSavedReceiptDraft(draftId) : undefined,
      message: item ? 'Expense recorded and item saved' : message,
      undoPurchase,
      demo: (d) => {
        let id = Date.now();
        while (d.entries.some((entry) => entry.id === id)) id++;
        d.entries.push({ ...settleEntry(captureRates(value, d.settings), d.entries), id });
        if (item) d.items.unshift({ ...item, id: randomId() });
        d.settings.last_currency = value.currency;
        return { id };
      },
    });
  }
  function logSavedPurchase(item) {
    if (!can('money') || mutationBusy.current) return;
    const currency = currencyOf(item);
    return addEntry(
      {
        type: 'expense',
        title: item.title,
        amount: item.amount,
        category: item.category,
        date: current,
        currency,
      },
      `${item.title} recorded · ${formatMoney(cents(item.amount), currency, currencyCatalog(data.settings))}`,
      true
    );
  }
  function add(table, value) {
    try {
      value = schemas[table].parse(value);
    } catch (e) {
      setError(e.issues.map((i) => i.message).join('; '));
      return false;
    }
    return change({
      path: '/' + table,
      value,
      offlineEntry: offlineTasks && table === 'tasks',
      demo: (d) => {
        const { subtasks, ...record } = value;
        const id = randomId();
        d[table].unshift({
          ...record,
          id,
          ...(table === 'tasks' ? { completed: 0 } : {}),
          ...(table === 'subscriptions' ? { active: 1 } : {}),
        });
        if (table === 'tasks')
          d.subtasks.push(
            ...subtasks.map((title) => ({ id: randomId(), task_id: id, title, completed: 0 }))
          );
        return { id };
      },
    });
  }
  function toggleTask(task) {
    return change({
      path: '/tasks/' + task.id,
      method: 'PATCH',
      value: { completed: !task.completed },
      demo: (d) => completeDemoTask(d, task.id, !task.completed, current),
      message: task.completed
        ? 'Task reopened'
        : task.recurrence && task.recurrence !== 'none'
          ? 'Done! Your next occurrence is ready.'
          : 'One more thing done. Nice work!',
    });
  }
  function changeRecurrence(task, recurrence) {
    return change({
      path: '/tasks/' + task.id + '/recurrence',
      method: 'PATCH',
      value: { recurrence },
      demo: (d) => {
        d.tasks.find((record) => record.id === task.id).recurrence = recurrence;
      },
      message: recurrence === 'none' ? 'Repeating stopped' : 'Repeat schedule updated',
    });
  }
  function addSubtask(task, title) {
    const parsed = subtaskSchema.safeParse({ title });
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return false;
    }
    return change({
      path: '/tasks/' + task.id + '/subtasks',
      value: parsed.data,
      demo: (d) => {
        if (task.completed) throw new PlannerError('Reopen the task before adding subtasks.');
        if (d.subtasks.filter((s) => s.task_id === task.id).length >= 30)
          throw new PlannerError('A task can have up to 30 subtasks.');
        d.subtasks.push({
          id: randomId(),
          task_id: task.id,
          title: parsed.data.title,
          completed: 0,
        });
      },
      message: 'Small step added',
    });
  }
  function toggleSubtask(task, part) {
    return change({
      path: '/tasks/' + task.id + '/subtasks/' + part.id,
      method: 'PATCH',
      value: { completed: !part.completed },
      demo: (d) => {
        if (task.completed) throw new PlannerError('Reopen the task before changing its subtasks.');
        d.subtasks.find((s) => s.id === part.id).completed = !part.completed;
      },
      message: 'Checklist updated',
    });
  }
  function moveGoal(goal, value) {
    return change({
      path: '/goals/' + goal.id + '/moves',
      value,
      demo: (d) => {
        checkGoalMove(goal, d.entries, d.goal_moves, value);
        d.goal_moves.push({ ...value, id: randomId(), goal_id: goal.id, date: current });
      },
      message:
        value.kind === 'fund'
          ? 'Savings assigned to your goal'
          : 'Savings released back to your balance',
    });
  }

  function finishToday(value) {
    return change({
      path: '/day_plans/today/close',
      value,
      demo: (d) => {
        const result = closeDayValues(d, current, value);
        if (result.alreadyClosed) return;
        for (const move of result.moves)
          Object.assign(
            d.tasks.find((record) => record.id === move.id),
            move
          );
        const index = d.day_plans.findIndex((p) => p.date === current);
        if (index < 0) d.day_plans.push({ ...result.plan, id: randomId() });
        else d.day_plans[index] = result.plan;
      },
      message: 'Today is wrapped up. Your plan is saved.',
    });
  }
  function reopenToday() {
    return change({
      path: '/day_plans/today/reopen',
      value: {},
      demo: (d) => {
        const plan = d.day_plans.find((p) => p.date === current);
        if (plan) plan.closed_at = null;
      },
      message: 'Today reopened; moved tasks keep their dates',
    });
  }
  function savePlan(date, patch) {
    return change({
      path: '/day_plans/' + date,
      method: 'PATCH',
      value: patch,
      demo: (d) => {
        const index = d.day_plans.findIndex((p) => p.date === date),
          value = mergePlan(d.day_plans[index], patch, d.tasks, date);
        if (index < 0) d.day_plans.push({ ...value, id: randomId() });
        else d.day_plans[index] = value;
      },
      message: 'Daily plan saved',
    });
  }
  function captureNote(text) {
    const parsed = captureSchema.safeParse({ text });
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return false;
    }
    return change({
      path: '/inbox',
      value: parsed.data,
      offlineEntry: offlineTasks,
      demo: (d) =>
        d.inbox.unshift({
          ...parsed.data,
          id: randomId(),
          date: current,
          archived: 0,
          task_id: null,
        }),
      message: 'Thought captured',
    });
  }
  function archiveNote(note, archived) {
    return change({
      path: '/inbox/' + note.id,
      method: 'PATCH',
      value: { archived },
      demo: (d) => {
        d.inbox.find((n) => n.id === note.id).archived = archived;
      },
      message: archived ? 'Note archived; you can restore it' : 'Note restored',
    });
  }
  function convertNote(note, due) {
    return change({
      path: '/inbox/' + note.id + '/convert',
      value: { due },
      demo: (d) => {
        rescheduleSchema.parse({ due });
        const n = d.inbox.find((candidate) => candidate.id === note.id);
        if (n.task_id) return;
        const id = randomId();
        d.tasks.unshift({
          id,
          title: n.text.slice(0, 160),
          note: n.text,
          category: 'Personal',
          due,
          priority: 'medium',
          recurrence: 'none',
          estimate_minutes: 0,
          reminder: null,
          scheduled_time: null,
          completed: 0,
        });
        n.task_id = id;
        n.archived = 1;
      },
      message: 'Task ready; original note kept in Archived notes',
    });
  }
  function moveTask(task, due) {
    return change({
      path: '/tasks/' + task.id + '/reschedule',
      method: 'PATCH',
      value: { due },
      demo: (d) => {
        rescheduleSchema.parse({ due });
        const record = d.tasks.find((candidate) => candidate.id === task.id);
        Object.assign(record, rescheduled(record, due));
      },
      message: 'Task moved, with its reminder',
    });
  }
  function saveDetail(table, record, field, value) {
    return change({
      path: '/' + table + '/' + record.id + '/' + field,
      method: 'PATCH',
      value: { [field]: value },
      demo: (d) => {
        d[table].find((r) => r.id === record.id)[field] = value;
      },
      message: 'Plan updated',
    });
  }
  function editEntry(entry, review = false) {
    setError('');
    setModal({ type: 'entryDetails', entry, review });
  }
  function saveEntryDetails(entry, value) {
    return change({
      path: '/entries/' + entry.id + '/details',
      method: 'PATCH',
      value,
      editedEntryId: entry.id,
      message: t(value.reviewed ? 'Transaction reviewed' : 'Transaction updated'),
      demo: (d) => {
        const record = d.entries.find(
          (item) => String(item.id) === String(entry.id) && !item.voided_on
        );
        if (!record) throw new Error('Active record not found.');
        const { splits, ...details } = value;
        if (details.date && details.date > current)
          throw new Error('Transactions cannot be dated in the future.');
        Object.assign(record, details);
        for (const { line, title, category } of splits || [])
          Object.assign(record.splits[line - 1], { title, category });
        if (value.reviewed || value.category !== 'Other') record.category_review_requested = false;
      },
    });
  }
  function clearSavedReceiptDraft(id) {
    try {
      removeReceiptDraft(user.id, id);
    } catch {
      /* The stable submission ID prevents a duplicate if this draft reappears. */
    }
    setReceiptQueue((queue) => queue.filter((draft) => draft.id !== id));
  }
  function reviewReceiptDraft(draft) {
    open(
      'expense',
      { ...draft.initial, receipt: { ...draft.initial.receipt, draftId: draft.id } },
      draft.language,
      () => clearSavedReceiptDraft(draft.id),
      {}
    );
  }
  function discardReceiptDraft(draft) {
    if (!window.confirm(t('Discard this receipt draft?'))) return;
    try {
      removeReceiptDraft(user.id, draft.id);
      setReceiptQueue(receiptDrafts(user.id));
    } catch {
      setError(t('This browser could not discard the receipt draft.'));
    }
  }
  function openCompanionAction(type, initial, entryLanguage, onSaved, onQueued) {
    const review = { onQueued };
    if (type !== 'expense' || !initial?.receipt)
      return open(type, initial, entryLanguage, onSaved, review);
    try {
      const draft = storeReceiptDraft(user.id, { ...initial, date: current }, entryLanguage);
      setReceiptQueue(receiptDrafts(user.id));
      reviewReceiptDraft(draft);
    } catch {
      open(type, initial, entryLanguage, onSaved, review);
      notify(t('This browser could not save the receipt draft. You can still review it now.'));
    }
  }
  function receiptScanner(entryLanguage) {
    return (
      <WorkspaceReceiptScan
        language={entryLanguage}
        busy={busy}
        categories={workspaceMoneyCategories(data)}
        onReview={(result) =>
          openCompanionAction(
            'expense',
            receiptReview(result, currencyCatalog(data.settings), data.entries),
            entryLanguage
          )
        }
      />
    );
  }
  function voidEntry(
    entry,
    reason,
    message = 'Transaction reversed; original retained in history'
  ) {
    return change({
      path: '/entries/' + entry.id + '/void',
      value: { reason },
      demo: (d) => {
        const record = checkVoid(d.entries, d.goal_moves, entry.id, reason);
        record.voided_on = current;
        record.void_reason = reason.trim();
      },
      message,
    });
  }
  function undoQuickPurchase() {
    if (!can('money') || toast?.undoId == null || mutationBusy.current) return;
    const entry = data.entries.find(
      (item) =>
        String(item.id) === String(toast.undoId) && item.type === 'expense' && !item.voided_on
    );
    if (entry) voidEntry(entry, 'Undid quick purchase', 'Purchase undone');
  }
  function recategorize(task, category) {
    const parsed = taskCategorySchema.safeParse(category);
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    category = parsed.data;
    change({
      path: '/tasks/' + task.id + '/category',
      method: 'PATCH',
      value: { category },
      demo: (d) => {
        d.tasks.find((record) => record.id === task.id).category = category;
      },
      message: 'Task category updated',
    });
  }
  function renew(s, payment = {}) {
    const currency = payment.currency || 'USD',
      amount = Number(payment.amount ?? s.amount);
    const unit_rate = Number(payment.unit_rate || 1),
      rate_reference = payment.rate_reference || 'USD';
    return change({
      path: `/subscriptions/${s.id}/renew`,
      value: { renewal: s.renewal, currency, amount, unit_rate, rate_reference },
      demo: (d) => {
        const subscription = d.subscriptions.find((record) => record.id === s.id && record.active);
        if (!subscription) throw new Error('Active subscription not found.');
        if (subscription.renewal !== s.renewal)
          throw new Error('This renewal has already been recorded.');
        const renewal = nextRenewal(subscription.renewal, subscription.cycle);
        let id = Date.now();
        while (d.entries.some((entry) => entry.id === id)) id++;
        const entry = entrySchema.parse({
          currency,
          unit_rate,
          rate_reference,
          type: 'expense',
          title: subscription.title + ' renewal',
          amount,
          saved: 0,
          date: current,
          category: subscription.category,
          note: 'Renewal for ' + subscription.renewal,
        });
        checkEntry(entry, d.entries);
        d.entries.push({ ...captureRates(entry, d.settings), id });
        d.settings.last_currency = currency;
        subscription.renewal = renewal;
        return { renewal };
      },
      message: (receipt) =>
        receipt?.renewal
          ? `Payment recorded. Next renewal is ${friendlyDate(receipt.renewal, current, language)}.`
          : 'Payment recorded and renewal date updated',
    });
  }
  function open(
    type,
    initial = {},
    entryLanguage = (language || document.documentElement.lang) === 'ar' ? 'ar' : 'en',
    onSaved,
    review
  ) {
    setError('');
    setModal({
      type,
      language: entryLanguage,
      onSaved,
      review,
      initial: { currency: data.settings.last_currency || 'USD', ...initial },
    });
  }
  function cancelTask(task, cancelled) {
    return change({
      path: '/tasks/' + task.id + '/cancel',
      method: 'PATCH',
      value: { cancelled },
      demo: (d) => {
        d.cancelled_tasks ??= [];
        if (cancelled) {
          d.tasks = d.tasks.filter((record) => record.id !== task.id);
          d.cancelled_tasks.push({ ...task, cancelled: true });
        } else {
          d.cancelled_tasks = d.cancelled_tasks.filter((record) => record.id !== task.id);
          d.tasks.push({ ...task, cancelled: false });
        }
      },
      message: cancelled ? 'Task cancelled. Restore it in Today.' : 'Task restored',
    });
  }
  function openChangeReview(proposal, replyLanguage, onSaved) {
    const parsed = companionChangeSchema.safeParse(proposal);
    if (!parsed.success || !canReviewChange(user, parsed.data)) return;
    setError('');
    setModal({
      type: 'companionChange',
      proposal: parsed.data,
      language: replyLanguage,
      onSaved,
      review: {},
    });
  }
  function confirmCompanionChange(record, value) {
    if (modal?.type !== 'companionChange' || mutationBusy.current) return;
    const proposal = modal.proposal;
    const currentRecord = changeCandidates(data, user, proposal).find(
      (candidate) => candidate.id === record.id
    );
    if (!currentRecord) {
      setError('This record changed. Close the review and try again.');
      return;
    }
    switch (proposal.operation) {
      case 'cancelTask':
        if (currentRecord.completed) {
          setError('Reopen the completed task before cancelling it.');
          return;
        }
        return cancelTask(currentRecord, true);
      case 'restoreTask':
        return cancelTask(currentRecord, false);
      case 'completeTask':
      case 'reopenTask': {
        if (!!currentRecord.completed === (proposal.operation === 'completeTask')) {
          setError('The task already has that status.');
          return;
        }
        return toggleTask(currentRecord);
      }
      case 'rescheduleTask':
        return moveTask(currentRecord, value);
      case 'categorizeTask':
        return recategorize(currentRecord, value);
      case 'repeatTask':
        return changeRecurrence(currentRecord, value);
      case 'addSubtask':
        return addSubtask(currentRecord, value);
      case 'estimateTask':
        return saveDetail('tasks', currentRecord, 'estimate_minutes', Number(value));
      case 'reverseEntry':
        return voidEntry(currentRecord, value);
      case 'rename': {
        if (!value || value.length > 160) {
          setError('Enter a name with 1 to 160 characters.');
          return;
        }
        return saveDetail(changeTable(proposal), currentRecord, 'title', value);
      }
      case 'pauseSubscription':
      case 'resumeSubscription':
        return setSubscriptionActive(currentRecord, proposal.operation === 'resumeSubscription');
      case 'markRarelyUsed':
      case 'markRegularlyUsed':
        return saveDetail(
          'subscriptions',
          currentRecord,
          'rarely_used',
          proposal.operation === 'markRarelyUsed'
        );
      case 'renewSubscription':
        if (!currentRecord.active) {
          setError('Resume the subscription before recording a payment.');
          return;
        }
        return open('renew', currentRecord, modal.language, modal.onSaved, modal.review);
      case 'archiveNote':
      case 'restoreNote':
        return archiveNote(currentRecord, proposal.operation === 'archiveNote');
      case 'convertNote':
        return convertNote(currentRecord, value);
      case 'updateGoal':
        return saveDetail('goals', currentRecord, 'monthly_amount', Number(value));
      case 'fundGoal':
      case 'releaseGoal': {
        if (Number(value) <= 0) {
          setError('Enter a positive amount.');
          return;
        }
        return moveGoal(currentRecord, {
          kind: proposal.operation === 'fundGoal' ? 'fund' : 'release',
          amount: Number(value),
          note: '',
        });
      }
    }
  }
  function setSubscriptionActive(subscription, active) {
    return change({
      path: '/subscriptions/' + subscription.id,
      method: 'PATCH',
      value: { active },
      demo: (d) => {
        d.subscriptions.find((item) => item.id === subscription.id).active = active;
      },
      message: active ? 'Subscription resumed' : 'Subscription paused',
    });
  }
  function go(nextPage, afterNavigate) {
    if (!allowed(nextPage)) return;
    if (isPhone && sidebarOpen) closeNavigation();
    const update = () => {
      setPage(nextPage);
      setLauncher(false);
      setError('');
      setQuery('');
      if (nextPage === 'reports' && nextPage !== page) setReportArea(null);
      afterNavigate?.();
    };
    if (nextPage === page && !afterNavigate) update();
    else animateView(update, true);
  }
  function animateView(update, resetScroll = false) {
    if (resetScroll && window.scrollY !== 0) {
      viewTransition.current?.skipTransition();
      flushSync(update);
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }
    if (
      isPhone ||
      !document.startViewTransition ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      update();
      return;
    }
    viewTransition.current?.skipTransition();
    const transition = document.startViewTransition(() => flushSync(update));
    viewTransition.current = transition;
    // A skipped snapshot rejects ready, while the navigation update still runs.
    transition.ready.catch(() => {});
    transition.finished
      .finally(() => {
        if (viewTransition.current === transition) {
          viewTransition.current = null;
        }
      })
      .catch(() => {});
  }
  const filteredEntries = data.entries
    .filter(
      (e) =>
        e.date >= start &&
        e.date <= end &&
        (!query ||
          [e.title, ...entryCategories(e), ...(e.splits || []).map((line) => line.title), e.note]
            .join(' ')
            .toLowerCase()
            .includes(query.toLowerCase()))
    )
    .sort((a, right) => right.date.localeCompare(a.date) || right.id - a.id);
  const taskIndex = useMemo(() => {
    const parts = new Map(),
      parents = new Set();
    for (const part of data.subtasks) {
      const rows = parts.get(part.task_id) || [];
      rows.push(part);
      parts.set(part.task_id, rows);
    }
    for (const task of data.tasks) if (task.previous_task_id) parents.add(task.previous_task_id);
    return { parts, parents };
  }, [data.subtasks, data.tasks]);
  const isToday = page === 'overview' && overviewTab === 'checkin';
  const hasMoneyRecords = data.entries.some((entry) => !entry.voided_on);
  const hasTasks = data.tasks.length > 0;
  const newWorkspace = ![
    data.entries,
    data.tasks,
    data.cancelled_tasks,
    data.budgets,
    data.goals,
    data.subscriptions,
    data.items,
  ].some((records) => records.length > 0);
  const month = current.slice(0, 7),
    monthStart = month + '-01';
  const hasMonthTransactions = data.entries.some(
    (entry) => !entry.voided_on && entry.date >= monthStart && entry.date <= current
  );
  const showDashboard =
    (can('money') &&
      (hasMoneyRecords || data.budgets.length > 0 || data.subscriptions.length > 0)) ||
    (can('tasks') && hasTasks);
  const dashboardHeading = useRef(null);
  const [dashboardVisible, setDashboardVisible] = useState(false);
  useEffect(() => {
    if (!isToday || !showDashboard || dashboardVisible) return;
    if (!('IntersectionObserver' in window)) {
      setDashboardVisible(true);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setDashboardVisible(true);
    });
    observer.observe(dashboardHeading.current);
    return () => observer.disconnect();
  }, [isToday, showDashboard, dashboardVisible]);
  const firstTask = can('tasks') && !hasTasks && !data.cancelled_tasks.length;
  const showTaskCallout = firstTask && (newWorkspace || !can('money') || hasMonthTransactions);
  const firstIncome =
    can('money') && !data.entries.some((entry) => entry.type === 'income' && !entry.voided_on);
  const savedFirstTask =
    can('tasks') && firstTaskId != null
      ? data.tasks.find((task) => String(task.id) === String(firstTaskId))
      : null;
  function startFirstRecord(type) {
    if (busy || needsRefresh || !(type === 'task' ? firstTask : type === 'income' && firstIncome))
      return;
    open(
      type,
      type === 'task' ? { due: current } : { firstIncome: true },
      language === 'ar' ? 'ar' : 'en',
      (receipt) => {
        go('overview', () => {
          setOverviewTab('checkin');
          if (type === 'task') setFirstTaskId(receipt?.id ?? null);
        });
      }
    );
  }
  const purchaseCatalog = currencyCatalog(data.settings);
  const quickPurchases = data.items?.length > 0 && (
    <section className="quick-card quick-purchase-card">
      <h3>{t('Quick purchases')}</h3>
      <p>{t('Tap an item to record one purchase today.')}</p>
      <div className="quick-items">
        {data.items.slice(0, 4).map((item) => (
          <button
            type="button"
            key={item.id}
            className="secondary"
            disabled={busy || needsRefresh}
            onClick={() => logSavedPurchase(item)}
          >
            <span>
              <SavedItemIcon category={item.category} size={18} />
            </span>
            <strong>{t('Log {item}', { item: item.title })}</strong>
            <small dir="ltr">
              <bdi>{formatMoney(cents(item.amount), currencyOf(item), purchaseCatalog)}</bdi>
            </small>
          </button>
        ))}
      </div>
    </section>
  );
  const todaySpending = isToday && can('money') && hasMoneyRecords && (
    <section className="card today-panel today-balance" aria-label={t('Your spending balance')}>
      <SpendingBalance data={data} end={current} language={language} />
    </section>
  );
  const todayActions = isToday && (can('money') || can('tasks')) && (
    <>
      <section className="today-actions" aria-label={t("Today's quick actions")}>
        {!isPhone && showDashboard && (
          <div className="button-row">
            <button
              type="button"
              data-tour="today-add"
              className="primary"
              disabled={busy || needsRefresh}
              onClick={() => quickAdd('more')}
            >
              <Plus size={17} aria-hidden="true" />
              {t('Add')}
            </button>
          </div>
        )}
        {can('money') && quickPurchases}
        {savedFirstTask && (
          <section className="card today-panel first-record" aria-label="Your first task">
            <h3>{t('Task saved')}</h3>
            <p>
              <strong>{savedFirstTask.title}</strong> ·{' '}
              {t('Due {date}', { date: friendlyDate(savedFirstTask.due, current, language) })}
            </p>
          </section>
        )}
        {(showTaskCallout || (can('money') && !hasMonthTransactions)) && (
          <section className="card today-panel first-record">
            <Empty
              text={t(
                showTaskCallout
                  ? newWorkspace
                    ? 'Start with one task.'
                    : 'No tasks yet.'
                  : newWorkspace
                    ? 'Start by recording your first transaction.'
                    : 'No transactions this month yet.'
              )}
            >
              <button
                type="button"
                data-tour={!showDashboard && !isPhone ? 'today-add' : undefined}
                className="primary"
                disabled={busy || needsRefresh}
                onClick={() =>
                  showTaskCallout
                    ? startFirstRecord('task')
                    : newWorkspace
                      ? quickAdd('expense')
                      : open('transactionChoice')
                }
              >
                {t(
                  showTaskCallout
                    ? newWorkspace
                      ? 'Add my first task'
                      : 'Add task'
                    : newWorkspace
                      ? 'Add your first expense'
                      : 'Add transaction'
                )}
              </button>
            </Empty>
          </section>
        )}
        {can('money') && hasMoneyRecords && (
          <TodayMoneySummary data={data} end={current} language={language} />
        )}
      </section>
    </>
  );
  const renderTask = (task, options = {}) => (
    <PlanningTaskRow
      language={language}
      current={current}
      key={task.id}
      task={task}
      parts={taskIndex.parts.get(task.id) || []}
      hasNext={taskIndex.parents.has(task.id)}
      busy={busy}
      onToggle={toggleTask}
      onCategory={(record) => open('taskCategory', record)}
      onRecurrence={changeRecurrence}
      onAddSubtask={addSubtask}
      onToggleSubtask={toggleSubtask}
      onSaveDetail={saveDetail}
      onReschedule={moveTask}
      {...options}
    />
  );
  function toggleNavigation() {
    setSidebarOpen(!sidebarOpen);
    if (isPhone && !sidebarOpen)
      requestAnimationFrame(() => document.querySelector('.sidebar-close')?.focus());
  }
  function phonePage(key) {
    const { name, icon: Icon } = pages[key];
    return (
      <button
        type="button"
        data-phone-page={key}
        aria-current={page === key ? 'page' : undefined}
        onClick={() => go(key)}
      >
        <Icon size={20} aria-hidden="true" />
        <span>{t(key === 'overview' ? 'Home' : name)}</span>
      </button>
    );
  }
  const draftOptions = {
    drafts: receiptQueue,
    busy: busy || needsRefresh,
    onReceipt: reviewReceiptDraft,
    onDiscard: discardReceiptDraft,
  };
  function quickAdd(action) {
    const entryLanguage = language === 'ar' ? 'ar' : 'en';
    if (['scan', 'drafts', 'more'].includes(action)) {
      open(
        action === 'more' || can('tasks') ? 'quickChoice' : 'transactionChoice',
        { quickPanel: action },
        entryLanguage,
        undefined,
        {}
      );
    } else open(action, action === 'task' ? { due: current } : {}, entryLanguage, undefined, {});
  }
  function addReportRecord(area, report) {
    const type =
      area === 'tasks'
        ? 'task'
        : { subscriptions: 'subscription', items: 'item', budgets: 'budget' }[report] ||
          'transactionChoice';
    open(type, {}, language === 'ar' ? 'ar' : 'en');
  }

  const transactionDates = (
    <div className="date-range" dir="ltr" lang={language}>
      <CalendarDays size={15} />
      <FriendlyDateInput
        language={language}
        aria-label={t('Start date')}
        value={start}
        max={end}
        onChange={(e) => setStart(e.target.value)}
      />
      <span>–</span>
      <FriendlyDateInput
        language={language}
        aria-label={t('End date')}
        min={start}
        value={end}
        onChange={(e) => setEnd(e.target.value)}
      />
    </div>
  );
  const renderTransactions = (entries) => (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>{t('Transaction')}</th>
            <th>{t('Category')}</th>
            <th>{t('Date')}</th>
            <th className="right">{t('Amount')}</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((e) => (
            <tr
              key={e.id}
              className={
                toast?.entryId != null && String(toast.entryId) === String(e.id)
                  ? 'transaction-feedback'
                  : undefined
              }
            >
              <td>
                <div className="transaction-name">
                  <span className={'transaction-icon ' + e.type}>
                    {e.type === 'expense' ? (
                      <ShoppingBag size={17} />
                    ) : e.type === 'withdrawal' ? (
                      <PiggyBank size={17} />
                    ) : (
                      <ArrowDownLeft size={17} />
                    )}
                  </span>
                  <div>
                    <strong>
                      {e.title}
                      {e.voided_on ? t(' · Reversed') : ''}
                    </strong>
                    <small>
                      {e.type === 'income'
                        ? t('Income · {amount} to savings', {
                            amount: formatMoney(cents(e.saved), currencyOf(e), savedRates(e)),
                          })
                        : e.type === 'opening'
                          ? t('Added to savings')
                          : e.type === 'withdrawal'
                            ? t('Savings → spending')
                            : t('Purchase')}
                      {e.note && ' · ' + e.note}
                      <br />
                      {rateLabel(e)}
                    </small>
                    {!e.voided_on && (
                      <button
                        type="button"
                        className="text-button"
                        aria-label={t('Edit {name}', { name: e.title })}
                        disabled={busy || needsRefresh}
                        onClick={() => editEntry(e)}
                      >
                        {t('Edit transaction')}
                      </button>
                    )}
                  </div>
                </div>
              </td>
              <td>
                <span className="category">{e.category}</span>
              </td>
              <td className="muted nowrap">{friendlyDate(e.date, current, language)}</td>
              <td
                className={
                  'right amount ' + (['income', 'opening'].includes(e.type) ? 'positive' : '')
                }
              >
                <bdi>
                  {e.type === 'expense' ? '−' : e.type === 'withdrawal' ? '↔' : '+'}
                  {formatMoney(Math.abs(cents(e.amount)), currencyOf(e), savedRates(e))}
                </bdi>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!entries.length && <Empty text={t('No transactions match this view.')} />}
    </div>
  );
  return (
    <div
      className={`app-shell ${sidebarOpen ? 'sidebar-open' : 'sidebar-closed'}`}
      dir={language === 'ar' ? 'rtl' : language === 'en' ? 'ltr' : undefined}
      lang={language || undefined}
    >
      <aside
        id="workspace-sidebar"
        className="sidebar"
        aria-label="Workspace navigation and companion"
      >
        <button
          type="button"
          className="sidebar-close"
          aria-label="Close navigation"
          onClick={closeNavigation}
        >
          <X size={20} />
        </button>
        <a
          className="brand"
          aria-label={t('Yawmeh')}
          href="#"
          onClick={(e) => {
            e.preventDefault();
            go('overview');
          }}
        >
          <img
            className="brand-logo"
            src="/branding/yawmeh-watch-64.webp"
            alt=""
            decoding="async"
          />
          <span className="brand-name">{t('Yawmeh')}</span>
        </a>
        <div className="nav-label">Workspace</div>
        <nav>
          {isPhone && allowed('reports') && (
            <button
              className={page === 'reports' ? 'active' : ''}
              aria-label={t('Reports')}
              data-tour="nav-reports"
              onClick={() => go('reports')}
            >
              <FileChartColumn size={16} />
              {t('Reports')}
            </button>
          )}
          {Object.entries(pages)
            .filter(
              ([key]) => key !== 'settings' && (!isPhone || key !== 'reports') && allowed(key)
            )
            .map(([key, pageInfo]) => (
              <button
                key={key}
                className={page === key ? 'active' : ''}
                aria-label={pageInfo.name}
                data-tour={'nav-' + key}
                onClick={() => go(key)}
              >
                <pageInfo.icon size={16} />
                {pageInfo.name}
              </button>
            ))}
        </nav>
        <div className="nav-label help-label">Help</div>
        <nav className="help-nav">
          <button type="button" aria-label="Guide" onClick={showGuide}>
            <Compass size={16} />
            Guide &amp; tutorials
          </button>
        </nav>
        {!guideActive && (
          <CompanionChat
            data={data}
            user={user}
            date={current}
            mode={mode}
            isPhone={isPhone}
            onAction={openCompanionAction}
            onChangeReview={openChangeReview}
            onLearn={setLearning}
            learned={learned}
            guideScan={guideScan}
            onGuideScanClose={() => setGuideScan(false)}
          />
        )}
        <div className="sidebar-bottom">
          <button
            data-tour="nav-settings"
            className={'settings-nav ' + (page === 'settings' ? 'active' : '')}
            onClick={() => go('settings')}
          >
            <Settings size={18} />
            Settings
          </button>
          <div className="profile">
            <span className="avatar">{data.settings.name.slice(0, 2).toUpperCase()}</span>
            <div>
              <strong>{data.settings.name}</strong>
              <small>Personal account</small>
            </div>
            <button
              className="icon-button"
              aria-label="Account settings"
              onClick={() => go('settings')}
            >
              <MoreHorizontal size={19} />
            </button>
          </div>
        </div>
      </aside>
      {isPhone && sidebarOpen && (
        <button
          type="button"
          className="sidebar-scrim"
          aria-label="Close navigation backdrop"
          onClick={closeNavigation}
        />
      )}
      <div className="main-shell" inert={isPhone && sidebarOpen ? true : undefined}>
        <header className="topbar">
          <div className="topbar-leading">
            {!isPhone && (
              <button
                ref={navigationToggle}
                type="button"
                className="sidebar-toggle"
                aria-label={sidebarOpen ? 'Close navigation' : 'Open navigation'}
                aria-expanded={sidebarOpen}
                aria-controls="workspace-sidebar"
                onClick={toggleNavigation}
              >
                {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
              </button>
            )}
            <div className="breadcrumb">
              {t('Workspace')} <ChevronRight size={13} />
              <span>{t(pages[page].name)}</span>
            </div>
          </div>{' '}
          <div className="topbar-actions">
            <details className="topbar-menu sync-menu">
              <summary
                data-tour="sync-status"
                className="sync-status"
                title={lastSaved ? 'Last saved ' + lastSaved.toLocaleTimeString() : undefined}
              >
                {offline ? (
                  <WifiOff size={17} aria-hidden="true" />
                ) : needsRefresh || queued.some((record) => record.error) ? (
                  <CircleAlert size={17} aria-hidden="true" />
                ) : busy || queued.length ? (
                  <RefreshCw size={17} aria-hidden="true" />
                ) : (
                  <CheckCircle2 size={17} aria-hidden="true" />
                )}
                <span>
                  {t(
                    offline
                      ? 'Offline'
                      : needsRefresh
                        ? 'Refresh needed'
                        : syncingOffline
                          ? 'Syncing entries…'
                          : busy
                            ? 'Saving…'
                            : queued.some((record) => record.error)
                              ? 'Needs review'
                              : queued.length
                                ? 'Pending sync'
                                : offlineReady
                                  ? 'Synced · works offline'
                                  : mode === 'demo'
                                    ? 'Demo'
                                    : 'Synced'
                  )}
                </span>
              </summary>
              <div className="topbar-popover">
                {offlineEnabled ? (
                  <OfflineQueue
                    compact
                    showRecords={!showOfflinePanel}
                    language={language || document.documentElement.lang}
                    records={queued}
                    ready={offlineReady}
                    offline={offline}
                    busy={busy}
                    syncing={syncingOffline}
                    onRetry={() => void retrySync.current()}
                  />
                ) : (
                  <p>
                    {mode === 'demo'
                      ? 'Changes are saved in this browser.'
                      : 'Workspace is synced.'}
                  </p>
                )}
              </div>
            </details>
            <WorkspaceControls
              language={language || document.documentElement.lang}
              onLanguage={switchLanguage}
            />
            {can('money') && (
              <button
                className="icon-button topbar-notifications"
                aria-label="Upcoming reminders"
                onClick={() => go('money', () => setTab('subscriptions'))}
              >
                <Bell size={17} />
                {upcoming.some((s) => daysUntil(s.renewal) <= 3) && (
                  <i className="notification-dot" />
                )}
              </button>
            )}
            <div className="launcher-wrap">
              <button
                type="button"
                className="avatar small"
                aria-label="Account menu"
                aria-expanded={launcher}
                onClick={() => setLauncher(!launcher)}
              >
                {data.settings.name.slice(0, 2).toUpperCase()}
              </button>
              {launcher && (
                <div className="topbar-popover account-menu">
                  <strong>{data.settings.name}</strong>
                  <button type="button" onClick={() => go('settings')}>
                    <Settings size={16} />
                    Settings
                  </button>
                  <details>
                    <summary>Open app launcher</summary>
                    <div className="account-app-links">
                      {Object.entries(pages)
                        .filter(([key]) => key !== 'settings' && allowed(key))
                        .map(([key, pageInfo]) => (
                          <button key={key} onClick={() => go(key)}>
                            <pageInfo.icon size={16} />
                            {pageInfo.name}
                          </button>
                        ))}
                    </div>
                  </details>
                  <button type="button" onClick={signOut}>
                    <LogOut size={16} />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>
        {isPhone && (
          <nav
            ref={phoneNavigation}
            className="phone-navigation"
            aria-label={t('Phone navigation')}
          >
            {phonePage('overview')}
            {can('money') && phonePage('money')}
            {(can('money') || can('tasks')) && (
              <PhoneQuickActions
                language={language}
                money={can('money')}
                tasks={can('tasks')}
                canCheckScan={mode === 'live' && !offline && can('money')}
                draftCount={receiptQueue.length}
                disabled={busy || needsRefresh}
                tour={isToday ? 'today-add' : undefined}
                onChoose={quickAdd}
              />
            )}
            {can('tasks') && phonePage('tasks')}
            <button
              type="button"
              ref={navigationToggle}
              className="sidebar-toggle"
              aria-label={t('Open navigation')}
              aria-current={page === 'reports' ? 'page' : undefined}
              aria-expanded={sidebarOpen}
              aria-controls="workspace-sidebar"
              onClick={toggleNavigation}
            >
              <MoreHorizontal size={20} aria-hidden="true" />
              <span>{t('More')}</span>
            </button>
          </nav>
        )}
        <main>
          {mode === 'demo' && (
            <section className="demo-welcome-actions">
              <strong>You’re exploring demo data.</strong>
              <button className="secondary" onClick={() => session.onSignup?.()}>
                Create your account
              </button>
            </section>
          )}
          {mode === 'demo' && user.role !== 'admin' && (
            <div className="preview-note">
              <span>
                Previewing {user.name}’s access:{' '}
                {user.permissions
                  .filter((p) => p !== 'assistant')
                  .map((p) => APP_LABELS[p])
                  .join(', ')}
              </span>
              <button className="text-button" onClick={() => onPreview(demoAdmin)}>
                Back to admin demo <ArrowRight size={14} />
              </button>
            </div>
          )}
          <header className="workspace-page-header">
            <div className="page-heading">
              <div>
                <p className="page-date">
                  {page === 'money' ? (
                    <bdi dir="ltr">{friendlyDateRange(start, end, current, language)}</bdi>
                  ) : (
                    calendarDate(current, language, current)
                  )}
                </p>
                <h1>
                  {t(
                    page === 'overview'
                      ? { checkin: 'Today', review: 'Weekly review', calendar: 'Calendar' }[
                          overviewTab
                        ]
                      : pages[page].name
                  )}
                </h1>
              </div>
              <div className="button-row">
                {page === 'tasks' && (
                  <>
                    <button className="secondary" onClick={showTrailer}>
                      <Play size={15} />
                      {t('Watch demo')}
                    </button>
                    {hasTasks && (
                      <button data-tour="add-task" className="primary" onClick={() => open('task')}>
                        <Plus size={15} />
                        {t('Add task')}
                      </button>
                    )}
                  </>
                )}
                {page === 'overview' && !isToday && can('money') && (
                  <button className="primary" onClick={() => open('transactionChoice')}>
                    <Plus size={15} />
                    {t('Add transaction')}
                  </button>
                )}
              </div>
            </div>
          </header>
          {page === 'overview' && (
            <WorkspaceTabs
              as="nav"
              className="overview-tabs"
              label={t('Overview views')}
              selected={overviewTab}
              language={language}
            >
              {[
                ['checkin', 'Today'],
                ['calendar', 'Calendar'],
                ['review', 'Weekly review'],
              ].map(([key, title]) => (
                <button
                  type="button"
                  key={key}
                  data-tour={key === 'checkin' ? 'today-tab' : undefined}
                  className={overviewTab === key ? 'selected' : ''}
                  aria-current={overviewTab === key ? 'page' : undefined}
                  onClick={() => {
                    if (overviewTab !== key) animateView(() => setOverviewTab(key), true);
                  }}
                >
                  {t(title)}
                </button>
              ))}
            </WorkspaceTabs>
          )}
          {page === 'money' && (
            <WorkspaceTabs
              className="segmented"
              label={t('Money views')}
              selected={tab}
              language={language}
            >
              {['Transactions', 'Savings', 'Goals', 'Items', 'Budgets', 'Subscriptions'].map(
                (label) => {
                  const key = label.toLowerCase();
                  return (
                    <button
                      type="button"
                      key={key}
                      aria-pressed={tab === key}
                      className={tab === key ? 'selected' : ''}
                      onClick={() => {
                        if (tab !== key) animateView(() => setTab(key), true);
                      }}
                    >
                      {t(label)}
                    </button>
                  );
                }
              )}
            </WorkspaceTabs>
          )}
          {page === 'money' && tab !== 'transactions' && (
            <div className="filterbar">{transactionDates}</div>
          )}
          {page === 'tasks' && (
            <WorkspaceTabs
              className="segmented"
              label={t('Task filters')}
              selected={taskFilter}
              language={language}
            >
              {['all', 'today', 'pending', 'completed'].map((key) => (
                <button
                  type="button"
                  key={key}
                  aria-pressed={taskFilter === key}
                  className={taskFilter === key ? 'selected' : ''}
                  onClick={() => {
                    if (taskFilter !== key) animateView(() => setTaskFilter(key), true);
                  }}
                >
                  {t(key[0].toUpperCase() + key.slice(1))}
                </button>
              ))}
            </WorkspaceTabs>
          )}
          {page === 'reports' && allowed('reports') && (
            <WorkspaceTabs
              className="segmented"
              label={t('Report area')}
              selected={activeReportArea}
              language={language}
            >
              {[
                ['money', 'Money'],
                ['tasks', 'Tasks'],
                ['history', 'History'],
              ]
                .filter(([key]) => key === 'history' || can(key))
                .map(([key, label]) => (
                  <button
                    type="button"
                    key={key}
                    data-tour={key === 'history' ? 'history-tab' : undefined}
                    aria-pressed={activeReportArea === key}
                    className={activeReportArea === key ? 'selected' : ''}
                    onClick={() => {
                      if (activeReportArea !== key) animateView(() => setReportArea(key), true);
                    }}
                  >
                    {t(label)}
                  </button>
                ))}
            </WorkspaceTabs>
          )}
          <GettingStarted
            language={language || document.documentElement.lang}
            firstTask={firstTask}
            firstIncome={firstIncome}
            onStartRecord={startFirstRecord}
            user={user}
            page={page}
            tab={tab}
            overviewTab={overviewTab}
            can={can}
            open={gettingStarted}
            onClose={() => setGettingStarted(false)}
            onOpen={showGuide}
            onTutorials={() => {
              setGettingStarted(false);
              showTutorials();
            }}
            onTrailer={() => {
              setGettingStarted(false);
              showTrailer();
            }}
            onNavigate={(step) =>
              go(step.page, () => {
                if (step.overviewTab) setOverviewTab(step.overviewTab);
                if (step.tab) setTab(step.tab);
                if (step.page === 'reports') setReportArea(step.reportArea || null);
              })
            }
            onTourChange={setGuideActive}
          />
          {learning && (
            <CompanionGuide
              key={learning}
              topic={learning}
              user={user}
              mode={mode}
              language={language || document.documentElement.lang}
              paused={guideScan || !!modal}
              onNavigate={(step) =>
                go(step.page, () => {
                  if (step.overviewTab) setOverviewTab(step.overviewTab);
                  if (step.tab) setTab(step.tab);
                  if (step.page === 'reports') setReportArea(step.reportArea || null);
                })
              }
              onScan={() => setGuideScan(true)}
              onFinish={(topic) => {
                const next = [...new Set([...learned, topic])];
                setLearned(next);
                try {
                  localStorage.setItem(learningKey, JSON.stringify(next));
                } catch {}
              }}
              onClose={() => {
                setLearning(null);
                document
                  .querySelector('[data-tour="companion-launcher"]')
                  ?.focus({ preventScroll: true });
              }}
            />
          )}
          <div className="workspace-page-content">
            {offlineEnabled && showOfflinePanel && (
              <OfflineQueue
                language={language || document.documentElement.lang}
                records={queued}
                ready={offlineReady}
                offline={offline}
                busy={busy}
                syncing={syncingOffline}
                onRetry={() => void retrySync.current()}
              />
            )}
            {needsRefresh && (
              <div className="info-note" role="status">
                Refresh the latest records before making more changes.
                <button className="secondary" disabled={busy} onClick={refreshRecords}>
                  Refresh records
                </button>
              </div>
            )}
            {error && !modal && (
              <div className="error" role="alert">
                {error}
                <button
                  className="icon-button"
                  onClick={() => setError('')}
                  aria-label="Dismiss error"
                >
                  <X size={15} />
                </button>
              </div>
            )}
            {can('money') && page === 'money' && (
              <BudgetAlerts language={language} data={data} isPhone={isPhone} />
            )}

            {page === 'overview' && overviewTab === 'checkin' && (
              <TodayScreen
                current={current}
                spending={todaySpending}
                actions={todayActions}
                language={language}
                data={data}
                user={user}
                busy={busy}
                error={error}
                showNextTask={!firstTask}
                renderTask={renderTask}
                onReviewPayment={(subscription) => open('renew', subscription)}
                onPlan={savePlan}
                onToggle={toggleTask}
                onSubtask={toggleSubtask}
                onCloseDay={finishToday}
                onReopen={reopenToday}
                tools={
                  can('tasks') && (
                    <DailyLife
                      language={language}
                      renderTask={renderTask}
                      data={data}
                      busy={busy}
                      onPlan={savePlan}
                      onCapture={captureNote}
                      onArchive={archiveNote}
                      onConvert={convertNote}
                      onAdd={(v) => add('tasks', v)}
                      onToggle={toggleTask}
                      onSubtask={toggleSubtask}
                      onReschedule={moveTask}
                    />
                  )
                }
              />
            )}
            {page === 'overview' && overviewTab === 'checkin' && (
              <details className="card overview-disclosure">
                <summary>{t('Suggestions and setup')}</summary>
                <div className="overview-details">
                  <Everyday
                    language={language}
                    data={data}
                    user={user}
                    current={current}
                    mode={mode}
                    open={open}
                    busy={busy}
                    moveTask={moveTask}
                    cancelTask={cancelTask}
                  />
                </div>
              </details>
            )}
            {page === 'reports' && activeReportArea === 'history' && (
              <History
                language={language}
                isPhone={isPhone}
                data={data}
                user={user}
                busy={busy || needsRefresh}
                onEdit={editEntry}
                onVoid={voidEntry}
                renderTask={renderTask}
              />
            )}
            {page === 'overview' && overviewTab === 'review' && (
              <WeeklyReview language={language} data={data} user={user} />
            )}
            {page === 'reports' && allowed('reports') && activeReportArea !== 'history' && (
              <LazySection component="Reports" language={language} fallback={pageLoading}>
                <Reports
                  selectedArea={activeReportArea}
                  language={language}
                  onAddRecord={addReportRecord}
                  data={data}
                  user={user}
                  current={current}
                  reportAPI={mode === 'live' ? api : null}
                  busy={busy}
                  isPhone={isPhone}
                  onAddItem={(category) => open('item', { category })}
                />
              </LazySection>
            )}
            {page === 'overview' && overviewTab === 'calendar' && (
              <PlanningCalendar
                data={data}
                user={user}
                language={language}
                renderTask={renderTask}
                onOpen={(event) => {
                  if (event.kind === 'task')
                    go('tasks', () => {
                      setTaskFilter('all');
                      setCategoryFilter('');
                      setQuery(
                        data.tasks.find((record) => record.id === event.sourceId)?.title ||
                          event.title
                      );
                    });
                  else go('money', () => setTab('subscriptions'));
                }}
              />
            )}
            {isToday && showDashboard && (
              <section className="today-dashboard" aria-labelledby="today-dashboard-title">
                <h2 ref={dashboardHeading} id="today-dashboard-title" data-tour="today-dashboard">
                  {t('Dashboard')}
                </h2>
                {dashboardVisible && (
                  <>
                    <div className="filterbar">
                      <div
                        className="dashboard-filters"
                        role="group"
                        aria-label={t('Dashboard filters')}
                      >
                        {['all', 'money', 'tasks']
                          .filter((key) =>
                            key === 'all' ? can('money') && can('tasks') : can(key)
                          )
                          .map((key) => (
                            <button
                              type="button"
                              key={key}
                              aria-pressed={filter === key}
                              onClick={() => {
                                if (filter !== key) animateView(() => setFilter(key));
                              }}
                            >
                              {t(
                                key === 'all' ? 'All overview' : key === 'money' ? 'Money' : 'Tasks'
                              )}
                            </button>
                          ))}
                      </div>
                      {transactionDates}
                    </div>
                    {can('money') && (
                      <BudgetAlerts language={language} data={data} isPhone={isPhone} />
                    )}
                    {can('money') && filter !== 'tasks' && (
                      <>
                        <div className="money-overview-grid dashboard-money-overview">
                          <MonthlyMoney
                            showSummary
                            language={language}
                            data={data}
                            current={current}
                            end={end}
                            onSetLimit={(value) => open('budget', value)}
                            onManage={() => go('money', () => setTab('budgets'))}
                          />
                          <BudgetOverview
                            language={language}
                            data={data}
                            start={start}
                            end={end}
                            onManage={() => go('money', () => setTab('budgets'))}
                          />
                        </div>
                      </>
                    )}
                    <div className="stat-grid">
                      {can('tasks') && filter !== 'money' && (
                        <Stat
                          icon={CheckSquare}
                          label="Tasks completed"
                          value={
                            <>
                              {summary.completed}
                              <em> / {summary.tasks.length}</em>
                            </>
                          }
                          foot={
                            summary.tasks.length
                              ? `${Math.round((summary.completed / summary.tasks.length) * 100)}% of your plans, done`
                              : 'A fresh start for your plans'
                          }
                          color="blue"
                        />
                      )}
                    </div>
                    <div className="dashboard-essentials">
                      {can('tasks') && filter !== 'money' && (
                        <section className="card">
                          <CardTitle
                            title="Upcoming tasks"
                            action={
                              <button className="text-button" onClick={() => go('tasks')}>
                                All tasks <ArrowRight size={14} />
                              </button>
                            }
                          />
                          <div className="task-list">
                            {data.tasks
                              .filter((record) => !record.completed)
                              .sort((a, right) => a.due.localeCompare(right.due))
                              .slice(0, 3)
                              .map(renderTask)}
                            {!data.tasks.some((record) => !record.completed) && (
                              <Empty text="All caught up. Enjoy a little breathing room." />
                            )}
                          </div>
                          <button className="add-inline" onClick={() => open('task')}>
                            <Plus size={16} />
                            Add a task
                          </button>
                        </section>
                      )}
                      {can('tasks') && filter === 'tasks' && (
                        <section className="card">
                          <CardTitle
                            title="Task completion"
                            subtitle="Tasks due in your selected period."
                          />
                          <div className="budget-content">
                            <Donut
                              percent={
                                summary.tasks.length
                                  ? (summary.completed / summary.tasks.length) * 100
                                  : 0
                              }
                              center={`${summary.completed}/${summary.tasks.length}`}
                              label="tasks completed"
                            />
                            <div>
                              <h2>{summary.tasks.length - summary.completed} to go</h2>
                              <p className="muted">Every completed task is a step forward.</p>
                            </div>
                          </div>
                        </section>
                      )}
                    </div>
                    <details className="card overview-disclosure">
                      <summary>{t('More dashboard details')}</summary>
                      <div className="overview-details">
                        {can('money') && filter !== 'tasks' && (
                          <CurrencyReport language={language} data={data} start={start} end={end} />
                        )}
                        {can('tasks') && filter !== 'money' && (
                          <TaskCategoryBreakdown
                            tasks={summary.tasks}
                            subtitle={`Tasks due ${friendlyDate(start, current, language)} – ${friendlyDate(end, current, language)}. See where your effort goes.`}
                          />
                        )}
                        {can('money') && filter !== 'tasks' && (
                          <section className="card">
                            <CardTitle
                              title="Upcoming subscriptions"
                              action={<span className="count-badge">{upcoming.length}</span>}
                            />
                            <div className="subscription-list">
                              {upcoming.slice(0, 3).map((s, i) => (
                                <div className="subscription-row" key={s.id}>
                                  <span className={'subscription-logo logo-' + i}>
                                    {s.title.includes('ChatGPT') ? (
                                      <Sparkles size={21} />
                                    ) : s.title.includes('Gym') ? (
                                      <Target size={22} />
                                    ) : (
                                      <Repeat size={20} />
                                    )}
                                  </span>
                                  <div className="grow">
                                    <strong>{s.title}</strong>
                                    <small>
                                      {friendlyDate(s.renewal, current, language)}{' '}
                                      <span
                                        className={daysUntil(s.renewal) <= 1 ? 'urgent-text' : ''}
                                      >
                                        ·{' '}
                                        {daysUntil(s.renewal) < 0
                                          ? 'Overdue'
                                          : `in ${daysUntil(s.renewal)} days`}
                                      </span>
                                    </small>
                                  </div>
                                  <div>
                                    <strong>{money(cents(s.amount))}</strong>
                                    <small className="right">{s.cycle}</small>
                                  </div>
                                </div>
                              ))}
                              {!upcoming.length && <Empty text="No upcoming subscriptions." />}
                            </div>
                            <button
                              className="card-link"
                              onClick={() => go('money', () => setTab('subscriptions'))}
                            >
                              View all subscriptions <ArrowRight size={15} />
                            </button>
                          </section>
                        )}

                        {can('money') && filter !== 'tasks' && (
                          <section className="card recent-card">
                            <CardTitle
                              title="Recent transactions"
                              action={
                                <button className="text-button" onClick={() => go('money')}>
                                  View all <ArrowRight size={14} />
                                </button>
                              }
                            />
                            {renderTransactions(filteredEntries.slice(0, 5))}
                          </section>
                        )}
                      </div>
                    </details>
                  </>
                )}
              </section>
            )}
            {page === 'money' && (
              <>
                <CurrencyReport
                  language={language}
                  data={data}
                  start={start}
                  end={end}
                  featured
                  showBalanceSummary={tab === 'transactions'}
                >
                  {tab === 'transactions' && (
                    <TransactionRegister
                      language={language}
                      isPhone={isPhone}
                      entries={filteredEntries}
                      hasRecords={data.entries.length > 0}
                      newWorkspace={newWorkspace}
                      thisMonth={start === monthStart && end.startsWith(month)}
                      query={query}
                      onSearch={setQuery}
                      type={transactionType}
                      onType={setTransactionType}
                      dates={transactionDates}
                      review={
                        <MoneyReviewQueue
                          drafts={receiptQueue}
                          entries={data.entries}
                          language={language}
                          busy={busy || needsRefresh}
                          onReceipt={reviewReceiptDraft}
                          onDiscard={discardReceiptDraft}
                          onCategory={(entry) => editEntry(entry, true)}
                        />
                      }
                      action={
                        <div className="button-row">
                          <button
                            className="secondary"
                            data-tour={tab === 'transactions' ? 'add-income' : undefined}
                            onClick={() => open('income')}
                          >
                            <Plus size={15} />
                            {t('Income')}
                          </button>
                          <button
                            className="primary"
                            data-tour={tab === 'transactions' ? 'add-expense' : undefined}
                            onClick={() => open('expense')}
                          >
                            <Plus size={15} />
                            {t('Expense')}
                          </button>
                        </div>
                      }
                      feedbackId={toast?.entryId}
                      busy={busy || needsRefresh}
                      onEdit={editEntry}
                      onAdd={() => open('transactionChoice')}
                    />
                  )}
                  {tab === 'savings' && (
                    <section className="card money-tab-panel">
                      <CardTitle
                        title={t('Savings activity')}
                        subtitle={t(
                          'Withdrawals always include a reason and date. Transfers do not count as expenses.'
                        )}
                        action={
                          <div className="button-row">
                            <button
                              data-tour="add-savings"
                              className="secondary"
                              onClick={() => open('opening')}
                            >
                              {t('Savings you already have')}
                            </button>
                            <button className="primary" onClick={() => open('withdrawal')}>
                              {t('Withdraw savings')}
                            </button>
                          </div>
                        }
                      />
                      {renderTransactions(
                        filteredEntries.filter(
                          (e) =>
                            e.type === 'withdrawal' ||
                            e.type === 'opening' ||
                            (e.type === 'income' && e.saved > 0)
                        )
                      )}
                    </section>
                  )}
                  {tab === 'goals' && (
                    <>
                      <SavingsGoals
                        language={language}
                        data={data}
                        newWorkspace={newWorkspace}
                        busy={busy}
                        error={error}
                        clearError={() => setError('')}
                        onCreate={(value) => add('goals', value)}
                        onMove={moveGoal}
                      />
                      {data.goals.length > 0 && (
                        <Forecasts
                          language={language}
                          data={data}
                          busy={busy}
                          onSave={saveDetail}
                        />
                      )}
                    </>
                  )}
                  {tab === 'items' && (
                    <SavedItems
                      language={language}
                      items={data.items}
                      catalog={purchaseCatalog}
                      categories={[
                        ...new Set([
                          ...categories,
                          ...data.entries
                            .filter((entry) => entry.type === 'expense' && entry.category)
                            .map((entry) => entry.category),
                        ]),
                      ]}
                      busy={busy}
                      needsRefresh={needsRefresh}
                      onAdd={(category) => open('item', category ? { category } : {})}
                      onLog={logSavedPurchase}
                      onAdjust={(item) => open('expense', { ...item, currency: currencyOf(item) })}
                    />
                  )}
                  {tab === 'budgets' && (
                    <section className="card money-tab-panel">
                      <CardTitle
                        title={t('Spending limits')}
                        subtitle={t('USD limit · Other currencies converted at saved rates')}
                        action={
                          data.budgets.length > 0 && (
                            <button
                              data-tour="add-budget"
                              className="primary"
                              onClick={() => open('budget')}
                            >
                              <Plus size={15} />
                              {t('New budget')}
                            </button>
                          )
                        }
                      />
                      <div className="tile-grid">
                        {data.budgets.map((budget) => {
                          const spent = budgetSpending(data.entries, budget),
                            limit = cents(budget.amount);
                          return (
                            <div className="item-tile" key={budget.id}>
                              <span className="eyebrow">
                                {friendlyDate(budget.start, current, language)} —{' '}
                                {friendlyDate(budget.end, current, language)}
                              </span>
                              <h3>{budget.title}</h3>
                              {budget.category && <p>{t(budget.category)}</p>}
                              <h2>
                                {money(spent)} <small>/ {money(limit)}</small>
                              </h2>
                              <div className="progress-track">
                                <div
                                  className={
                                    spent > limit
                                      ? 'over'
                                      : spent >= limit * 0.8
                                        ? 'near'
                                        : undefined
                                  }
                                  style={{ width: Math.min((spent / limit) * 100, 100) + '%' }}
                                />
                              </div>
                              <p className={spent > limit ? 'budget-over-label' : 'muted'}>
                                {spent > limit
                                  ? t('{amount} over budget', { amount: money(spent - limit) })
                                  : t('{amount} remaining', { amount: money(limit - spent) })}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                      {!data.budgets.length && (
                        <Empty text={t('No budgets yet.')}>
                          <button
                            type="button"
                            data-tour="add-budget"
                            className="primary"
                            onClick={() => open('budget')}
                          >
                            {t('New budget')}
                          </button>
                        </Empty>
                      )}
                    </section>
                  )}
                  {tab === 'subscriptions' && (
                    <section className="card money-tab-panel">
                      <CardTitle
                        title={t('Subscriptions')}
                        subtitle={t('Email reminders 3 days and 1 day before renewal.')}
                        action={
                          <button
                            data-tour="add-subscription"
                            className="primary"
                            onClick={() => open('subscription')}
                          >
                            <Plus size={15} />
                            {t('Subscription')}
                          </button>
                        }
                      />
                      {!data.connections?.email && (
                        <div className="info-note">
                          <Mail size={16} />
                          {t('Email delivery needs SMTP configuration and your email in Settings.')}
                          {mode === 'demo' ? t(' Demo mode does not send emails.') : ''}
                        </div>
                      )}
                      <div className="tile-grid">
                        {data.subscriptions.map((s, i) => (
                          <div className={'item-tile ' + (!s.active ? 'paused' : '')} key={s.id}>
                            <div className="tile-top">
                              <span className="subscription-logo">
                                <Repeat size={21} />
                              </span>
                              <span className={'badge ' + (s.active ? 'low' : 'medium')}>
                                {s.active ? t('Active') : t('Paused')}
                              </span>
                            </div>
                            <h3>{s.title}</h3>
                            <h2>
                              {money(cents(s.amount))}
                              <small> / {t(s.cycle)}</small>
                            </h2>
                            <p className="muted">
                              {t('Next renewal · {date}', {
                                date: friendlyDate(s.renewal, current, language),
                              })}
                            </p>
                            <div className="button-row">
                              <button
                                disabled={busy || !s.active}
                                className="secondary"
                                onClick={() => open('renew', s)}
                              >
                                {t('Record payment')}
                              </button>
                              <button
                                disabled={busy}
                                className="text-button"
                                onClick={() => setSubscriptionActive(s, !s.active)}
                              >
                                {s.active ? t('Pause') : t('Resume')}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                      {!data.subscriptions.length && (
                        <Empty text={t('No subscriptions yet.')}>
                          <button
                            type="button"
                            className="secondary"
                            onClick={() => open('subscription')}
                          >
                            {t('Add subscription')}
                          </button>
                        </Empty>
                      )}
                    </section>
                  )}
                  {tab === 'subscriptions' && (
                    <SubscriptionReview
                      language={language}
                      data={data}
                      busy={busy}
                      onSave={saveDetail}
                    />
                  )}
                </CurrencyReport>
                {tab === 'transactions' && (hasMoneyRecords || data.budgets.length > 0) && (
                  <div className="money-overview-grid">
                    <MonthlyMoney
                      language={language}
                      data={data}
                      current={current}
                      end={end}
                      onSetLimit={(value) => open('budget', value)}
                      onManage={() => go('money', () => setTab('budgets'))}
                    />
                    <BudgetOverview
                      language={language}
                      data={data}
                      start={start}
                      end={end}
                      onManage={() => go('money', () => setTab('budgets'))}
                    />
                  </div>
                )}
              </>
            )}
            {page === 'tasks' && (
              <>
                {hasTasks && (
                  <div className="stat-grid three">
                    <Stat
                      icon={CheckSquare}
                      label={t('Completed')}
                      value={data.tasks.filter((record) => record.completed).length}
                      foot={t('Completed tasks')}
                      color="green"
                    />
                    <Stat
                      icon={CalendarDays}
                      label={t('Due today')}
                      value={
                        data.tasks.filter((record) => record.due === current && !record.completed)
                          .length
                      }
                      foot={t('A little focus for today')}
                      color="blue"
                    />
                    <Stat
                      icon={Target}
                      label={t('Still to do')}
                      value={data.tasks.filter((record) => !record.completed).length}
                      foot={t('One step at a time')}
                      color="purple"
                    />
                  </div>
                )}
                <section className="card">
                  <CardTitle title={t('Task list')} />
                  {hasTasks && (
                    <div className="task-toolbar">
                      <label className="category-filter">
                        <span>{t('Category')}</span>
                        <select
                          aria-label={t('Filter tasks by category')}
                          value={categoryFilter}
                          onChange={(e) => setCategoryFilter(e.target.value)}
                        >
                          <option value="">{t('All categories')}</option>
                          {taskCategories.map((category) => (
                            <option key={category} value={category}>
                              {category}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className="search-box">
                        <Search size={16} />
                        <input
                          value={query}
                          onChange={(e) => setQuery(e.target.value)}
                          placeholder={t(isPhone ? 'Search…' : 'Find a task…')}
                        />
                      </div>
                    </div>
                  )}
                  <div className="task-list">
                    {filteredTasks.map(renderTask)}
                    {!filteredTasks.length && (
                      <Empty
                        text={t(
                          hasTasks
                            ? 'No tasks match this view.'
                            : newWorkspace
                              ? 'Start with one task.'
                              : 'No tasks yet.'
                        )}
                      >
                        {!hasTasks ? (
                          <button
                            type="button"
                            data-tour="add-task"
                            className="primary"
                            onClick={() => (firstTask ? startFirstRecord('task') : open('task'))}
                          >
                            {t(newWorkspace ? 'Add my first task' : 'Add task')}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="primary"
                            onClick={() =>
                              animateView(() => {
                                setQuery('');
                                setTaskFilter('all');
                                setCategoryFilter('');
                              }, taskFilter !== 'all')
                            }
                          >
                            {t('Clear filters')}
                          </button>
                        )}
                      </Empty>
                    )}
                  </div>
                  {hasTasks && (
                    <button className="add-inline" onClick={() => open('task')}>
                      <Plus size={15} />
                      {t('Add task')}
                    </button>
                  )}
                </section>
                {hasTasks && (
                  <TaskCategoryBreakdown
                    tasks={data.tasks}
                    subtitle="All your tasks, grouped by category. Use Overview for a date-filtered summary."
                  />
                )}
              </>
            )}

            {page === 'settings' && (
              <div className="settings-workspace">
                <section className="settings-group" aria-labelledby="settings-preferences">
                  <h2 id="settings-preferences">
                    <Settings size={18} aria-hidden="true" />
                    Preferences
                  </h2>
                  {can('money') && (
                    <Currencies
                      language={language}
                      settings={data.settings}
                      change={change}
                      busy={busy}
                    />
                  )}
                  <section data-tour="profile-settings" className="card">
                    <CardTitle
                      title="Profile and notifications"
                      subtitle="Your name and where reminders should arrive."
                    />
                    <form
                      className="settings-form"
                      key={mode}
                      onSubmit={(e) => {
                        e.preventDefault();
                        const parsed = schemas.settings.safeParse(
                          Object.fromEntries(new FormData(e.target))
                        );
                        if (!parsed.success) {
                          setError(parsed.error.issues[0].message);
                          return;
                        }
                        const value = parsed.data;
                        change({
                          path: '/settings',
                          method: 'PUT',
                          value,
                          demo: (d) => {
                            d.settings = { ...d.settings, ...value };
                          },
                        });
                      }}
                    >
                      <Field
                        label="Your name"
                        name="name"
                        defaultValue={data.settings.name}
                        required
                        maxLength={100}
                      />
                      <Field
                        label="Reminder email"
                        name="email"
                        type="email"
                        defaultValue={data.settings.email}
                        placeholder="you@example.com"
                      />
                      <div className="field-pair">
                        <Field
                          label="Quiet hours start (optional)"
                          name="quiet_start"
                          type="time"
                          defaultValue={data.settings.quiet_start || ''}
                        />
                        <Field
                          label="Quiet hours end (optional)"
                          name="quiet_end"
                          type="time"
                          defaultValue={data.settings.quiet_end || ''}
                        />
                      </div>
                      <HelpNote language={language}>
                        {t(
                          'Email reminders wait until quiet hours end, in the server timezone (default Asia/Beirut). Clear both times to disable. Overnight ranges are supported.'
                        )}
                      </HelpNote>
                      <div className="info-note">
                        <Mail size={17} />
                        Reminders for your allowed apps use this address. The server must stay
                        running.
                      </div>
                      <button className="primary" disabled={busy}>
                        Save preferences
                      </button>
                    </form>
                  </section>
                  {mode === 'live' && (can('money') || can('tasks')) && (
                    <ReportEmails
                      settings={data.settings}
                      money={can('money')}
                      tasks={can('tasks')}
                      emailConfigured={data.connections?.email}
                      busy={busy}
                      onChange={(enabled) =>
                        change({
                          path: '/settings/report-emails',
                          method: 'PUT',
                          value: { enabled },
                          message: enabled ? 'Report emails enabled' : 'Report emails turned off',
                        })
                      }
                    />
                  )}
                </section>
                <div className="settings-side">
                  <section className="settings-group" aria-labelledby="settings-device">
                    <h2 id="settings-device">
                      <Compass size={18} aria-hidden="true" />
                      Workspace
                    </h2>
                    <ThemePreference language={language || document.documentElement.lang} />
                    <CompanionLook language={language || document.documentElement.lang} />
                    <InstallApp />
                    {user.role === 'admin' && <SetupStatus mode={mode} api={api} />}
                    {user.role === 'admin' && mode === 'live' && (
                      <LaunchSettings
                        api={api}
                        language={language || document.documentElement.lang}
                      />
                    )}
                  </section>
                  <section className="settings-group" aria-labelledby="settings-account">
                    <h2 id="settings-account">
                      <Users size={18} aria-hidden="true" />
                      Account and devices
                    </h2>
                    <section className="card">
                      <CardTitle
                        title="Your account & access"
                        subtitle={
                          mode === 'demo'
                            ? 'You’re using sample data in a demo workspace.'
                            : 'Your records are private to your account.'
                        }
                      />
                      <div className="settings-form">
                        <div className="connection-line">
                          <span>Signed in as</span>
                          <strong>{user.email}</strong>
                        </div>
                        <div className="connection-line">
                          <span>Role</span>
                          <span className="badge low">
                            {user.role === 'admin' ? 'Owner' : 'Family member'}
                          </span>
                        </div>
                        <div className="access-chips">
                          {user.permissions
                            .filter((p) => p !== 'assistant')
                            .map((p) => (
                              <span key={p}>
                                <Check size={11} />
                                {APP_LABELS[p]}
                              </span>
                            ))}
                        </div>
                        <p className="muted">
                          {user.role === 'admin'
                            ? 'Manage user accounts and app permissions in Users & access.'
                            : 'To change your access or reset a password, contact your administrator.'}
                        </p>
                        <button className="secondary" onClick={signOut}>
                          <LogOut size={15} />
                          Sign out
                        </button>
                        <hr />
                        <PasswordForm
                          kind="change"
                          language={language || document.documentElement.lang}
                          request={api}
                          disabled={mode !== 'live'}
                          onDone={signOut}
                        />
                        <hr />
                        <AccountTrust
                          api={api}
                          user={user}
                          data={data}
                          current={current}
                          mode={mode}
                          language={language || document.documentElement.lang}
                        />
                      </div>
                    </section>
                    <Sessions api={api} mode={mode} />
                  </section>
                </div>
              </div>
            )}

            {mode === 'demo' && (page === 'overview' || page === 'tasks' || page === 'money') && (
              <DemoGuides
                language={language || document.documentElement.lang}
                can={(app) => app === page || (page === 'overview' && can(app))}
              />
            )}
            {page === 'users' && user.role === 'admin' && (
              <LazySection component="UserManager" language={language} fallback={pageLoading}>
                <UserManager language={language} mode={mode} api={api} onPreview={onPreview} />
              </LazySection>
            )}
          </div>
        </main>
      </div>
      {tutorials && (
        <TutorialDialog
          language={language || document.documentElement.lang}
          can={can}
          close={() => setTutorials(false)}
        />
      )}
      {trailer && <DemoTrailer close={() => setTrailer(false)} />}
      {toast && (
        <div className="toast">
          {toast.offlineNotice ? (
            <offline-status-row
              status={offlineStatus(language || document.documentElement.lang, {
                ...toast.offlineNotice,
                offline: toast.offlineNotice.saved && offline,
                retry: {
                  label: t('Sync now'),
                  run: () => void retrySync.current(),
                  disabled: busy,
                },
              })}
            />
          ) : (
            <span role="status" className={toast.recordState ? 'record-status-heading' : undefined}>
              {toast.recordState ? (
                <>
                  <strong>{t(toast.message)}</strong>
                  <RecordStatus
                    state={toast.recordState}
                    language={language || document.documentElement.lang}
                  />
                </>
              ) : (
                <>
                  <Check size={17} />
                  {toast.message}
                </>
              )}
            </span>
          )}
          {toast.undoId != null && (
            <button
              type="button"
              className="toast-undo"
              disabled={busy || needsRefresh}
              onClick={undoQuickPurchase}
            >
              Undo
            </button>
          )}
        </div>
      )}
      {['transactionChoice', 'quickChoice'].includes(modal?.type) ? (
        <TransactionChoice
          scan={mode === 'live' && !offline && can('money') ? receiptScanner : null}
          withMoney={can('money')}
          quick={modal.type === 'quickChoice'}
          withTask={modal.type === 'quickChoice' && can('tasks')}
          initialPanel={modal.initial.quickPanel}
          draftOptions={draftOptions}
          language={modal.language}
          onChoose={(type, initial, entryLanguage) =>
            open(type, initial, entryLanguage || modal.language, undefined, modal.review)
          }
          onClose={() => setModal(null)}
        />
      ) : modal?.type === 'companionChange' ? (
        <CompanionChangeReview
          proposal={modal.proposal}
          data={data}
          user={user}
          current={current}
          language={modal.language}
          busy={busy}
          error={error}
          onClose={() => {
            setModal(null);
            setError('');
          }}
          onConfirm={confirmCompanionChange}
        />
      ) : modal?.type === 'entryDetails' ? (
        <TransactionDetailsDialog
          entry={modal.entry}
          current={current}
          categories={workspaceMoneyCategories(data)}
          review={modal.review}
          language={language}
          busy={busy}
          error={error}
          onClose={() => {
            setModal(null);
            setError('');
          }}
          onSave={saveEntryDetails}
        />
      ) : (
        modal && (
          <EntryModal
            draftOptions={draftOptions}
            key={
              modal.type +
              (modal.initial?.receipt?.draftId ?? (modal.initial?.receipt ? '-receipt' : ''))
            }
            scan={mode === 'live' && !offline && can('money') ? receiptScanner : null}
            data={data}
            modal={modal}
            onIncome={() => open('income', {}, modal.language)}
            close={() => {
              setModal(null);
              setError('');
            }}
            error={error}
            busy={busy}
            current={current}
            addEntry={addEntry}
            add={add}
            renew={renew}
            balance={b}
            settings={data.settings}
            taskCategories={taskCategories}
            recategorize={recategorize}
          />
        )
      )}
    </div>
  );
}
function TransactionChoice({
  language,
  quick,
  withTask,
  withMoney = true,
  scan,
  draftOptions,
  initialPanel,
  onChoose,
  onClose,
}) {
  const t = workspaceText(language);
  const dialog = useRef(null),
    scanToggle = useRef(null),
    back = useRef(null),
    returnFocus = useRef(null);
  const [panel, setPanel] = useState(initialPanel);
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  function switchPanel(next, trigger) {
    if (trigger) returnFocus.current = trigger;
    setPanel(next);
    requestAnimationFrame(() => {
      (next
        ? back.current
        : returnFocus.current ||
          scanToggle.current ||
          dialog.current?.querySelector('.transaction-choices button')
      )?.focus();
    });
  }
  const choices = withMoney
    ? [
        ['expense', 'Expense', 'Record something you paid for.', ShoppingBag],
        ['subscription', 'Bill or subscription', 'Track a bill or recurring payment.', Repeat],
        ['income', 'Income', 'Salary or any money you received', ArrowDownLeft],
        [
          'opening',
          'Savings you already have',
          'Record money you already had set aside.',
          PiggyBank,
        ],
        [
          'withdrawal',
          'Withdraw from savings',
          'Move money from savings to your spending balance.',
          ArrowUpRight,
        ],
      ]
    : [];
  return (
    <dialog
      ref={dialog}
      className={quick ? 'quick-add-dialog' : undefined}
      dir={language === 'ar' ? 'rtl' : 'ltr'}
      aria-labelledby="transaction-choice-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="modal-heading">
        <div className="record-status-heading">
          <h2 id="transaction-choice-title">
            {t(
              panel === 'drafts'
                ? 'Saved receipt drafts'
                : panel === 'scan'
                  ? 'Scan receipt'
                  : quick
                    ? 'Quick add'
                    : 'Add transaction'
            )}
          </h2>
          <RecordStatus
            language={language}
            draftCount={draftOptions.drafts.length}
            onReview={(event) => switchPanel('drafts', event.currentTarget)}
          />
        </div>
        <button
          type="button"
          className="icon-button"
          aria-label={t('Close transaction options')}
          onClick={onClose}
        >
          <X size={20} />
        </button>
      </div>
      {panel === 'drafts' || (panel === 'scan' && scan) ? (
        <div className="receipt-scan-panel">
          <button ref={back} type="button" className="secondary" onClick={() => switchPanel(null)}>
            {t('Back')}
          </button>
          {panel === 'drafts' ? (
            <ReceiptDraftList {...draftOptions} language={language} />
          ) : (
            scan(language)
          )}
        </div>
      ) : (
        <div className="transaction-choices">
          {scan && (
            <button
              ref={scanToggle}
              type="button"
              className="secondary"
              onClick={(event) => switchPanel('scan', event.currentTarget)}
            >
              <Camera size={20} aria-hidden="true" />
              <span>
                <strong>{t('Scan receipt')}</strong>
              </span>
            </button>
          )}
          {withTask && (
            <button
              type="button"
              className="secondary"
              onClick={() => onChoose('task', {}, language)}
            >
              <CheckSquare size={20} aria-hidden="true" />
              <span>
                <strong>{t('Add task')}</strong>
                <small>{t('Add something to your task list.')}</small>
              </span>
            </button>
          )}
          {choices.map(([type, label, description, Icon]) => (
            <button key={type} type="button" className="secondary" onClick={() => onChoose(type)}>
              <Icon size={20} aria-hidden="true" />
              <span>
                <strong>{t(label)}</strong>
                <small>{t(description)}</small>
              </span>
            </button>
          ))}
        </div>
      )}
    </dialog>
  );
}

function EntryModal({
  data,
  scan,
  draftOptions,
  modal,
  close,
  error,
  busy,
  current,
  addEntry,
  add,
  renew,
  balance,
  settings,
  taskCategories,
  recategorize,
  onIncome,
}) {
  const [look] = useCompanionLook();
  const [showDrafts, setShowDrafts] = useState(false);
  const draftBack = useRef(null),
    draftToggle = useRef(null);
  function toggleDrafts(next, trigger) {
    if (trigger) draftToggle.current = trigger;
    setShowDrafts(next);
    requestAnimationFrame(() => {
      (next
        ? draftBack.current
        : draftToggle.current || dialog.current?.querySelector('[name=amount]')
      )?.focus();
    });
  }
  const [language, setLanguage] = useState(modal.language || 'en');
  const t = (text) => formText(text, language),
    help = workspaceText(language);
  const { type, initial, review } = modal;
  const viewport = useRecordReviewViewport();
  const categoryOptions =
    initial.category && !categories.includes(initial.category)
      ? [...categories, initial.category]
      : categories;
  const dialog = useRef();
  useEffect(() => {
    const element = dialog.current;
    if (!element.open) element.showModal();
    if (type === 'expense') element.querySelector('[name=amount]')?.focus();
  }, [type]);
  const labels = {
    expense: 'Log a purchase',
    income: 'Add income',
    opening: 'Savings you already have',
    withdrawal: 'Withdraw from savings',
    item: 'Save an everyday item',
    budget: 'Make a spending plan',
    subscription: 'Add a subscription',
    task: 'Make a little plan',
    renew: 'Record subscription payment',
    taskCategory: 'Change task category',
  };
  const [entryCurrency, setEntryCurrency] = useState(initial.currency ?? 'USD');
  const [saveItem, setSaveItem] = useState(false),
    [showScan, setShowScan] = useState(false);
  const [preparedReceipt] = useState(() => prepareReceiptLines(initial.receipt, initial.amount));
  const [receiptLines, setReceiptLines] = useState(preparedReceipt.lines);
  const [splitReceipt, setSplitReceipt] = useState(() => receiptLines.length > 0);
  const [receiptTotal, setReceiptTotal] = useState(initial.amount || '');
  const [payment, setPayment] = useState(null),
    confirmPayment = useRef(false);
  const categoriesUsed = workspaceMoneyCategories(data);
  const titleField = (
    <Field
      label={t(
        type === 'income'
          ? 'Income source'
          : type === 'withdrawal'
            ? 'Transfer name'
            : type === 'task'
              ? 'What would you like to do?'
              : 'Name'
      )}
      name="title"
      defaultValue={initial.title || ''}
      placeholder={t(type === 'income' ? 'Salary or any money you received' : 'Give it a name')}
      required
      maxLength={160}
      autoFocus={type !== 'expense'}
    />
  );
  const dateField = (
    <MoneyDateField
      current={current}
      date={initial.date}
      language={language}
      showSalaryHint={type === 'income' && Boolean(priorMonthIncomeDate(current, data.entries))}
    />
  );
  const financial = ['expense', 'income', 'opening', 'withdrawal'].includes(type);
  function submitEntry(event) {
    event.preventDefault();
    const value = Object.fromEntries(new FormData(event.currentTarget));
    if (type === 'renew') return renew(initial, value);
    if (type === 'taskCategory') return recategorize(initial, value.category);
    if (financial) {
      const splits = splitReceipt
        ? receiptLines.map(({ title, amount, category }) => ({ title, amount, category }))
        : undefined;
      delete value['category-pick'];
      if (type === 'expense' && value.currency !== 'USD') {
        const candidate = entrySchema.safeParse({
          ...value,
          type,
          category: splits?.[0]?.category || value.category,
          splits,
        });
        if (candidate.success) {
          let captured;
          try {
            captured = captureRates(candidate.data, settings);
          } catch {
            /* The normal save path reports invalid rates. */
          }
          const offer = captured && expensePayment(captured, data.entries).offer;
          const confirmed = confirmPayment.current;
          if (offer && !confirmed) {
            setPayment({ ...offer, currency: value.currency });
            return;
          }
          if (confirmed && payment)
            value.pay_from_usd = { debit: payment.debit, rate: payment.rate };
        }
      }
      return addEntry({
        ...value,
        type,
        ...(splits ? { splits, category: splits[0]?.category || 'Other' } : {}),
        save_as_item: type === 'expense' && saveItem && !splits,
      });
    }
    if (type === 'task')
      return add('tasks', {
        ...value,
        reminder: value.reminder || null,
        scheduled_time: value.scheduled_time || null,
        subtasks: (value.subtasks || '')
          .split('\n')
          .map((task) => task.trim())
          .filter(Boolean),
      });
    const table = { item: 'items', budget: 'budgets', subscription: 'subscriptions' }[type];
    return add(table, {
      ...value,
      ...(type === 'budget' ? { category: value.category || null } : {}),
      amount: Number(value.amount),
    });
  }
  return (
    <dialog
      className={
        review ? 'record-review-dialog' + (viewport ? ' record-review-keyboard' : '') : undefined
      }
      style={(review && viewport) || undefined}
      dir={language === 'ar' ? 'rtl' : 'ltr'}
      lang={language}
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="modal-heading">
        <div>
          <span className="eyebrow">{t('YOUR EVERYDAY, ORGANIZED')}</span>
          <div className="record-status-heading">
            <h2>{t(labels[type])}</h2>
            {type === 'expense' ? (
              <RecordStatus
                language={language}
                draftCount={draftOptions.drafts.length}
                onReview={(event) => toggleDrafts(true, event.currentTarget)}
              />
            ) : (
              review && <RecordStatus language={language} />
            )}
          </div>
        </div>
        <button
          className="icon-button"
          onClick={close}
          disabled={busy}
          aria-label={t('Close dialog')}
        >
          <X size={20} />
        </button>
      </div>
      <div className="entry-language-switch" role="group" aria-label="Form language">
        <button type="button" aria-pressed={language === 'en'} onClick={() => setLanguage('en')}>
          English
        </button>
        <button type="button" aria-pressed={language === 'ar'} onClick={() => setLanguage('ar')}>
          عربي
        </button>
      </div>
      {!showDrafts && <CreationGuide key={type} kind={type} language={language} />}
      {showDrafts && (
        <div className="receipt-scan-panel">
          <button
            ref={draftBack}
            type="button"
            className="secondary"
            onClick={() => toggleDrafts(false)}
          >
            {workspaceText(language)('Back')}
          </button>
          <ReceiptDraftList
            {...draftOptions}
            language={language}
            onReceipt={(draft) => {
              setShowDrafts(false);
              draftOptions.onReceipt(draft);
            }}
          />
        </div>
      )}
      {!showDrafts && type === 'expense' && !initial.receipt && scan && (
        <div className="expense-scan">
          <button
            type="button"
            className="secondary"
            aria-expanded={showScan}
            onClick={() => setShowScan((value) => !value)}
          >
            <Camera size={16} aria-hidden="true" />
            {workspaceText(language)('Scan receipt')}
          </button>
          {showScan && scan(language)}
        </div>
      )}
      <form
        hidden={showDrafts}
        onSubmit={submitEntry}
        onChange={() => {
          if (payment) setPayment(null);
        }}
      >
        {type === 'expense' &&
          data.entries.every((entry) => entry.voided_on || entry.type === 'opening') && (
            <div className="form-hint">
              <p>
                {t(
                  'Record what you have first, like salary or cash in hand, so Yawmeh knows what you can spend.'
                )}
              </p>
              <button type="button" className="secondary" disabled={busy} onClick={onIncome}>
                {t('Add income')}
              </button>
            </div>
          )}
        {type === 'renew' ? (
          <>
            <div className="info-note">
              {language === 'ar' ? (
                <>
                  {initial.title}: المبلغ المخطّط {money(cents(initial.amount))} USD. سجّل المبلغ
                  الفعلي تحت. التجديد بينتقل من{' '}
                  <bdi>{friendlyDate(initial.renewal, current, language)}</bdi> إلى{' '}
                  <bdi>
                    {friendlyDate(nextRenewal(initial.renewal, initial.cycle), current, language)}
                  </bdi>
                  .
                </>
              ) : (
                <>
                  {initial.title} is planned at {money(cents(initial.amount))} USD. Enter the actual
                  payment below. This advances renewal from{' '}
                  {friendlyDate(initial.renewal, current, language)} to{' '}
                  {friendlyDate(nextRenewal(initial.renewal, initial.cycle), current, language)}.
                </>
              )}
            </div>
            <CurrencyFields
              language={language}
              settings={settings}
              currency={entryCurrency}
              setCurrency={setEntryCurrency}
            />
            <Field
              key={entryCurrency}
              label={t(`Amount paid (${entryCurrency})`)}
              name="amount"
              type="number"
              min="0.01"
              step="0.01"
              max="999999999"
              defaultValue={entryCurrency === 'USD' ? initial.amount : ''}
              required
            />
          </>
        ) : type === 'taskCategory' ? (
          <>
            <p className="category-edit-title">{initial.title}</p>
            <TaskCategoryField
              language={language}
              categories={taskCategories}
              value={taskCategory(initial)}
            />
          </>
        ) : (
          <>
            {' '}
            {type === 'expense' && (
              <CurrencyFields
                language={language}
                settings={settings}
                currency={entryCurrency}
                setCurrency={setEntryCurrency}
                compact
                requireChoice={!!initial.receipt}
                afterAmount={dateField}
                amountField={
                  <Field
                    label={t(entryCurrency ? `Amount (${entryCurrency})` : 'Amount')}
                    name="amount"
                    type="number"
                    min="0.01"
                    step="0.01"
                    max="999999999"
                    defaultValue={initial.amount || ''}
                    onInput={
                      initial.receipt
                        ? (event) => setReceiptTotal(event.currentTarget.value)
                        : undefined
                    }
                    required
                    autoFocus
                  />
                }
              />
            )}
            {!financial && titleField}
            {type === 'task' && (
              <Field
                language={language}
                label={t('Due date')}
                name="due"
                type="date"
                defaultValue={initial.due || current}
                required
              />
            )}
            {initial.receipt && (
              <p className="info-note">
                {language === 'ar'
                  ? 'راجع اسم المحل والمبلغ والعملة من الإيصال قبل الحفظ.'
                  : 'Check the shop, total, and currency against the receipt before saving.'}
                {!initial.currency && initial.receipt.currency && (
                  <> ({initial.receipt.currency})</>
                )}
              </p>
            )}
            {type === 'income' ? (
              <IncomeAllocation
                dateField={dateField}
                initialAmount={initial.amount}
                showExample={initial.firstIncome}
                currency={entryCurrency}
                language={language}
                catalog={currencyCatalog(settings)}
              />
            ) : type === 'withdrawal' ? (
              <WithdrawalAmount
                dateField={dateField}
                initialAmount={initial.amount}
                currency={entryCurrency}
                language={language}
                data={data}
                current={current}
              />
            ) : (
              !['task', 'expense'].includes(type) && (
                <Field
                  label={t(
                    type === 'budget'
                      ? 'Spending limit (USD)'
                      : financial
                        ? `Amount (${entryCurrency})`
                        : 'Amount (USD)'
                  )}
                  name="amount"
                  type="number"
                  min="0.01"
                  step="0.01"
                  max="999999999"
                  defaultValue={initial.amount || ''}
                  required
                />
              )
            )}
            {type === 'opening' && dateField}
            {financial && titleField}
            {type === 'expense' && !splitReceipt && (
              <>
                <ExpenseCategoryPick
                  language={language}
                  entries={data.entries}
                  categories={categoriesUsed}
                  value={initial.category === 'Other' ? '' : initial.category}
                />
                <section>
                  <label className="companion-motion-option">
                    <input
                      type="checkbox"
                      checked={saveItem}
                      onChange={(event) => setSaveItem(event.target.checked)}
                    />
                    {language === 'ar' ? 'احفظ للمرّة الجاية' : 'Save for next time'}
                  </label>
                  {saveItem && (
                    <div className="info-note form-guide-steps">
                      <GuideAvatar />
                      <p>
                        {language === 'ar'
                          ? `أنا ${companionName(look, language)}. العنصر بيحفظ الاسم والفئة والسعر المعتاد. المرّة الجاية كبس «سجّل الشراء» من «اليوم» أو «المال ← العناصر».`
                          : `I’m ${companionName(look, language)}. An item remembers the name, category, and usual price. Next time, log it with one tap from Today or Money → Items.`}
                      </p>
                    </div>
                  )}
                  {saveItem && entryCurrency !== 'USD' && (
                    <Field
                      name="item_price_usd"
                      label={
                        language === 'ar' ? 'سعر العنصر المعتاد (USD)' : 'Usual item price (USD)'
                      }
                      type="number"
                      min="0.01"
                      max="999999999"
                      step="0.01"
                      required
                    />
                  )}
                </section>
              </>
            )}
            {financial && type !== 'expense' && (
              <CurrencyFields
                language={language}
                settings={settings}
                currency={entryCurrency}
                setCurrency={setEntryCurrency}
              />
            )}
            {initial.receipt && (
              <ReceiptSplits
                language={language}
                receipt={initial.receipt}
                autoShared={preparedReceipt.autoShared}
                lines={receiptLines}
                setLines={setReceiptLines}
                enabled={splitReceipt}
                onEnable={setSplitReceipt}
                total={receiptTotal}
                currency={entryCurrency}
                settings={settings}
                categories={categoriesUsed}
                busy={busy}
              />
            )}
            {type === 'income' && (
              <label className="field">
                <span>{t('Category')}</span>
                <select
                  name="category"
                  defaultValue={
                    ['Salary', 'Freelance', 'Gift', 'Other'].includes(initial.category)
                      ? initial.category
                      : 'Salary'
                  }
                >
                  {['Salary', 'Freelance', 'Gift', 'Other'].map((category) => (
                    <option key={category} value={category}>
                      {workspaceText(language)(category)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {['item', 'subscription'].includes(type) && (
              <label className="field">
                <span>{t('Category')}</span>
                <select name="category" defaultValue={initial.category || 'Other'}>
                  {categoryOptions.map((c) => (
                    <option key={c} value={c}>
                      {t(c)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {type === 'budget' && (
              <label className="field">
                <span>{workspaceText(language)('Budget category')}</span>
                <select name="category" defaultValue="">
                  <option value="">{workspaceText(language)('All categories')}</option>
                  {[...new Set([...moneyCategories, ...categoriesUsed])].map((category) => (
                    <option key={category} value={category}>
                      {workspaceText(language)(category)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {type === 'budget' && (
              <div className="field-pair">
                <Field
                  language={language}
                  label={t('Start date')}
                  name="start"
                  type="date"
                  defaultValue={initial.start || current}
                  required
                />
                <Field
                  language={language}
                  label={t('End date')}
                  name="end"
                  type="date"
                  min={initial.start || current}
                  defaultValue={initial.end || current}
                  required
                />
              </div>
            )}
            {type === 'subscription' && (
              <div className="field-pair">
                <label className="field">
                  <span>{t('Renewal cycle')}</span>
                  <select name="cycle">
                    <option value="monthly">{t('Monthly')}</option>
                    <option value="weekly">{t('Weekly')}</option>
                    <option value="yearly">{t('Yearly')}</option>
                  </select>
                </label>
                <Field
                  language={language}
                  label="Next renewal"
                  name="renewal"
                  type="date"
                  defaultValue={initial.renewal || current}
                  required
                />
              </div>
            )}
            {type === 'task' && (
              <>
                <details>
                  <summary>{t('More options: time, repeat, subtasks and reminders')}</summary>
                  <Field
                    label={t('Time estimate (minutes)')}
                    name="estimate_minutes"
                    type="number"
                    min="0"
                    max="1440"
                    step="1"
                    defaultValue="0"
                  />
                  <HelpNote language={language}>
                    {help(
                      'For example: 15 for a quick task, 60 for one hour. 0 means unestimated.'
                    )}
                  </HelpNote>
                  <TaskCategoryField
                    language={language}
                    categories={taskCategories}
                    value={initial.category || 'Personal'}
                  />
                  <div className="field-pair">
                    <Field
                      label={t('Start time (optional)')}
                      name="scheduled_time"
                      type="time"
                      defaultValue={initial.scheduled_time || ''}
                    />
                    <label className="field">
                      <span>{t('Priority')}</span>
                      <select name="priority" defaultValue="medium">
                        <option value="low">{t('Low')}</option>
                        <option value="medium">{t('Medium')}</option>
                        <option value="high">{t('High')}</option>
                      </select>
                    </label>
                  </div>
                  <label className="field">
                    <span>{t('Repeat')}</span>
                    <select name="recurrence" defaultValue="none">
                      <option value="none">{t('Does not repeat')}</option>
                      <option value="daily">{t('Every day')}</option>
                      <option value="weekly">{t('Every week')}</option>
                    </select>
                  </label>
                  <label className="field">
                    <span>{t('Subtasks (optional, one per line)')}</span>
                    <textarea
                      name="subtasks"
                      rows={3}
                      maxLength={4800}
                      placeholder={t('Research ideas\nMake a first draft\nReview and finish')}
                    />
                  </label>
                  <HelpNote language={language}>
                    {help(
                      'Up to 30 small steps. Repeating tasks get a fresh checklist after completion.'
                    )}
                  </HelpNote>
                  <Field
                    language={language}
                    label={t('Email reminder date (optional)')}
                    name="reminder"
                    type="date"
                  />
                  <HelpNote language={language}>
                    {help(
                      'Requires your email and SMTP setup. Reminders are sent on the selected day.'
                    )}
                  </HelpNote>
                </details>
              </>
            )}
            {type === 'withdrawal' ? (
              <label className="field">
                <span>{t('Reason (required)')}</span>
                <textarea name="note" required maxLength={2000} rows={3} />
              </label>
            ) : (
              (financial || type === 'task') && (
                <details className="entry-extra">
                  <summary>{t('Notes (optional)')}</summary>
                  <label className="field">
                    <span>{t('Notes (optional)')}</span>
                    <textarea name="note" maxLength={2000} rows={3} />
                  </label>
                </details>
              )
            )}
            {type === 'withdrawal' && (
              <HelpNote language={language}>
                {help(
                  'Savings are checked in the selected currency. This moves money to spending; log the purchase separately.'
                )}
              </HelpNote>
            )}
          </>
        )}
        {payment && (
          <p className="info-note" role="status">
            {t(
              'This currency does not have enough spending money. The original amount will stay on the expense.'
            )}{' '}
            <bdi>{`1 USD = ${payment.rate.toLocaleString(language === 'ar' ? 'ar-LB' : 'en-US', { maximumFractionDigits: 6 })} ${payment.currency}`}</bdi>
          </p>
        )}
        {error && (
          <div className="error" role="alert">
            {t(error)}
          </div>
        )}
        <div className="modal-footer">
          <button type="button" className="secondary" onClick={close} disabled={busy}>
            {t('Cancel')}
          </button>
          {payment ? (
            <button
              type="button"
              className="primary"
              disabled={busy}
              onClick={(event) => {
                confirmPayment.current = true;
                try {
                  event.currentTarget.form.requestSubmit();
                } finally {
                  confirmPayment.current = false;
                }
              }}
            >
              {t('Pay from USD')} · <bdi>{formatMoney(payment.debit)}</bdi>
            </button>
          ) : (
            <button className="primary" disabled={busy}>
              {t(
                busy
                  ? 'Saving…'
                  : type === 'renew'
                    ? 'Record payment'
                    : 'Save ' +
                      (financial ? 'transaction' : type === 'taskCategory' ? 'category' : type)
              )}
              <Check size={15} />
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}
