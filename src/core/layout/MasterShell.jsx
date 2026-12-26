import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import supabase from '../config/supabaseClient';
import { fetchNotifications } from '../../Systems/checklist-delegation/redux/slice/notificationSlice';
import {
  LayoutDashboard,
  ShoppingBag,
  Scissors,
  Database,
  Sparkles,
  PackageCheck,
  UserCheck,
  Users,
  Clock,
  CheckSquare,
  ClipboardList,
  ShieldCheck,
  CheckCircle2,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  Menu,
  X,
  ChevronDown,
  ChevronRight,
  Calendar as CalendarIcon,
  CalendarCheck,
  BookmarkCheck,
  Settings,
  Zap,
  Bell,
  Video,
  ClipboardCheck,
  BadgeCheck,
  Shirt,
  Ruler,
  Package,
  Truck,
  Layers,
  FileText,
  FileSpreadsheet,
  LayoutGrid,
  Home,
  Search,
  ArrowLeft,
  Paperclip
} from 'lucide-react';
import { useUnifiedAuth } from '../auth/UnifiedAuthContext';
import ThemeSwitcher from '../components/ThemeSwitcher';
import { canUserAccessChecklistPage, canUserAccessPage, canUserAccessStage, canUserAccessPurchasePage } from '../../Systems/order-to-delivery/utils/userAuthService';
import { STAGES } from '../../Systems/order-to-delivery/types/stages';
import { fetchOrders } from '../../Systems/order-to-delivery/utils/orderService';
import { useChecklistDelegationPendingCounts } from '../../Systems/checklist-delegation/hooks/usePendingCounts';
import { usePurchasePendingCounts } from '../../Systems/purchase/hooks/usePurchasePendingCounts';

// Mark Master System as active so embedded layouts (AdminLayout, UserLayout, OrderToDeliveryApp)
// know to defer sidebar and header rendering to this persistent shell.

const STAGE_ICONS = {
  material_check: PackageCheck,
  embroidery_marking_cutting: Scissors,
  embroidery_sample_approval: BadgeCheck,
  full_embroidery: Sparkles,
  final_cutting_karigar_allotment: UserCheck,
  stitching_completed: Shirt,
  first_qc_alterations_cleared: Ruler,
  finishing_final_qc_passed: ShieldCheck,
  trial_packing_pickup: Package,
  alteration: Scissors,
  final_trial_delivered_return: Truck,
};

if (typeof window !== 'undefined') {
  window.__IS_MASTER_SYSTEM__ = true;
}

export default function MasterShell({ children }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated, logout } = useUnifiedAuth();
  // System detection
  const isProfile = location.pathname === '/profile';
  const isDashboard = location.pathname === '/dashboard' || location.pathname === '/';
  const isPc = location.pathname.startsWith('/pc');
  const isKarigarReport = location.pathname.startsWith('/karigar-report');
  const isOrderFlow = location.pathname.startsWith('/order-to-delivery') && !isPc && !isKarigarReport;
  const isChecklist = location.pathname.startsWith('/checklist') && !isPc && !isKarigarReport;
  const isPurchaseActive = location.pathname.startsWith('/purchase');
  const isWhatsAppActive = location.pathname.startsWith('/whatsapp');
  const isHrActive = location.pathname.startsWith('/hr');

  // 1. Order Flow Main Dropdown state
  const [orderFlowOpen, setOrderFlowOpen] = useState(() => {
    if (typeof window === 'undefined') return false;
    const p = window.location.pathname;
    return p.startsWith('/order-to-delivery');
  });

  // 2. Checklist Main Dropdown state
  const [checklistOpen, setChecklistOpen] = useState(() => {
    if (typeof window === 'undefined') return false;
    const p = window.location.pathname;
    return p.startsWith('/checklist');
  });

  // 3. Purchase Main Dropdown state
  const [purchaseOpen, setPurchaseOpen] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.location.pathname.startsWith('/purchase');
  });

  // 4. WhatsApp Main Dropdown state
  const [waUnreadCount, setWaUnreadCount] = useState(0);
  const [waPopupMsg, setWaPopupMsg] = useState(null);
  const lastWaIdRef = useRef(null);
  useEffect(() => {
    let active = true;
    const fetchWaUnread = async () => {
      try {
        const [{ data: unreadRows }, { data: latestRows }] = await Promise.all([
          supabase
            .from('whatsapp_logs')
            .select('id')
            .eq('direction', 'inbound')
            .or('is_read.is.null,is_read.eq.false'),
          supabase
            .from('whatsapp_logs')
            .select('id, recipient_name, phone_number, message_content, created_at')
            .eq('direction', 'inbound')
            .order('id', { ascending: false })
            .limit(1)
        ]);
        if (!active) return;
        if (Array.isArray(unreadRows)) setWaUnreadCount(unreadRows.length);
        const latest = latestRows?.[0];
        if (latest?.id) {
          if (lastWaIdRef.current !== null && latest.id > lastWaIdRef.current) {
            setWaPopupMsg(latest);
            try {
              const ctx = new (window.AudioContext || window.webkitAudioContext)();
              const playTone = (freq, start, dur) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
                gain.gain.setValueAtTime(0.18, ctx.currentTime + start);
                gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + dur);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(ctx.currentTime + start);
                osc.stop(ctx.currentTime + start + dur);
              };
              playTone(880, 0, 0.12);
              playTone(1174.66, 0.12, 0.18);
            } catch {
              // ignore autoplay restriction
            }
          }
          lastWaIdRef.current = latest.id;
        }
      } catch {
        // ignore
      }
    };
    fetchWaUnread();
    if (!isWhatsAppActive) return () => { active = false; };
    const timer = setInterval(fetchWaUnread, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [location.pathname]);

  const [whatsappOpen, setWhatsappOpen] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.location.pathname.startsWith('/whatsapp');
  });

  const [hrOpen, setHrOpen] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.location.pathname.startsWith('/hr');
  });

  const [hrBadges, setHrBadges] = useState({});

  useEffect(() => {
    let active = true;
    const fetchHrBadges = async () => {
      try {
        const [
          { data: indents },
          { data: enquiries },
          { data: calls },
          { data: joinings },
          { data: afterJoin },
          { data: leavings },
          { data: afterLeave },
          { data: leaves },
        ] = await Promise.all([
          supabase.from('hr_indents').select('indent_number, status, actual_2'),
          supabase.from('hr_enquiries').select('candidate_enquiry_no'),
          supabase.from('hr_call_tracker').select('candidate_enquiry_no, status'),
          supabase.from('hr_joinings').select('joining_id, candidate_enquiry_no, status'),
          supabase.from('hr_after_joining_work').select('joining_id, status'),
          supabase.from('hr_leavings').select('joining_id'),
          supabase.from('hr_after_leaving_work').select('joining_id'),
          supabase.from('hr_leave_requests').select('id, status').eq('status', 'Pending'),
        ]);

        if (!active) return;

        const trackedSet = new Set((calls || []).map((c) => c.candidate_enquiry_no).filter(Boolean));
        const joinedEnqSet = new Set((joinings || []).map((j) => j.candidate_enquiry_no).filter(Boolean));
        const afterJoinSet = new Set((afterJoin || []).map((a) => a.joining_id).filter(Boolean));
        const afterLeaveSet = new Set((afterLeave || []).map((a) => a.joining_id).filter(Boolean));

        setHrBadges({
          '/hr/find-enquiry': (indents || []).filter((i) => i.status === 'NeedMore' && !i.actual_2).length,
          '/hr/call-tracker': (enquiries || []).filter((e) => !trackedSet.has(e.candidate_enquiry_no)).length,
          '/hr/joining': (calls || []).filter((c) => c.status === 'Joining' && !joinedEnqSet.has(c.candidate_enquiry_no)).length,
          '/hr/after-joining-work': (joinings || []).filter((j) => j.status !== 'Left' && !afterJoinSet.has(j.joining_id)).length,
          '/hr/leaving': (afterJoin || []).filter((a) => a.status !== 'Left').length,
          '/hr/after-leaving-work': (leavings || []).filter((l) => !afterLeaveSet.has(l.joining_id)).length,
          '/hr/leave-management': (leaves || []).length,
        });
      } catch {
        // ignore badge fetch errors
      }
    };

    fetchHrBadges();
    return () => {
      active = false;
    };
  }, [location.pathname]);

  const hrSubpages = [
    { label: 'Dashboard', href: '/hr', icon: LayoutDashboard },
    { label: 'Indent', href: '/hr/indent', icon: FileText },
    { label: 'Find Enquiry', href: '/hr/find-enquiry', icon: ClipboardList, badge: hrBadges['/hr/find-enquiry'] },
    { label: 'Call Tracker', href: '/hr/call-tracker', icon: ClipboardCheck, badge: hrBadges['/hr/call-tracker'] },
    { label: 'Joining', href: '/hr/joining', icon: UserCheck, badge: hrBadges['/hr/joining'] },
    { label: 'After Joining Work', href: '/hr/after-joining-work', icon: CheckSquare, badge: hrBadges['/hr/after-joining-work'] },
    { label: 'Leaving', href: '/hr/leaving', icon: LogOut, badge: hrBadges['/hr/leaving'] },
    { label: 'After Leaving Work', href: '/hr/after-leaving-work', icon: CheckCircle2, badge: hrBadges['/hr/after-leaving-work'] },
    { label: 'Employee', href: '/hr/employee', icon: Users },
    { label: 'Leave Management', href: '/hr/leave-management', icon: CalendarCheck, badge: hrBadges['/hr/leave-management'] },
    { label: 'Attendance (Monthly)', href: '/hr/attendance', icon: CalendarIcon },
    { label: 'Payroll', href: '/hr/payroll', icon: BadgeCheck },
    { label: 'MIS Report', href: '/hr/misreport', icon: Layers },
  ];

  const whatsappSubpages = [
    { label: 'Chat Inbox', href: '/whatsapp/chat-inbox', icon: FileText, badge: waUnreadCount > 0 ? waUnreadCount : null },
    { label: 'Broadcast', href: '/whatsapp/broadcast', icon: Layers },
    { label: 'Sent', href: '/whatsapp/sent', icon: CheckCircle2 },
    { label: 'Contacts', href: '/whatsapp/contacts', icon: UserCheck },
  ];

  const pendingCounts = useChecklistDelegationPendingCounts(
    60000,
    isAuthenticated && (isChecklist || checklistOpen)
  );
  const purchasePendingCounts = usePurchasePendingCounts(
    isAuthenticated && (isPurchaseActive || purchaseOpen)
  );

  // Desktop sidebar collapsed state (persisted)
  const [isCollapsed, setIsCollapsed] = useState(() => {
    try {
      return localStorage.getItem('sidebar-collapsed') === 'true';
    } catch {
      return false;
    }
  });

  // Mobile drawer & front-screen module switcher state
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [moduleSwitcherOpen, setModuleSwitcherOpen] = useState(false);
  const [moduleSwitcherTarget, setModuleSwitcherTarget] = useState(null);
  const [moduleSearch, setModuleSearch] = useState('');
  const mainRef = useRef(null);

  const purchaseSubpages = [
    { label: 'Dashboard', href: '/purchase/dashboard', icon: LayoutDashboard },
    { label: 'Indent', href: '/purchase/indent', icon: ClipboardList }, // except indent page as requested
    { label: 'Approval', href: '/purchase/approval', icon: CheckCircle2, badge: purchasePendingCounts.approval },
    { label: 'Vendor Selection', href: '/purchase/vendor-selection', icon: UserCheck, badge: purchasePendingCounts.vendorSelection },
    { label: 'Three Party Approval', href: '/purchase/3-party-approval', icon: ShieldCheck, badge: purchasePendingCounts.threeParty },
    { label: 'PO', href: '/purchase/po', icon: FileText, badge: purchasePendingCounts.po },
    { label: 'Delivery', href: '/purchase/vendor-follow-up', icon: BadgeCheck, badge: purchasePendingCounts.vendorFollowUp },
    { label: 'Receiving', href: '/purchase/receiving', icon: Package, badge: purchasePendingCounts.receiving },
    { label: 'Quality Check', href: '/purchase/quality-check', icon: ClipboardCheck, badge: purchasePendingCounts.qualityCheck },
    { label: 'Return', href: '/purchase/return', icon: Truck, badge: purchasePendingCounts.return }
  ].filter((sub) => canUserAccessPurchasePage(user, sub.href));
  const showPurchase = purchaseSubpages.length > 0;

  // Holiday submenu toggle state
  const [holidayOpen, setHolidayOpen] = useState(() => {
    if (typeof window === 'undefined') return false;
    const p = window.location.pathname;
    return p.includes('holiday') || p.includes('working-day');
  });

  // URL View & Stage parameters
  const otdSegs = location.pathname.split('/').filter(Boolean); // ['order-to-delivery', view, stageId]
  const currentViewParam = location.pathname.startsWith('/order-to-delivery') ? (otdSegs[1] || 'orders') : '';
  const currentStageParam = otdSegs[1] === 'stages' ? otdSegs[2] || null : null;

  // Active helpers
  const isDashboardActive = isDashboard;
  const isPcActive = isPc;
  const isKarigarReportActive = isKarigarReport;
  const isOrderFlowActive = isOrderFlow && currentViewParam !== 'settings';
  const isChecklistActive = isChecklist;
  const isMasterSettingActive = location.pathname === '/settings' || (isOrderFlow && currentViewParam === 'settings');

  // Keep dropdown open for the active module on mount or manual route changes, but do not force-close the other module
  useEffect(() => {
    if (isOrderFlow && currentViewParam !== 'settings') {
      setOrderFlowOpen(true);
    } else if (isChecklist) {
      setChecklistOpen(true);
      if (location.pathname.includes('holiday') || location.pathname.includes('working-day')) {
        setHolidayOpen(true);
      }
    }
  }, [isOrderFlow, isChecklist, currentViewParam, location.pathname]);

  const toggleSidebar = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('sidebar-collapsed', next ? 'true' : 'false');
      } catch { }
      return next;
    });
  };

  // Close mobile drawer & switcher on route change
  useEffect(() => {
    setIsMobileOpen(false);
    setModuleSwitcherOpen(false);
    setModuleSearch('');
  }, [location.pathname, location.search]);

  // Automatically label table cells inside <main> so any table turns cleanly into Mobile Cards (< md)
  useEffect(() => {
    const mainEl = mainRef.current;
    if (!mainEl) return;

    let rafId = null;
    const labelTables = () => {
      rafId = null;
      const tables = mainEl.querySelectorAll('table');
      tables.forEach((table) => {
        if (table.classList.contains('keep-table') || table.closest('.printable-paper')) return;
        const headerRow = table.querySelector('thead tr:last-child');
        const ths = headerRow ? Array.from(headerRow.children) : [];
        const headers = ths.map((th) =>
          (th.textContent || '').replace(/[↑↓▲▼⚡]/g, '').replace(/\s+/g, ' ').trim()
        );

        const rows = table.querySelectorAll('tbody > tr');
        rows.forEach((tr) => {
          const cells = Array.from(tr.children).filter((el) => el.tagName === 'TD');
          let markedFirstCol = false;
          cells.forEach((td, idx) => {
            const colSpan = Number(td.getAttribute('colspan') || 1);
            if (colSpan > 1 && cells.length === 1) {
              if (td.getAttribute('data-full-row') !== 'true') td.setAttribute('data-full-row', 'true');
              if (td.hasAttribute('data-label')) td.removeAttribute('data-label');
              if (td.hasAttribute('data-first-col')) td.removeAttribute('data-first-col');
              return;
            }
            if (td.hasAttribute('data-full-row')) td.removeAttribute('data-full-row');

            const label = headers[idx] ?? '';
            const hasOnlyCheckbox =
              td.querySelectorAll('input[type="checkbox"]').length === 1 &&
              (td.textContent || '').trim() === '' &&
              td.querySelectorAll('button, select, textarea, a').length === 0;

            const finalLabel = hasOnlyCheckbox && !label ? 'Select' : label;
            if (td.getAttribute('data-label') !== finalLabel) {
              td.setAttribute('data-label', finalLabel);
            }

            if (hasOnlyCheckbox) {
              if (td.getAttribute('data-check-cell') !== 'true') td.setAttribute('data-check-cell', 'true');
            } else if (td.hasAttribute('data-check-cell')) {
              td.removeAttribute('data-check-cell');
            }

            const lowerLabel = label.toLowerCase();
            const isAction =
              lowerLabel.includes('action') ||
              lowerLabel === 'download' ||
              lowerLabel === 'print' ||
              td.querySelectorAll('button').length >= 2;
            if (isAction) {
              if (td.getAttribute('data-action-cell') !== 'true') td.setAttribute('data-action-cell', 'true');
            } else if (td.hasAttribute('data-action-cell')) {
              td.removeAttribute('data-action-cell');
            }

            const hasEditable = Boolean(
              td.querySelector('select, textarea, input:not([type="checkbox"]):not([type="radio"])')
            );
            if (hasEditable && !hasOnlyCheckbox) {
              if (td.getAttribute('data-input-cell') !== 'true') td.setAttribute('data-input-cell', 'true');
            } else if (td.hasAttribute('data-input-cell')) {
              td.removeAttribute('data-input-cell');
            }

            if (!markedFirstCol && !hasOnlyCheckbox && !isAction && !hasEditable) {
              markedFirstCol = true;
              if (td.getAttribute('data-first-col') !== 'true') td.setAttribute('data-first-col', 'true');
            } else if (td.hasAttribute('data-first-col')) {
              td.removeAttribute('data-first-col');
            }
          });
        });
      });
    };

    labelTables();
    const observer = new MutationObserver(() => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(labelTables);
    });
    observer.observe(mainEl, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [location.pathname, isAuthenticated]);

  // Read orders for dynamic badge counts (only when OTD is active or expanded)
  const [orders, setOrders] = useState([]);
  useEffect(() => {
    if (!isAuthenticated || (!isOrderFlow && !orderFlowOpen)) return;
    let cancelled = false;
    fetchOrders()
      .then((o) => { if (!cancelled) setOrders(o); })
      .catch(() => { if (!cancelled) setOrders([]); });
    return () => { cancelled = true; };
  }, [isAuthenticated, isOrderFlow, orderFlowOpen, location.pathname]);

  const activeOrdersCount = useMemo(() => {
    return orders.filter((o) => (o.currentStageIndex ?? 0) < 9).length;
  }, [orders]);

  // User display metadata & permissions
  const username = user?.name || localStorage.getItem('user-name') || localStorage.getItem('user_name') || 'Admin';
  const role = (user?.role || localStorage.getItem('role') || 'Admin').toUpperCase();

  // Header avatar photo (set from the Profile page; cached in localStorage)
  const [avatarUrl, setAvatarUrl] = useState(() => {
    try { return localStorage.getItem('profile_image') || null; } catch { return null; }
  });
  useEffect(() => {
    const sync = () => {
      try { setAvatarUrl(localStorage.getItem('profile_image') || null); } catch { /* ignore */ }
    };
    window.addEventListener('profile-image-changed', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('profile-image-changed', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  // Notifications unread count for header bell
  const dispatch = useDispatch();
  const notifications = useSelector((s) => s.notifications?.list) || [];
  const notificationsLoaded = useSelector((s) => !!s.notifications?.loaded);
  // Read/unread is only known after a fetch completed, so don't show a count before that
  const unreadCount = notificationsLoaded ? notifications.filter((n) => !n.isRead).length : 0;

  // Runs on page load/refresh only (not on route change). The thunk itself skips
  // the call if the last fetch was less than 1 minute ago.
  // Browsers don't tell JS about a hard refresh, so flag it on the keypress
  // (Ctrl/Cmd+Shift+R, Ctrl+F5) and force a refetch on the next load.
  useEffect(() => {
    const onKeyDown = (e) => {
      const key = e.key.toLowerCase();
      const hard = ((e.ctrlKey || e.metaKey) && e.shiftKey && key === 'r') || (e.ctrlKey && key === 'f5');
      if (hard) {
        try { sessionStorage.setItem('notif-hard-refresh', '1'); } catch { /* ignore */ }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !user?.id) return;
    let force = false;
    try {
      force = sessionStorage.getItem('notif-hard-refresh') === '1';
      if (force) sessionStorage.removeItem('notif-hard-refresh');
    } catch { /* ignore */ }
    dispatch(fetchNotifications({ role: role.toLowerCase(), userId: String(user.id), force }));
  }, [dispatch, isAuthenticated, user?.id, role]);

  // Total pending items for Checklist badge
  const totalChecklistPending = (pendingCounts.taskPending || 0) + (pendingCounts.delegationPending || 0) + (pendingCounts.adminApprovalPending || 0);

  // Exact Checklist Subpages matching user-uploaded screenshot
  const checklistSubpages = useMemo(() => {
    const all = [
      { label: 'Dashboard', href: '/checklist/admin', icon: Database },
      { label: 'Quick Task', href: '/checklist/quick-task', icon: Zap },
      { label: 'Assign Task', href: '/checklist/assign-task', icon: CheckSquare },
      {
        label: 'Delegation',
        href: '/checklist/delegation',
        icon: ClipboardList,
        badge: pendingCounts.delegationPending > 0 ? pendingCounts.delegationPending : null,
      },
      {
        label: 'Task',
        href: '/checklist/task',
        icon: CalendarCheck,
        badge: pendingCounts.taskPending > 0 ? pendingCounts.taskPending : null,
      },
      { label: 'Calendar', href: '/checklist/calendar', icon: CalendarIcon },
      {
        label: 'Holiday',
        icon: CalendarIcon,
        isSubmenu: true,
        subItems: [
          { label: 'Holiday List', href: '/checklist/holiday-list', icon: BookmarkCheck },
          { label: 'Working Day Calendar', href: '/checklist/working-day-calendar', icon: CalendarCheck }
        ]
      },
      {
        label: 'Admin Approval',
        href: '/checklist/admin-approval',
        icon: BookmarkCheck,
        badge: pendingCounts.adminApprovalPending > 0 ? pendingCounts.adminApprovalPending : null,
      },
      { label: 'Training Video', href: '/checklist/training-video', icon: Video },
    ];
    // Hide pages this user has not been granted in Master Hub > Users & RBAC
    return all
      .map((item) =>
        item.subItems
          ? { ...item, subItems: item.subItems.filter((s) => canUserAccessChecklistPage(user, s.href)) }
          : item
      )
      .filter((item) =>
        item.subItems ? item.subItems.length > 0 : canUserAccessChecklistPage(user, item.href)
      );
  }, [pendingCounts, user]);

  // Order Flow pages this user may see (admins see everything)
  const canDash = canUserAccessPage(user, 'dashboard');
  const canOrders = canUserAccessPage(user, 'orders');
  const canDesignSheet = canUserAccessPage(user, 'design-sheet');
  const canPc = canUserAccessPage(user, 'pc');
  const canKarigarReport = canUserAccessPage(user, 'karigar-report');
  const canSettings = canUserAccessPage(user, 'settings');
  const permittedStages = STAGES.filter((s) => canUserAccessStage(user, s.id));
  const showOrderFlow = canDash || canOrders || canDesignSheet || permittedStages.length > 0;
  const showChecklist = checklistSubpages.length > 0;

  // Structured modules list for Mobile Front-Screen Switcher
  const mobileModules = useMemo(() => {
    const list = [];
    if (canDash) {
      list.push({
        id: 'dashboard',
        label: 'Dashboard',
        shortLabel: 'Home',
        desc: 'Executive summary',
        icon: LayoutDashboard,
        href: '/dashboard',
        active: isDashboardActive,
        badge: null,
        subPages: [],
      });
    }
    if (showChecklist) {
      const flatChecklist = checklistSubpages.flatMap((sub) =>
        sub.isSubmenu
          ? sub.subItems.map((c) => ({ ...c, icon: c.icon || sub.icon }))
          : [sub]
      );
      list.push({
        id: 'checklist',
        label: 'Checklist & Delegation',
        shortLabel: 'Checklist',
        desc: 'Tasks, delegation & approval',
        icon: ClipboardCheck,
        href: flatChecklist[0]?.href || '/checklist/admin',
        active: isChecklistActive,
        badge: totalChecklistPending > 0 ? totalChecklistPending : null,
        subPages: flatChecklist,
      });
    }
    if (canPc) {
      list.push({
        id: 'pc',
        label: 'PC Control',
        shortLabel: 'PC',
        desc: 'Production timeline',
        icon: Layers,
        href: '/pc',
        active: isPcActive,
        badge: null,
        subPages: [],
      });
    }
    if (canKarigarReport) {
      list.push({
        id: 'karigar',
        label: 'Karigar Report',
        shortLabel: 'Karigar',
        desc: 'Worker operation log',
        icon: FileSpreadsheet,
        href: '/karigar-report',
        active: isKarigarReportActive,
        badge: null,
        subPages: [],
      });
    }
    if (showOrderFlow) {
      const otdPages = [];
      if (canDash) otdPages.push({ label: 'Dashboard', href: '/order-to-delivery/dashboard', icon: LayoutDashboard });
      if (canOrders) otdPages.push({ label: 'All Orders', href: '/order-to-delivery/orders', icon: ShoppingBag });
      if (canDesignSheet) {
        const dsCount = orders.filter((o) => !o.designSheet || o.designSheet.status !== 'Completed').length;
        otdPages.push({
          label: 'Design Sheet',
          href: '/order-to-delivery/design-sheet',
          icon: FileText,
          badge: dsCount > 0 ? dsCount : null,
        });
      }
      permittedStages.forEach((stage) => {
        if (stage.id === 'embroidery_marking_cutting') {
          const markingCnt = orders.filter(
            (o) => o.currentStageIndex <= 1 && String(o.embroidery || '').trim().toLowerCase() === 'no'
          ).length;
          const cuttingCnt = orders.filter(
            (o) => o.currentStageIndex <= 1 && String(o.embroidery || 'Yes').trim().toLowerCase() === 'yes'
          ).length;
          otdPages.push({
            label: 'Marking',
            href: '/order-to-delivery/stages/marking',
            icon: STAGE_ICONS[stage.id] || Sparkles,
            badge: markingCnt > 0 ? markingCnt : null,
          });
          otdPages.push({
            label: 'Cutting',
            href: '/order-to-delivery/stages/cutting',
            icon: STAGE_ICONS[stage.id] || Sparkles,
            badge: cuttingCnt > 0 ? cuttingCnt : null,
          });
        } else {
          const cnt = orders.filter((o) => o.currentStageId === stage.id).length;
          otdPages.push({
            label: stage.name,
            href: `/order-to-delivery/stages/${stage.id}`,
            icon: STAGE_ICONS[stage.id] || Sparkles,
            badge: cnt > 0 ? cnt : null,
          });
        }
      });
      list.push({
        id: 'otd',
        label: 'Order to Delivery',
        shortLabel: 'Orders',
        desc: 'All orders & 10 stages',
        icon: Scissors,
        href: '/order-to-delivery/orders',
        active: isOrderFlowActive,
        badge: activeOrdersCount > 0 ? activeOrdersCount : null,
        subPages: otdPages,
      });
    }
    if (showPurchase) {
      list.push({
        id: 'purchase',
        label: 'Purchase',
        shortLabel: 'Purchase',
        desc: 'Indent, approval & PO',
        icon: ShoppingBag,
        href: purchaseSubpages[0]?.href || '/purchase/dashboard',
        active: isPurchaseActive,
        badge: purchasePendingCounts.totalPending > 0 ? purchasePendingCounts.totalPending : null,
        subPages: purchaseSubpages,
      });
    }
    list.push({
      id: 'whatsapp',
      label: 'WhatsApp',
      shortLabel: 'WhatsApp',
      desc: 'Chat inbox & broadcasts',
      icon: Zap,
      href: '/whatsapp/chat-inbox',
      active: isWhatsAppActive,
      badge: waUnreadCount > 0 ? waUnreadCount : null,
      subPages: whatsappSubpages,
    });
    list.push({
      id: 'hr',
      label: 'HR System',
      shortLabel: 'HR',
      desc: 'Staff, attendance & payroll',
      icon: Users,
      href: '/hr',
      active: isHrActive,
      badge: null,
      subPages: hrSubpages,
    });
    if (canSettings) {
      list.push({
        id: 'settings',
        label: 'Settings',
        shortLabel: 'Settings',
        desc: 'Users & configuration',
        icon: Settings,
        href: '/settings',
        active: isMasterSettingActive,
        badge: null,
        subPages: [],
      });
    }
    return list;
  }, [
    canDash,
    showChecklist,
    checklistSubpages,
    totalChecklistPending,
    canPc,
    canKarigarReport,
    showOrderFlow,
    canOrders,
    canDesignSheet,
    permittedStages,
    orders,
    activeOrdersCount,
    showPurchase,
    purchaseSubpages,
    purchasePendingCounts.totalPending,
    waUnreadCount,
    whatsappSubpages,
    hrSubpages,
    canSettings,
    isDashboardActive,
    isChecklistActive,
    isPcActive,
    isKarigarReportActive,
    isOrderFlowActive,
    isPurchaseActive,
    isWhatsAppActive,
    isHrActive,
    isMasterSettingActive,
  ]);

  const activeMobileModule = useMemo(
    () => mobileModules.find((m) => m.active) || mobileModules[0] || null,
    [mobileModules]
  );

  const openModuleSwitcher = (targetModuleId = null) => {
    setModuleSearch('');
    setModuleSwitcherTarget(targetModuleId);
    setModuleSwitcherOpen(true);
  };

  // Current page title computation for header breadcrumb
  const pageTitle = useMemo(() => {
    if (isProfile) return 'My Profile';
    if (location.pathname === '/settings') return 'Settings';
    if (isOrderFlow) {
      if (currentViewParam === 'dashboard') return 'Dashboard';
      if (currentViewParam === 'stages') {
        const stage = STAGES.find((s) => s.id === currentStageParam);
        return stage ? stage.name : 'Production Stages';
      }
      if (currentViewParam === 'settings') return 'Settings';
      return 'All Orders';
    }

    const path = location.pathname;
    if (path.startsWith('/whatsapp/chat-inbox')) return 'Chat Inbox';
    if (path.startsWith('/whatsapp/broadcast')) return 'Broadcast';
    if (path.startsWith('/whatsapp/templates')) return 'Templates';
    if (path.startsWith('/whatsapp/sent')) return 'Sent Messages';
    if (path.startsWith('/whatsapp/contacts')) return 'Contacts';
    if (path.startsWith('/whatsapp/webhooks')) return 'Webhooks';
    if (path.startsWith('/whatsapp')) return 'WhatsApp';
    if (path.startsWith('/pc')) return 'Production Control (PC)';
    if (path.startsWith('/karigar-report')) return 'Karigar Report';
    if (path.includes('bulk-import')) return 'Bulk Import';
    if (path.includes('assign-task') || path.includes('/checklist/checklist') || path.includes('assign-delegation') || path.includes('maintenance') || path.includes('repair') || path.includes('ea-task')) return 'Assign Task';
    if (path.includes('quick-task')) return 'Quick Task';
    if (path.includes('delegation')) return 'Delegation';
    if (path.includes('holiday-list')) return 'Holiday List';
    if (path.includes('working-day-calendar')) return 'Working Day Calendar';
    if (path.includes('calendar')) return 'Calendar';
    if (path.includes('admin-approval')) return 'Admin Approval';
    if (path.includes('setting')) return 'Settings';
    if (path.includes('notifications')) return 'Notifications';
    if (path.includes('training-video')) return 'Training Video';
    if (path.includes('task')) return 'Task';
    return 'Dashboard';
  }, [isProfile, isOrderFlow, currentViewParam, currentStageParam, location.pathname]);

  // If not authenticated, render plain shell without header and sidebar
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen w-full flex flex-col bg-[#FAF6F0] text-stone-800 antialiased selection:bg-[#5B172E] selection:text-white">
        {children}
      </div>
    );
  }

  // Navigation handler
  const handleNavigate = (path) => {
    navigate(path);
    setIsMobileOpen(false);
  };

  return (
    <div className="h-[100dvh] w-full flex overflow-hidden bg-[#FAF6F0] text-stone-800 antialiased selection:bg-[#5B172E] selection:text-white">

      {/* =========================================================================
          1. PERSISTENT DESKTOP SIDEBAR (3 MAIN PAGES: ORDER FLOW, CHECKLIST, MASTER SETTING)
      ========================================================================= */}
      <aside
        className={`hidden lg:flex flex-col justify-between shrink-0 bg-[#FAF6F0] border-r border-[#E8DFD3] select-none transition-all duration-300 ${isCollapsed ? 'w-[72px]' : 'w-60'
          }`}
      >
        {/* Top: Brand Monogram Header */}
        <div className="flex flex-col shrink-0">
          <div className={`flex items-center border-b border-[#E8DFD3] bg-[#FAF6F0] ${isCollapsed ? 'h-16 justify-center px-2' : 'h-16 justify-between px-4'
            }`}>
            <button
              onClick={() => { handleNavigate('/dashboard'); setOrderFlowOpen(false); setChecklistOpen(false); }}
              className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
              title="Sainy Couture Atelier - Executive Dashboard"
            >
              <div className="w-10 h-10 rounded-full bg-[#5B172E] text-white flex items-center justify-center font-serif font-bold text-sm border-2 border-[#C5A059]/40 shadow-xs shrink-0 hover:scale-105 transition-transform overflow-hidden">
                <img src="/Logo.jpeg" alt="Sainy Garg" className="w-full h-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
              </div>
              {!isCollapsed && (
                <div className="flex flex-col min-w-0">
                  <span className="font-serif font-bold text-base text-[#431021] leading-tight truncate uppercase tracking-wider">
                    Sainy Couture
                  </span>
                  <span className="text-[10px] text-[#9B783E] uppercase font-bold tracking-widest leading-none mt-0.5">
                    Atelier & Task Suite
                  </span>
                </div>
              )}
            </button>

            {!isCollapsed && (
              <button
                onClick={toggleSidebar}
                className="p-1.5 rounded-lg text-stone-400 hover:text-[#5B172E] hover:bg-[#F3ECE2] transition-colors"
                title="Collapse Sidebar"
              >
                <PanelLeftClose className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        {/* Center: Scrollable Navigation Links */}
        <nav className="flex-1 overflow-y-auto p-2 space-y-2 [scrollbar-width:thin]">
          {isCollapsed ? (
            /* Icon-Only Rail Mode (Exactly 3 Main Icons) */
            <div className="flex flex-col items-center space-y-2.5">
              <button
                onClick={toggleSidebar}
                className="p-2 text-stone-400 hover:text-[#5B172E] hover:bg-white rounded-xl transition-colors mb-1"
                title="Expand Sidebar"
              >
                <PanelLeftOpen className="w-5 h-5" />
              </button>

              {/* 1. Dashboard Icon */}
              {canDash && (
                <button
                  onClick={() => { handleNavigate('/dashboard'); setChecklistOpen(false); setOrderFlowOpen(false); }}
                  className={`w-11 h-11 rounded-xl flex items-center justify-center transition-all relative ${isDashboardActive ? 'bg-[#5B172E] text-white shadow-xs' : 'text-stone-600 hover:bg-white hover:text-[#5B172E]'
                    }`}
                  title="Dashboard"
                >
                  <LayoutDashboard className="w-5 h-5" />
                </button>
              )}

              {/* 2. Checklist Icon (Second after Dashboard) */}
              {showChecklist && (
                <button
                  onClick={() => { handleNavigate('/checklist/admin'); setChecklistOpen(true); setOrderFlowOpen(false); }}
                  className={`w-11 h-11 rounded-xl flex items-center justify-center transition-all relative ${isChecklistActive ? 'bg-[#5B172E] text-white shadow-xs' : 'text-stone-600 hover:bg-white hover:text-[#5B172E]'
                    }`}
                  title="Checklist & Delegation"
                >
                  <ClipboardCheck className="w-5 h-5" />
                  {totalChecklistPending > 0 && (
                    <span className="absolute -top-1 -right-1 px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-[#E11D48] text-white">
                      {totalChecklistPending}
                    </span>
                  )}
                </button>
              )}

              {/* 3. PC Rail Icon */}
              {canPc && (
                <button
                  onClick={() => { handleNavigate('/pc'); setOrderFlowOpen(false); setChecklistOpen(false); }}
                  className={`w-11 h-11 rounded-xl flex items-center justify-center transition-all relative ${isPcActive ? 'bg-[#5B172E] text-white shadow-xs' : 'text-stone-600 hover:bg-white hover:text-[#5B172E]'
                    }`}
                  title="PC"
                >
                  <Layers className="w-5 h-5" />
                </button>
              )}

              {/* 3.5 Karigar Report Rail Icon (Placed after PC) */}
              {canKarigarReport && (
                <button
                  onClick={() => { handleNavigate('/karigar-report'); setOrderFlowOpen(false); setChecklistOpen(false); }}
                  className={`w-11 h-11 rounded-xl flex items-center justify-center transition-all relative ${isKarigarReportActive ? 'bg-[#5B172E] text-white shadow-xs' : 'text-stone-600 hover:bg-white hover:text-[#5B172E]'
                    }`}
                  title="Karigar Report"
                >
                  <FileSpreadsheet className="w-5 h-5" />
                </button>
              )}

              {/* 4. Order Flow Icon */}
              {showOrderFlow && (
                <button
                  onClick={() => handleNavigate('/order-to-delivery/orders')}
                  className={`w-11 h-11 rounded-xl flex items-center justify-center transition-all relative ${isOrderFlowActive ? 'bg-[#5B172E] text-white shadow-xs' : 'text-stone-600 hover:bg-white hover:text-[#5B172E]'
                    }`}
                  title="Order to Delivery"
                >
                  <Scissors className="w-5 h-5" />
                </button>
              )}

              {/* 5. Purchase Icon (Collapsed Rail) */}
              {showPurchase && (
                <button
                  onClick={() => handleNavigate(purchaseSubpages[0]?.href || '/purchase/dashboard')}
                  className={`w-11 h-11 rounded-xl flex items-center justify-center transition-all relative ${
                    isPurchaseActive ? 'bg-[#5B172E] text-white shadow-xs' : 'text-stone-600 hover:bg-white hover:text-[#5B172E]'
                  }`}
                  title="Purchase"
                >
                  <ShoppingBag className="w-5 h-5" />
                  {purchasePendingCounts.totalPending > 0 && (
                    <span className="absolute -top-1 -right-1 px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-[#E11D48] text-white">
                      {purchasePendingCounts.totalPending}
                    </span>
                  )}
                </button>
              )}

              {/* 3. Master Setting Icon */}
              {canSettings && (
                <button
                  onClick={() => { handleNavigate('/settings'); setOrderFlowOpen(false); setChecklistOpen(false); }}
                  className={`w-11 h-11 rounded-xl flex items-center justify-center transition-all relative ${isMasterSettingActive ? 'bg-[#5B172E] text-white shadow-xs' : 'text-stone-600 hover:bg-white hover:text-[#5B172E]'
                    }`}
                  title="Settings"
                >
                  <Settings className="w-5 h-5" />
                </button>
              )}
            </div>
          ) : (
            /* Full Expanded Navigation: Dashboard -> PC -> Checklist & Delegation -> OTD -> Settings */
            <div className="space-y-3">

              {/* =========================================================================
                  PAGE 1: MAIN DASHBOARD
              ========================================================================= */}
              {canDash && (
                <button
                  type="button"
                  onClick={() => handleNavigate('/dashboard')}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs transition-colors duration-150 cursor-pointer select-none ${isDashboardActive
                      ? 'bg-[#5B172E] text-white font-bold shadow-xs'
                      : 'text-stone-700 hover:bg-[#F3ECE2] hover:text-[#5B172E] font-medium'
                    }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className={`p-1.5 rounded-lg ${isDashboardActive ? 'bg-white/20 text-white shadow-2xs' : 'bg-white text-[#9B783E] border border-[#E8DFD3]'}`}>
                      <LayoutDashboard className="w-3.5 h-3.5 shrink-0" />
                    </div>
                    <span className="truncate font-semibold tracking-tight">Dashboard</span>
                  </div>
                </button>
              )}

              {/* =========================================================================
                  PAGE 2: CHECKLIST & DELEGATION (SECOND AFTER DASHBOARD)
              ========================================================================= */}
              {showChecklist && (
                <div className="flex flex-col">
                  <button
                    type="button"
                    onClick={() => setChecklistOpen((prev) => !prev)}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs transition-all text-left select-none cursor-pointer ${isChecklistActive
                        ? 'bg-[#F3ECE2] text-[#5B172E] font-bold border border-[#DECDB8] shadow-2xs'
                        : 'text-stone-700 hover:bg-[#F3ECE2] hover:text-[#5B172E] font-medium'
                      }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className={`p-1.5 rounded-lg ${isChecklistActive ? 'bg-[#5B172E] text-white shadow-2xs' : 'bg-white text-[#9B783E] border border-[#E8DFD3]'}`}>
                        <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
                      </div>
                      <span className="truncate font-semibold tracking-tight">Checklist & Delegation</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {totalChecklistPending > 0 && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full font-bold text-white bg-[#E11D48]">
                          {totalChecklistPending}
                        </span>
                      )}
                      <span className={`p-1 rounded-md transition-colors ${checklistOpen ? 'bg-black/5 text-stone-800' : 'text-stone-400'}`}>
                        {checklistOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                      </span>
                    </div>
                  </button>

                  {/* Checklist Subpages Dropdown */}
                  {checklistOpen && (
                    <div className="mt-1.5 ml-3 pl-2.5 border-l-2 border-[#DECDB8] space-y-1 py-0.5">
                      {checklistSubpages.map((sub) => {
                        const SubIcon = sub.icon;

                        // Expandable Holiday Submenu
                        if (sub.isSubmenu) {
                          const isAnyChildActive = sub.subItems.some((item) => location.pathname === item.href);
                          return (
                            <div key={sub.label} className="flex flex-col">
                              <button
                                type="button"
                                onClick={() => setHolidayOpen(!holidayOpen)}
                                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-all text-left cursor-pointer group ${isAnyChildActive
                                    ? 'bg-[#F3ECE2] text-[#5B172E] font-bold'
                                    : 'text-stone-600 hover:bg-[#F3ECE2] hover:text-[#5B172E]'
                                  }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0 pr-1">
                                  <div className="p-1 rounded-md bg-[#FAF5EE] text-stone-500 group-hover:text-[#5B172E]">
                                    {SubIcon && <SubIcon className="w-3 h-3 shrink-0" />}
                                  </div>
                                  <span className="truncate text-[11px] font-medium">{sub.label}</span>
                                </div>
                                <span className="text-stone-400">
                                  {holidayOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                                </span>
                              </button>

                              {holidayOpen && (
                                <div className="mt-1 ml-3 pl-2 border-l-2 border-[#E8DFD3] space-y-0.5">
                                  {sub.subItems.map((item) => {
                                    const isChildActive = location.pathname === item.href;
                                    const ItemIcon = item.icon;
                                    return (
                                      <button
                                        key={item.href}
                                        type="button"
                                        onClick={() => handleNavigate(item.href)}
                                        className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-all text-left cursor-pointer ${isChildActive
                                            ? 'bg-[#5B172E] text-white font-bold shadow-xs'
                                            : 'text-stone-600 hover:bg-[#F3ECE2] hover:text-[#5B172E]'
                                          }`}
                                      >
                                        <div className="flex items-center gap-2 min-w-0 pr-1">
                                          {ItemIcon && (
                                            <ItemIcon className={`w-3 h-3 shrink-0 ${isChildActive ? 'text-white' : 'text-stone-400'}`} />
                                          )}
                                          <span className="truncate text-[10px]">{item.label}</span>
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        }

                        // Regular Checklist Item
                        const isSubActive =
                          location.pathname === sub.href ||
                          (sub.href === '/checklist/assign-task' && [
                            '/checklist/checklist',
                            '/checklist/assign-delegation',
                            '/checklist/maintenance',
                            '/checklist/repair',
                            '/checklist/ea-task',
                            '/checklist/bulk-import'
                          ].includes(location.pathname));
                        return (
                          <button
                            key={sub.href}
                            type="button"
                            onClick={() => handleNavigate(sub.href)}
                            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-all text-left cursor-pointer group ${isSubActive
                                ? 'bg-[#5B172E] text-white font-bold shadow-xs'
                                : 'text-stone-600 hover:bg-[#F3ECE2] hover:text-[#5B172E]'
                              }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0 pr-1">
                              <div className={`p-1 rounded-md transition-colors ${isSubActive ? 'bg-white/20 text-white' : 'bg-[#FAF5EE] text-stone-500 group-hover:text-[#5B172E]'}`}>
                                {SubIcon && (
                                  <SubIcon className="w-3 h-3 shrink-0" />
                                )}
                              </div>
                              <span className="truncate text-[11px] font-medium">{sub.label}</span>
                            </div>
                            {sub.badge && (
                              <span className={`text-[9px] px-1.5 py-0.2 rounded-full font-bold shrink-0 ${isSubActive ? 'bg-white/20 text-white' : 'bg-[#E11D48] text-white'
                                }`}>
                                {sub.badge}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* =========================================================================
                  PAGE 3: PC
              ========================================================================= */}
              {canPc && (
                <button
                  type="button"
                  onClick={() => { handleNavigate('/pc'); }}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs transition-colors duration-150 cursor-pointer select-none ${isPcActive
                      ? 'bg-[#5B172E] text-white font-bold shadow-xs'
                      : 'text-stone-700 hover:bg-[#F3ECE2] hover:text-[#5B172E] font-medium'
                    }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className={`p-1.5 rounded-lg ${isPcActive ? 'bg-white/20 text-white shadow-2xs' : 'bg-white text-[#9B783E] border border-[#E8DFD3]'}`}>
                      <Layers className="w-3.5 h-3.5 shrink-0" />
                    </div>
                    <span className="truncate font-semibold tracking-tight">PC</span>
                  </div>
                </button>
              )}

              {/* =========================================================================
                  PAGE 3.5: KARIGAR REPORT (AFTER PC)
              ========================================================================= */}
              {canKarigarReport && (
                <button
                  type="button"
                  onClick={() => { handleNavigate('/karigar-report'); }}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs transition-colors duration-150 cursor-pointer select-none ${isKarigarReportActive
                      ? 'bg-[#5B172E] text-white font-bold shadow-xs'
                      : 'text-stone-700 hover:bg-[#F3ECE2] hover:text-[#5B172E] font-medium'
                    }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className={`p-1.5 rounded-lg ${isKarigarReportActive ? 'bg-white/20 text-white shadow-2xs' : 'bg-white text-[#9B783E] border border-[#E8DFD3]'}`}>
                      <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                    </div>
                    <span className="truncate font-semibold tracking-tight">Karigar Report</span>
                  </div>
                </button>
              )}

              {/* =========================================================================
                  PAGE 2: ORDER FLOW (MAIN DROPDOWN WITH ALL 12 PEER SUBPAGES)
              ========================================================================= */}
              {showOrderFlow && (
                <div className="flex flex-col">
                  <button
                    type="button"
                    onClick={() => setOrderFlowOpen((prev) => !prev)}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs transition-all text-left select-none cursor-pointer ${isOrderFlowActive
                        ? 'bg-[#F3ECE2] text-[#5B172E] font-bold border border-[#DECDB8] shadow-2xs'
                        : 'text-stone-700 hover:bg-[#F3ECE2] hover:text-[#5B172E] font-medium'
                      }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className={`p-1.5 rounded-lg ${isOrderFlowActive ? 'bg-[#5B172E] text-white shadow-2xs' : 'bg-white text-[#9B783E] border border-[#E8DFD3]'}`}>
                        <Scissors className="w-3.5 h-3.5 shrink-0" />
                      </div>
                      <span className="truncate font-semibold tracking-tight">Order to Delivery</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {activeOrdersCount > 0 && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full font-bold text-white bg-[#E11D48]">
                          {activeOrdersCount}
                        </span>
                      )}
                      <span className={`p-1 rounded-md transition-colors ${orderFlowOpen ? 'bg-black/5 text-stone-800' : 'text-stone-400'}`}>
                        {orderFlowOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                      </span>
                    </div>
                  </button>

                  {/* Order Flow Subpages: Dashboard, All Orders, and 10 Stages */}
                  {orderFlowOpen && (
                    <div className="mt-1.5 ml-3 pl-2.5 border-l-2 border-[#DECDB8] space-y-1 py-0.5">

                      {/* 1. Dashboard */}
                      {canDash && (
                        <button
                          type="button"
                          onClick={() => handleNavigate('/order-to-delivery/dashboard')}
                          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-all text-left cursor-pointer group ${isOrderFlow && currentViewParam === 'dashboard'
                              ? 'bg-[#5B172E] text-white font-bold shadow-xs'
                              : 'text-stone-600 hover:bg-[#F3ECE2] hover:text-[#5B172E]'
                            }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 pr-1">
                            <div className={`p-1 rounded-md transition-colors ${isOrderFlow && currentViewParam === 'dashboard' ? 'bg-white/20 text-white' : 'bg-[#FAF5EE] text-stone-500 group-hover:text-[#5B172E]'}`}>
                              <LayoutDashboard className="w-3 h-3 shrink-0" />
                            </div>
                            <span className="truncate text-[11px] font-medium">Dashboard</span>
                          </div>
                        </button>
                      )}

                      {/* 2. All Orders */}
                      {canOrders && (
                        <button
                          type="button"
                          onClick={() => handleNavigate('/order-to-delivery/orders')}
                          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-all text-left cursor-pointer group ${isOrderFlow && (currentViewParam === 'orders' || (!currentViewParam && location.pathname.startsWith('/order-to-delivery')))
                              ? 'bg-[#5B172E] text-white font-bold shadow-xs'
                              : 'text-stone-600 hover:bg-[#F3ECE2] hover:text-[#5B172E]'
                            }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 pr-1">
                            <div className={`p-1 rounded-md transition-colors ${isOrderFlow && (currentViewParam === 'orders' || !currentViewParam) ? 'bg-white/20 text-white' : 'bg-[#FAF5EE] text-stone-500 group-hover:text-[#5B172E]'}`}>
                              <ShoppingBag className="w-3 h-3 shrink-0" />
                            </div>
                            <span className="truncate text-[11px] font-medium">All Orders</span>
                          </div>
                        </button>
                      )}

                      {/* 2.5 Design Sheet */}
                      {canDesignSheet && (
                        <button
                          type="button"
                          onClick={() => handleNavigate('/order-to-delivery/design-sheet')}
                          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-all text-left cursor-pointer group ${isOrderFlow && currentViewParam === 'design-sheet'
                              ? 'bg-[#5B172E] text-white font-bold shadow-xs'
                              : 'text-stone-600 hover:bg-[#F3ECE2] hover:text-[#5B172E]'
                            }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 pr-1">
                            <div className={`p-1 rounded-md transition-colors ${isOrderFlow && currentViewParam === 'design-sheet' ? 'bg-white/20 text-white' : 'bg-[#FAF5EE] text-stone-500 group-hover:text-[#5B172E]'}`}>
                              <FileText className="w-3 h-3 shrink-0" />
                            </div>
                            <span className="truncate text-[11px] font-medium">Design Sheet</span>
                          </div>
                          {orders.filter(o => !o.designSheet || o.designSheet.status !== 'Completed').length > 0 && (
                            <span className={`text-[9px] px-1.5 py-0.2 rounded-full font-bold shrink-0 ${isOrderFlow && currentViewParam === 'design-sheet' ? 'bg-white/20 text-white' : 'bg-[#E11D48] text-white'
                              }`}>
                              {orders.filter(o => !o.designSheet || o.designSheet.status !== 'Completed').length}
                            </span>
                          )}
                        </button>
                      )}

                      {/* 3 to 12. The Stages */}
                      {permittedStages.flatMap((stage) =>
                        stage.id === 'embroidery_marking_cutting'
                          ? [
                              {
                                ...stage,
                                id: 'marking',
                                name: 'Marking',
                                iconId: stage.id,
                                count: orders.filter(
                                  (o) =>
                                    o.currentStageIndex <= 1 &&
                                    String(o.embroidery || '').trim().toLowerCase() === 'no'
                                ).length,
                              },
                              {
                                ...stage,
                                id: 'cutting',
                                name: 'Cutting',
                                iconId: stage.id,
                                count: orders.filter(
                                  (o) =>
                                    o.currentStageIndex <= 1 &&
                                    String(o.embroidery || 'Yes').trim().toLowerCase() === 'yes'
                                ).length,
                              },
                            ]
                          : [
                              {
                                ...stage,
                                iconId: stage.id,
                                count: orders.filter((o) => o.currentStageId === stage.id).length,
                              },
                            ]
                      ).map((stage) => {
                        const isStageActive = isOrderFlow && currentViewParam === 'stages' && currentStageParam === stage.id;
                        const StageIcon = STAGE_ICONS[stage.iconId] || Sparkles;
                        return (
                          <button
                            key={stage.id}
                            type="button"
                            onClick={() => handleNavigate(`/order-to-delivery/stages/${stage.id}`)}
                            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-all text-left cursor-pointer group ${isStageActive
                                ? 'bg-[#5B172E] text-white font-bold shadow-xs'
                                : 'text-stone-600 hover:bg-[#F3ECE2] hover:text-[#5B172E]'
                              }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0 pr-1">
                              <div className={`p-1 rounded-md transition-colors ${isStageActive ? 'bg-white/20 text-white' : 'bg-[#FAF5EE] text-stone-500 group-hover:text-[#5B172E]'}`}>
                                <StageIcon className="w-3 h-3 shrink-0" />
                              </div>
                              <span className="truncate text-[11px] font-medium">{stage.name}</span>
                            </div>
                            {stage.count > 0 && (
                              <span className={`text-[9px] px-1.5 py-0.2 rounded-full font-bold shrink-0 ${isStageActive ? 'bg-white/20 text-white' : 'bg-[#E11D48] text-white'
                                }`}>
                                {stage.count}
                              </span>
                            )}
                          </button>
                        );
                      })}

                    </div>
                  )}
                </div>
              )}

              {/* =========================================================================
                  PURCHASE SYSTEM (AFTER OTD)
              ========================================================================= */}
              {showPurchase && (
                <div className="flex flex-col">
                  <button
                    type="button"
                    onClick={() => setPurchaseOpen((prev) => !prev)}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs transition-all text-left select-none cursor-pointer ${
                      isPurchaseActive
                        ? 'bg-[#F3ECE2] text-[#5B172E] font-bold border border-[#DECDB8] shadow-2xs'
                        : 'text-stone-700 hover:bg-[#F3ECE2] hover:text-[#5B172E] font-medium'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className={`p-1.5 rounded-lg ${isPurchaseActive ? 'bg-[#5B172E] text-white shadow-2xs' : 'bg-white text-[#9B783E] border border-[#E8DFD3]'}`}>
                        <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                      </div>
                      <span className="truncate font-semibold tracking-tight">Purchase</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {purchasePendingCounts.totalPending > 0 && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full font-bold text-white bg-[#E11D48]">
                          {purchasePendingCounts.totalPending}
                        </span>
                      )}
                      <span className={`p-1 rounded-md transition-colors ${purchaseOpen ? 'bg-black/5 text-stone-800' : 'text-stone-400'}`}>
                        {purchaseOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                      </span>
                    </div>
                  </button>

                  {purchaseOpen && (
                    <div className="mt-1.5 ml-3 pl-2.5 border-l-2 border-[#DECDB8] space-y-1 py-0.5">
                      {purchaseSubpages.map((sub) => {
                        const SubIcon = sub.icon;
                        const isSubActive = location.pathname === sub.href;
                        return (
                          <button
                            key={sub.href}
                            type="button"
                            onClick={() => handleNavigate(sub.href)}
                            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-all text-left cursor-pointer group ${
                              isSubActive
                                ? 'bg-[#5B172E] text-white font-bold shadow-xs'
                                : 'text-stone-600 hover:bg-[#F3ECE2] hover:text-[#5B172E]'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0 pr-1">
                              <div className={`p-1 rounded-md transition-colors ${isSubActive ? 'bg-white/20 text-white' : 'bg-[#FAF5EE] text-stone-500 group-hover:text-[#5B172E]'}`}>
                                {SubIcon && <SubIcon className="w-3 h-3 shrink-0" />}
                              </div>
                              <span className="truncate text-[11px] font-medium">{sub.label}</span>
                            </div>
                            {Boolean(sub.badge) && sub.badge > 0 && (
                              <span className={`text-[9px] px-1.5 py-0.2 rounded-full font-bold shrink-0 ${
                                isSubActive ? 'bg-white/20 text-white' : 'bg-[#E11D48] text-white'
                              }`}>
                                {sub.badge}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* ── SYSTEM 5: WHATSAPP ──────────────────────────────────────── */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    if (isCollapsed) {
                      setIsCollapsed(false);
                      setWhatsappOpen(true);
                      if (!isWhatsAppActive) handleNavigate('/whatsapp/chat-inbox');
                    } else {
                      setWhatsappOpen(!whatsappOpen);
                    }
                  }}
                  className={`w-full flex items-center ${isCollapsed ? 'justify-center px-2' : 'justify-between px-3'} py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    isWhatsAppActive
                      ? 'bg-[#F3ECE2] text-[#5B172E] border border-[#DECDB8]'
                      : 'text-stone-700 hover:bg-[#F3ECE2] hover:text-[#5B172E]'
                  }`}
                  title={isCollapsed ? 'WhatsApp' : undefined}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className={`lg:p-1.5 lg:rounded-lg ${isWhatsAppActive ? 'lg:bg-[#5B172E] lg:text-white text-[#5B172E] lg:shadow-2xs' : 'lg:bg-white lg:border lg:border-[#E8DFD3] text-[#9B783E] lg:text-[#C5A059]'}`}>
                      <Zap className="w-4 h-4 shrink-0" />
                    </div>
                    {!isCollapsed && <span className="truncate">WhatsApp</span>}
                  </div>
                  {!isCollapsed && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      {waUnreadCount > 0 && (
                        <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-rose-600 text-white leading-none">
                          {waUnreadCount}
                        </span>
                      )}
                      {whatsappOpen ? <ChevronDown className="w-3.5 h-3.5 text-stone-400" /> : <ChevronRight className="w-3.5 h-3.5 text-stone-400" />}
                    </div>
                  )}
                </button>

                {!isCollapsed && whatsappOpen && (
                  <div className="mt-1.5 ml-3 pl-3 border-l border-[#E8DFD3] space-y-1">
                    {whatsappSubpages.map((sub) => {
                      const SubIcon = sub.icon;
                      const isSubActive = location.pathname === sub.href;
                      return (
                        <button
                          key={sub.href}
                          type="button"
                          onClick={() => handleNavigate(sub.href)}
                          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-all text-left cursor-pointer group ${
                            isSubActive
                              ? 'bg-[#5B172E] text-white font-bold shadow-xs'
                              : 'text-stone-600 hover:bg-[#F3ECE2] hover:text-[#5B172E]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 pr-1">
                            <div className={`p-1 rounded-md transition-colors ${isSubActive ? 'bg-white/20 text-white' : 'bg-[#FAF5EE] text-stone-500 group-hover:text-[#5B172E]'}`}>
                              {SubIcon && <SubIcon className="w-3 h-3 shrink-0" />}
                            </div>
                            <span className="truncate text-[11px] font-medium">{sub.label}</span>
                          </div>
                          {Boolean(sub.badge) && sub.badge > 0 && (
                            <span className={`px-1.5 py-0.5 text-[10px] font-bold rounded-full leading-none shrink-0 ${
                              isSubActive ? 'bg-white text-[#5B172E]' : 'bg-rose-600 text-white'
                            }`}>
                              {sub.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* ── SYSTEM 6: HR SYSTEM ──────────────────────────────────────── */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    if (isCollapsed) {
                      setIsCollapsed(false);
                      setHrOpen(true);
                      if (!isHrActive) handleNavigate('/hr');
                    } else {
                      setHrOpen(!hrOpen);
                    }
                  }}
                  className={`w-full flex items-center ${isCollapsed ? 'justify-center px-2' : 'justify-between px-3'} py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    isHrActive
                      ? 'bg-[#F3ECE2] text-[#5B172E] border border-[#DECDB8]'
                      : 'text-stone-700 hover:bg-[#F3ECE2] hover:text-[#5B172E]'
                  }`}
                  title={isCollapsed ? 'HR System' : undefined}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className={`p-1.5 rounded-lg ${isHrActive ? 'bg-[#5B172E] text-white shadow-2xs' : 'bg-white border border-[#E8DFD3] text-stone-500'}`}>
                      <Users className="w-4 h-4 shrink-0" />
                    </div>
                    {!isCollapsed && <span className="truncate">HR System</span>}
                  </div>
                  {!isCollapsed && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      {hrOpen ? <ChevronDown className="w-3.5 h-3.5 text-stone-400" /> : <ChevronRight className="w-3.5 h-3.5 text-stone-400" />}
                    </div>
                  )}
                </button>

                {!isCollapsed && hrOpen && (
                  <div className="mt-1.5 ml-3 pl-3 border-l border-[#E8DFD3] space-y-1">
                    {hrSubpages.map((sub) => {
                      const SubIcon = sub.icon;
                      const isSubActive = location.pathname === sub.href;
                      return (
                        <button
                          key={sub.href}
                          type="button"
                          onClick={() => handleNavigate(sub.href)}
                          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-all text-left cursor-pointer group ${
                            isSubActive
                              ? 'bg-[#5B172E] text-white font-bold shadow-xs'
                              : 'text-stone-600 hover:bg-[#F3ECE2] hover:text-[#5B172E]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 pr-1">
                            <div className={`p-1 rounded-md transition-colors ${isSubActive ? 'bg-white/20 text-white' : 'bg-[#FAF5EE] text-stone-500 group-hover:text-[#5B172E]'}`}>
                              {SubIcon && <SubIcon className="w-3 h-3 shrink-0" />}
                            </div>
                            <span className="truncate text-[11px] font-medium">{sub.label}</span>
                          </div>
                          {Boolean(sub.badge) && sub.badge > 0 && (
                            <span className={`px-1.5 py-0.5 text-[10px] font-bold rounded-full leading-none shrink-0 ${
                              isSubActive ? 'bg-white text-[#5B172E]' : 'bg-rose-600 text-white'
                            }`}>
                              {sub.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* =========================================================================
                  PAGE 5: MASTER SETTING (MAIN PAGE)
              ========================================================================= */}
              {canSettings && (
                <button
                  type="button"
                  onClick={() => handleNavigate('/settings')}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs transition-all cursor-pointer select-none ${isMasterSettingActive
                      ? 'bg-[#5B172E] text-white font-bold shadow-xs'
                      : 'text-stone-700 hover:bg-[#F3ECE2] hover:text-[#5B172E] font-medium'
                    }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className={`p-1.5 rounded-lg ${isMasterSettingActive ? 'bg-white/20 text-white shadow-2xs' : 'bg-white text-[#9B783E] border border-[#E8DFD3]'}`}>
                      <Settings className="w-3.5 h-3.5 shrink-0" />
                    </div>
                    <span className="truncate font-semibold tracking-tight">Settings</span>
                  </div>
                </button>
              )}

            </div>
          )}
        </nav>

        {/* Bottom: User Profile Card & Sign Out */}
        <div className="border-t border-[#E8DFD3] bg-[#FAF6F0] p-3 shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full bg-[#5B172E] text-white flex items-center justify-center font-serif font-bold text-xs border-2 border-[#C5A059]/40 shadow-xs shrink-0">
                {username ? username.substring(0, 2).toUpperCase() : 'SG'}
              </div>
              {!isCollapsed && (
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-xs text-[#431021] truncate font-serif leading-tight">
                    {username}
                  </div>
                  <div className="text-[10px] text-stone-500 font-semibold flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    {role}
                  </div>
                </div>
              )}
            </div>

            <button
              onClick={() => {
                logout();
                window.location.replace('/login');
              }}
              className="p-1.5 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors shrink-0"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* =========================================================================
          2. PERSISTENT MOBILE DRAWER (SAME HIERARCHY AS DESKTOP)
      ========================================================================= */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-xs animate-in fade-in duration-200"
            onClick={() => setIsMobileOpen(false)}
          />
          <div className="fixed inset-y-0 left-0 w-[min(18rem,86vw)] bg-[#FAF6F0] border-r border-[#E8DFD3] shadow-2xl flex flex-col justify-between animate-in slide-in-from-left duration-200 z-50">
            <div className="flex h-16 items-center justify-between border-b border-[#E8DFD3] px-4 bg-[#FAF6F0]">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-[#5B172E] text-white flex items-center justify-center font-serif font-bold text-sm border-2 border-[#C5A059]/40 shadow-xs overflow-hidden">
                  <img src="/Logo.jpeg" alt="Sainy Garg" className="w-full h-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                </div>
                <div>
                  <h2 className="font-serif font-bold text-sm text-[#431021] leading-tight">Sainy Couture</h2>
                  <p className="text-[10px] text-[#9B783E] uppercase font-bold tracking-widest">Master Navigation</p>
                </div>
              </div>
              <button
                onClick={() => setIsMobileOpen(false)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-[#5B172E] hover:bg-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Mobile Navigation List: Dashboard -> PC -> Checklist & Delegation -> OTD -> Settings */}
            <div className="flex-1 overflow-y-auto p-3 space-y-3">

              {/* 1. Dashboard in Mobile */}
              {canDash && (
                <button
                  type="button"
                  onClick={() => { handleNavigate('/dashboard'); setIsMobileOpen(false); }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all ${isDashboardActive ? 'bg-[#F3ECE2] text-[#5B172E]' : 'text-stone-700 hover:bg-[#F3ECE2]'
                    }`}
                >
                  <div className="flex items-center gap-2.5">
                    <LayoutDashboard className="w-4 h-4 text-[#C5A059]" />
                    <span>Dashboard</span>
                  </div>
                </button>
              )}

              {/* 2. Checklist & Delegation in Mobile (Second after Dashboard) */}
              {showChecklist && (
                <div className="flex flex-col">
                  <button
                    type="button"
                    onClick={() => setChecklistOpen((prev) => !prev)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all ${isChecklistActive ? 'bg-[#F3ECE2] text-[#5B172E]' : 'text-stone-700 hover:bg-[#F3ECE2]'
                      }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <ClipboardCheck className="w-4 h-4 text-[#C5A059]" />
                      <span>Checklist & Delegation</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {totalChecklistPending > 0 && (
                        <span className="text-[10px] px-2 py-0.2 rounded-full font-bold text-white bg-[#E11D48]">
                          {totalChecklistPending}
                        </span>
                      )}
                      <span className="p-0.5 rounded text-stone-500">
                        {checklistOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                      </span>
                    </div>
                  </button>

                  {/* Checklist Subpages in Mobile */}
                  {checklistOpen && (
                    <div className="mt-1 ml-4 pl-2 border-l border-stone-200 space-y-1">
                      {checklistSubpages.map((sub) => {
                        const SubIcon = sub.icon;

                        // Expandable Holiday Submenu in Mobile
                        if (sub.isSubmenu) {
                          const isAnyChildActive = sub.subItems.some((item) => location.pathname === item.href);
                          return (
                            <div key={sub.label} className="flex flex-col">
                              <button
                                type="button"
                                onClick={() => setHolidayOpen(!holidayOpen)}
                                className={`w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-xs transition-all text-left ${isAnyChildActive
                                    ? 'bg-[#F3ECE2] text-[#5B172E] font-bold'
                                    : 'text-stone-600 hover:bg-[#F3ECE2] hover:text-[#5B172E]'
                                  }`}
                              >
                                <div className="flex items-center gap-2">
                                  {SubIcon && <SubIcon className="w-3.5 h-3.5 text-[#C5A059]" />}
                                  <span>{sub.label}</span>
                                </div>
                                <span className="text-stone-400">
                                  {holidayOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                                </span>
                              </button>

                              {holidayOpen && (
                                <div className="mt-1 ml-3 pl-2 border-l border-stone-200 space-y-0.5">
                                  {sub.subItems.map((item) => {
                                    const isChildActive = location.pathname === item.href;
                                    const ItemIcon = item.icon;
                                    return (
                                      <button
                                        key={item.href}
                                        type="button"
                                        onClick={() => { handleNavigate(item.href); setIsMobileOpen(false); }}
                                        className={`w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-xs transition-all text-left ${isChildActive
                                            ? 'bg-[#5B172E] text-white font-bold'
                                            : 'text-stone-600 hover:bg-[#F3ECE2] hover:text-[#5B172E]'
                                          }`}
                                      >
                                        <div className="flex items-center gap-2">
                                          {ItemIcon && <ItemIcon className="w-3 h-3" />}
                                          <span>{item.label}</span>
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        }

                        // Regular Checklist Item in Mobile
                        const isSubActive =
                          location.pathname === sub.href ||
                          (sub.href === '/checklist/assign-task' && [
                            '/checklist/checklist',
                            '/checklist/assign-delegation',
                            '/checklist/maintenance',
                            '/checklist/repair',
                            '/checklist/ea-task',
                            '/checklist/bulk-import'
                          ].includes(location.pathname));
                        return (
                          <button
                            key={sub.href}
                            type="button"
                            onClick={() => { handleNavigate(sub.href); setIsMobileOpen(false); }}
                            className={`w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-xs transition-all text-left ${isSubActive
                                ? 'bg-[#5B172E] text-white font-bold'
                                : 'text-stone-600 hover:bg-[#F3ECE2] hover:text-[#5B172E]'
                              }`}
                          >
                            <div className="flex items-center gap-2">
                              {SubIcon && <SubIcon className="w-3.5 h-3.5 text-[#C5A059]" />}
                              <span>{sub.label}</span>
                            </div>
                            {sub.badge && (
                              <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${isSubActive ? 'bg-white text-[#5B172E]' : 'bg-[#E11D48] text-white'
                                }`}>
                                {sub.badge}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* 3. PC in Mobile */}
              {canPc && (
                <button
                  type="button"
                  onClick={() => { handleNavigate('/pc'); setIsMobileOpen(false); }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all text-left ${isPcActive ? 'bg-[#F3ECE2] text-[#5B172E]' : 'text-stone-700 hover:bg-[#F3ECE2]'
                    }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Layers className="w-4 h-4 text-[#C5A059]" />
                    <span>PC</span>
                  </div>
                </button>
              )}

              {/* 3.5 Karigar Report in Mobile (Placed after PC) */}
              {canKarigarReport && (
                <button
                  type="button"
                  onClick={() => { handleNavigate('/karigar-report'); setIsMobileOpen(false); }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all text-left ${isKarigarReportActive ? 'bg-[#F3ECE2] text-[#5B172E]' : 'text-stone-700 hover:bg-[#F3ECE2]'
                    }`}
                >
                  <div className="flex items-center gap-2.5">
                    <FileSpreadsheet className="w-4 h-4 text-[#C5A059]" />
                    <span>Karigar Report</span>
                  </div>
                </button>
              )}

              {/* 1. Order Flow in Mobile */}
              {showOrderFlow && (
                <div className="flex flex-col">
                  <button
                    type="button"
                    onClick={() => setOrderFlowOpen((prev) => !prev)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all ${isOrderFlowActive ? 'bg-[#F3ECE2] text-[#5B172E]' : 'text-stone-700 hover:bg-[#F3ECE2]'
                      }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Scissors className="w-4 h-4 text-[#C5A059]" />
                      <span>Order to Delivery</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {activeOrdersCount > 0 && (
                        <span className="text-[10px] px-2 py-0.2 rounded-full font-bold text-white bg-[#E11D48]">
                          {activeOrdersCount}
                        </span>
                      )}
                      <span className="p-0.5 rounded text-stone-500">
                        {orderFlowOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                      </span>
                    </div>
                  </button>

                  {orderFlowOpen && (
                    <div className="mt-1 ml-3 pl-2 border-l-2 border-[#E8DFD3] space-y-0.5">
                      {/* 1. Dashboard */}
                      {canDash && (
                        <button
                          type="button"
                          onClick={() => handleNavigate('/order-to-delivery/dashboard')}
                          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors text-left ${isOrderFlow && currentViewParam === 'dashboard' ? 'bg-[#5B172E] text-white font-bold' : 'text-stone-600 hover:bg-[#F3ECE2]'
                            }`}
                        >
                          <div className="flex items-center gap-2">
                            <LayoutDashboard className="w-3.5 h-3.5" />
                            <span>Dashboard</span>
                          </div>
                        </button>
                      )}

                      {/* 2. All Orders */}
                      {canOrders && (
                        <button
                          type="button"
                          onClick={() => handleNavigate('/order-to-delivery/orders')}
                          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors text-left ${isOrderFlow && (currentViewParam === 'orders' || !currentViewParam) ? 'bg-[#5B172E] text-white font-bold' : 'text-stone-600 hover:bg-[#F3ECE2]'
                            }`}
                        >
                          <div className="flex items-center gap-2">
                            <ShoppingBag className="w-3.5 h-3.5" />
                            <span>All Orders</span>
                          </div>
                        </button>
                      )}

                      {/* 2.5 Design Sheet */}
                      {canDesignSheet && (
                        <button
                          type="button"
                          onClick={() => handleNavigate('/order-to-delivery/design-sheet')}
                          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors text-left ${isOrderFlow && currentViewParam === 'design-sheet' ? 'bg-[#5B172E] text-white font-bold' : 'text-stone-600 hover:bg-[#F3ECE2]'
                            }`}
                        >
                          <div className="flex items-center gap-2">
                            <FileText className="w-3.5 h-3.5" />
                            <span>Design Sheet</span>
                          </div>
                          {orders.filter(o => !o.designSheet || o.designSheet.status !== 'Completed').length > 0 && (
                            <span className="text-[9px] px-1.5 py-0.2 rounded-full font-bold bg-[#E11D48] text-white">
                              {orders.filter(o => !o.designSheet || o.designSheet.status !== 'Completed').length}
                            </span>
                          )}
                        </button>
                      )}

                      {/* 3 to 12. The Stages (Same hierarchy) */}
                      {permittedStages.flatMap((stage) =>
                        stage.id === 'embroidery_marking_cutting'
                          ? [
                              {
                                ...stage,
                                id: 'marking',
                                name: 'Marking',
                                iconId: stage.id,
                                count: orders.filter(
                                  (o) =>
                                    o.currentStageIndex <= 1 &&
                                    String(o.embroidery || '').trim().toLowerCase() === 'no'
                                ).length,
                              },
                              {
                                ...stage,
                                id: 'cutting',
                                name: 'Cutting',
                                iconId: stage.id,
                                count: orders.filter(
                                  (o) =>
                                    o.currentStageIndex <= 1 &&
                                    String(o.embroidery || 'Yes').trim().toLowerCase() === 'yes'
                                ).length,
                              },
                            ]
                          : [
                              {
                                ...stage,
                                iconId: stage.id,
                                count: orders.filter((o) => o.currentStageId === stage.id).length,
                              },
                            ]
                      ).map((stage) => {
                        const isStageActive = isOrderFlow && currentViewParam === 'stages' && currentStageParam === stage.id;
                        return (
                          <button
                            key={stage.id}
                            type="button"
                            onClick={() => handleNavigate(`/order-to-delivery/stages/${stage.id}`)}
                            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors text-left ${isStageActive ? 'bg-[#5B172E] text-white font-bold' : 'text-stone-600 hover:bg-[#F3ECE2]'
                              }`}
                          >
                            <div className="flex items-center gap-2 min-w-0 pr-1">
                              {(() => {
                                const StageIcon = STAGE_ICONS[stage.iconId] || Sparkles;
                                return (
                                  <StageIcon className={`w-3.5 h-3.5 shrink-0 ${isStageActive ? 'text-[#C5A059]' : 'text-stone-400'
                                    }`} />
                                );
                              })()}
                              <span className="truncate text-[11px]">{stage.name}</span>
                            </div>
                            {stage.count > 0 && (
                              <span className={`text-[9px] px-1.5 py-0.2 rounded-full font-bold shrink-0 ${isStageActive ? 'bg-white/20 text-white' : 'bg-[#E11D48] text-white'
                                }`}>
                                {stage.count}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Mobile: Purchase System (after OTD) */}
              {showPurchase && (
                <div className="flex flex-col">
                  <button
                    type="button"
                    onClick={() => setPurchaseOpen(!purchaseOpen)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all ${
                      isPurchaseActive ? 'bg-[#F3ECE2] text-[#5B172E]' : 'text-stone-700 hover:bg-[#F3ECE2]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <ShoppingBag className="w-4 h-4 text-[#9B783E]" />
                      <span>Purchase</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {purchasePendingCounts.totalPending > 0 && (
                        <span className="text-[10px] px-2 py-0.2 rounded-full font-bold text-white bg-[#E11D48]">
                          {purchasePendingCounts.totalPending}
                        </span>
                      )}
                      {purchaseOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                    </div>
                  </button>
                  {purchaseOpen && (
                    <div className="mt-1 ml-3 pl-2.5 border-l-2 border-[#DECDB8] space-y-1">
                      {purchaseSubpages.map((sub) => {
                        const SubIcon = sub.icon;
                        const isSubActive = location.pathname === sub.href;
                        return (
                          <button
                            key={sub.href}
                            type="button"
                            onClick={() => { handleNavigate(sub.href); setIsMobileOpen(false); }}
                            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors text-left ${
                              isSubActive ? 'bg-[#5B172E] text-white font-bold' : 'text-stone-600 hover:bg-[#F3ECE2]'
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              {SubIcon && <SubIcon className={`w-3.5 h-3.5 shrink-0 ${isSubActive ? 'text-[#C5A059]' : 'text-stone-400'}`} />}
                              <span className="truncate text-[11px]">{sub.label}</span>
                            </div>
                            {Boolean(sub.badge) && sub.badge > 0 && (
                              <span className="text-[9px] px-1.5 py-0.2 rounded-full font-bold bg-[#E11D48] text-white">
                                {sub.badge}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* ── SYSTEM 5: WHATSAPP ──────────────────────────────────────── */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    if (isCollapsed) {
                      setIsCollapsed(false);
                      setWhatsappOpen(true);
                      if (!isWhatsAppActive) handleNavigate('/whatsapp/chat-inbox');
                    } else {
                      setWhatsappOpen(!whatsappOpen);
                    }
                  }}
                  className={`w-full flex items-center ${isCollapsed ? 'justify-center px-2' : 'justify-between px-3'} py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    isWhatsAppActive
                      ? 'bg-[#F3ECE2] text-[#5B172E] border border-[#DECDB8]'
                      : 'text-stone-700 hover:bg-[#F3ECE2] hover:text-[#5B172E]'
                  }`}
                  title={isCollapsed ? 'WhatsApp' : undefined}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className={`lg:p-1.5 lg:rounded-lg ${isWhatsAppActive ? 'lg:bg-[#5B172E] lg:text-white text-[#5B172E] lg:shadow-2xs' : 'lg:bg-white lg:border lg:border-[#E8DFD3] text-[#9B783E] lg:text-[#C5A059]'}`}>
                      <Zap className="w-4 h-4 shrink-0" />
                    </div>
                    {!isCollapsed && <span className="truncate">WhatsApp</span>}
                  </div>
                  {!isCollapsed && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      {waUnreadCount > 0 && (
                        <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-rose-600 text-white leading-none">
                          {waUnreadCount}
                        </span>
                      )}
                      {whatsappOpen ? <ChevronDown className="w-3.5 h-3.5 text-stone-400" /> : <ChevronRight className="w-3.5 h-3.5 text-stone-400" />}
                    </div>
                  )}
                </button>

                {!isCollapsed && whatsappOpen && (
                  <div className="mt-1.5 ml-3 pl-3 border-l border-[#E8DFD3] space-y-1">
                    {whatsappSubpages.map((sub) => {
                      const SubIcon = sub.icon;
                      const isSubActive = location.pathname === sub.href;
                      return (
                        <button
                          key={sub.href}
                          type="button"
                          onClick={() => handleNavigate(sub.href)}
                          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-all text-left cursor-pointer group ${
                            isSubActive
                              ? 'bg-[#5B172E] text-white font-bold shadow-xs'
                              : 'text-stone-600 hover:bg-[#F3ECE2] hover:text-[#5B172E]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 pr-1">
                            <div className={`p-1 rounded-md transition-colors ${isSubActive ? 'bg-white/20 text-white' : 'bg-[#FAF5EE] text-stone-500 group-hover:text-[#5B172E]'}`}>
                              {SubIcon && <SubIcon className="w-3 h-3 shrink-0" />}
                            </div>
                            <span className="truncate text-[11px] font-medium">{sub.label}</span>
                          </div>
                          {Boolean(sub.badge) && sub.badge > 0 && (
                            <span className={`px-1.5 py-0.5 text-[10px] font-bold rounded-full leading-none shrink-0 ${
                              isSubActive ? 'bg-white text-[#5B172E]' : 'bg-rose-600 text-white'
                            }`}>
                              {sub.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* ── SYSTEM 6: HR SYSTEM (Mobile) ───────────────────────────── */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setHrOpen(!hrOpen)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    isHrActive
                      ? 'bg-[#F3ECE2] text-[#5B172E] border border-[#DECDB8]'
                      : 'text-stone-700 hover:bg-[#F3ECE2] hover:text-[#5B172E]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Users className={`w-4 h-4 shrink-0 ${isHrActive ? 'text-[#5B172E]' : 'text-[#C5A059]'}`} />
                    <span className="truncate">HR System</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {hrOpen ? <ChevronDown className="w-3.5 h-3.5 text-stone-400" /> : <ChevronRight className="w-3.5 h-3.5 text-stone-400" />}
                  </div>
                </button>

                {hrOpen && (
                  <div className="mt-1.5 ml-3 pl-3 border-l border-[#E8DFD3] space-y-1">
                    {hrSubpages.map((sub) => {
                      const SubIcon = sub.icon;
                      const isSubActive = location.pathname === sub.href;
                      return (
                        <button
                          key={sub.href}
                          type="button"
                          onClick={() => handleNavigate(sub.href)}
                          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-all text-left cursor-pointer group ${
                            isSubActive
                              ? 'bg-[#5B172E] text-white font-bold shadow-xs'
                              : 'text-stone-600 hover:bg-[#F3ECE2] hover:text-[#5B172E]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 pr-1">
                            <div className={`p-1 rounded-md transition-colors ${isSubActive ? 'bg-white/20 text-white' : 'bg-[#FAF5EE] text-stone-500 group-hover:text-[#5B172E]'}`}>
                              {SubIcon && <SubIcon className="w-3 h-3 shrink-0" />}
                            </div>
                            <span className="truncate text-[11px] font-medium">{sub.label}</span>
                          </div>
                          {Boolean(sub.badge) && sub.badge > 0 && (
                            <span className={`px-1.5 py-0.5 text-[10px] font-bold rounded-full leading-none shrink-0 ${
                              isSubActive ? 'bg-white text-[#5B172E]' : 'bg-rose-600 text-white'
                            }`}>
                              {sub.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 5. Master Setting in Mobile */}
              {canSettings && (
                <button
                  type="button"
                  onClick={() => handleNavigate('/settings')}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all ${isMasterSettingActive ? 'bg-[#5B172E] text-white shadow-xs' : 'text-stone-700 hover:bg-[#F3ECE2]'
                    }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Settings className="w-4 h-4 text-[#C5A059]" />
                    <span>Settings</span>
                  </div>
                </button>
              )}

            </div>

            {/* Mobile Theme Switcher + Footer */}
            <div className="border-t border-[#E8DFD3] px-4 py-3 bg-[#FAF6F0] space-y-2.5 shrink-0">
              <div className="space-y-1.5">
                <span className="text-[10px] font-bold uppercase tracking-widest text-stone-400 block">
                  System Theme
                </span>
                <ThemeSwitcher variant="segmented" className="w-full" />
              </div>
              <div className="pt-2 border-t border-[#E8DFD3] flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#431021] truncate">{username}</span>
                <button
                  onClick={() => {
                    logout();
                    window.location.replace('/login');
                  }}
                  className="text-xs font-bold text-rose-600 hover:underline cursor-pointer shrink-0"
                >
                  Sign Out
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          2.5 TABLET ADAPTIVE APP RAIL (768px - 1023px: iPadOS / Android Tab Feel)
      ========================================================================= */}
      <aside
        aria-label="Tablet navigation rail"
        className="hidden md:flex lg:hidden flex-col justify-between shrink-0 w-[68px] bg-[#FAF6F0] border-r border-[#E8DFD3] select-none z-20"
      >
        <div className="h-14 flex items-center justify-center border-b border-[#E8DFD3] shrink-0">
          <button
            type="button"
            onClick={() => handleNavigate('/dashboard')}
            className="w-9 h-9 rounded-full bg-[#5B172E] text-white flex items-center justify-center border-2 border-[#C5A059]/50 shadow-xs overflow-hidden cursor-pointer active:scale-95 transition-transform"
            title="Executive Dashboard"
          >
            <img src="/Logo.jpeg" alt="SG" className="w-full h-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-2 px-1.5 space-y-1 no-scrollbar flex flex-col items-center">
          {mobileModules.map((mod) => {
            const ModIcon = mod.icon;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => {
                  if (mod.subPages.length > 0 && mod.id !== 'dashboard') {
                    openModuleSwitcher(mod.id);
                  } else {
                    handleNavigate(mod.href);
                  }
                }}
                title={mod.label}
                className={`relative w-full py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer active:scale-95 ${
                  mod.active
                    ? 'bg-[#5B172E] text-white shadow-xs ring-1 ring-[#C5A059]/40'
                    : 'text-stone-600 hover:bg-[#F3ECE2] hover:text-[#5B172E]'
                }`}
              >
                <ModIcon className={`w-4 h-4 shrink-0 ${mod.active ? 'text-[#C5A059]' : ''}`} />
                <span className="text-[9px] font-bold leading-none tracking-tight truncate max-w-full">
                  {mod.shortLabel}
                </span>
                {Boolean(mod.badge) && (
                  <span className="absolute top-0.5 right-1 min-w-[14px] h-3.5 px-1 rounded-full bg-rose-600 text-white text-[8px] font-bold flex items-center justify-center leading-none">
                    {mod.badge > 99 ? '99+' : mod.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[#E8DFD3] p-1.5 flex flex-col items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => openModuleSwitcher(null)}
            className="w-full py-1.5 rounded-xl bg-[#F3ECE2] hover:bg-[#E8DFD3] text-[#5B172E] flex flex-col items-center justify-center gap-0.5 cursor-pointer active:scale-95 transition-all"
            title="All Modules Switcher"
          >
            <LayoutGrid className="w-4 h-4 text-[#9B783E]" />
            <span className="text-[8px] font-bold">All</span>
          </button>
          <button
            type="button"
            onClick={() => {
              logout();
              window.location.replace('/login');
            }}
            className="w-full py-1.5 rounded-xl text-stone-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer transition-colors"
            title="Sign Out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* =========================================================================
          3. MAIN CONTENT VIEWPORT (WITH PERSISTENT HEADER)
      ========================================================================= */}
      <div className="flex-1 flex flex-col min-w-0 h-[100dvh] overflow-hidden">

        {/* PERSISTENT HEADER (ADAPTS AUTOMATICALLY: MOBILE APP BAR | TABLET | DESKTOP) */}
        <header className="min-h-14 sm:h-14 border-b border-[#E8DFD3] bg-[#FAF6F0] px-2.5 sm:px-5 pt-[max(0.35rem,env(safe-area-inset-top))] pb-1.5 sm:py-0 flex items-center justify-between gap-2 shrink-0 shadow-xs z-20">

          {/* Left: Mobile Trigger / Tablet & Desktop Brand Title */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            {/* Mobile-only Full Drawer Hamburger */}
            <button
              onClick={() => setIsMobileOpen(true)}
              className="md:hidden p-1.5 rounded-xl text-stone-600 hover:text-[#5B172E] hover:bg-white transition-colors cursor-pointer shrink-0 active:scale-95"
              title="Open Full Menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Mobile App Header View (< md): Compact Logo + Stacked Module Eyebrow & Active Page Title */}
            <button
              type="button"
              onClick={() => openModuleSwitcher(null)}
              className="md:hidden flex items-center gap-2 min-w-0 text-left cursor-pointer active:opacity-80"
            >
              <div className="hidden xs:flex w-8 h-8 rounded-full bg-[#5B172E] text-white items-center justify-center font-serif font-bold text-xs border border-[#C5A059]/50 shadow-xs shrink-0 overflow-hidden">
                <img src="/Logo.jpeg" alt="SG" className="w-full h-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
              </div>
              <div className="min-w-0">
                <div className="text-[9px] font-bold uppercase tracking-widest text-[#9B783E] leading-none truncate">
                  {isDashboard ? 'Sainy Couture' : isProfile ? 'Account' : isWhatsAppActive ? 'WhatsApp' : isPc ? 'PC Control' : isKarigarReport ? 'Karigar Report' : isPurchaseActive ? 'Purchase' : isMasterSettingActive ? 'Settings' : isOrderFlow ? 'Order to Delivery' : isHrActive ? 'HR System' : 'Checklist'}
                </div>
                <div className="font-serif font-bold text-sm text-[#431021] leading-tight truncate flex items-center gap-1 mt-0.5">
                  <span className="truncate">{isDashboard ? 'Dashboard' : pageTitle}</span>
                  <ChevronDown className="w-3 h-3 text-[#9B783E] shrink-0" />
                </div>
              </div>
            </button>

            {/* Tablet & Desktop Breadcrumb Hierarchy (>= md) */}
            <div className="hidden md:flex items-center gap-2 min-w-0">
              <div className="hidden lg:flex w-7 h-7 rounded-full bg-[#5B172E] text-white items-center justify-center font-serif font-bold text-xs border border-[#C5A059]/50 shadow-xs shrink-0 overflow-hidden">
                <img src="/Logo.jpeg" alt="SG" className="w-full h-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
              </div>
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-serif font-bold text-sm lg:text-base text-[#431021] truncate">
                  Sainy Couture
                </span>
                <span className="text-stone-300 shrink-0">/</span>
                <button
                  type="button"
                  onClick={() => {
                    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                      openModuleSwitcher(null);
                    }
                  }}
                  className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FAF5EE] text-[#5B172E] border border-[#DECDB8] truncate lg:cursor-default cursor-pointer"
                >
                  {isDashboard ? 'Dashboard' : isProfile ? 'Profile' : isWhatsAppActive ? 'WhatsApp' : isPc ? 'PC' : isKarigarReport ? 'Karigar Report' : isPurchaseActive ? 'Purchase' : isMasterSettingActive ? 'Settings' : isOrderFlow ? 'Order to Delivery' : isHrActive ? 'HR System' : 'Checklist'}
                </button>
                {!isDashboard && (
                  <>
                    <span className="text-stone-300 shrink-0">/</span>
                    <span className="text-xs font-semibold text-stone-600 truncate">
                      {pageTitle}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Right: Theme Switcher + Notifications + User Profile + Logout */}
          <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
            {/* System Theme Switcher (Light / Dark / System) */}
            <ThemeSwitcher variant="dropdown" />

            {/* Notifications Bell */}
            <button
              onClick={() => navigate('/checklist/notifications')}
              className="relative p-1.5 sm:p-2 text-stone-500 hover:text-[#5B172E] hover:bg-stone-100 rounded-xl transition-colors shrink-0 cursor-pointer"
              title="Notifications"
            >
              <Bell className="w-4 h-4 sm:w-5 sm:h-5" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-bold flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {/* User Greeting */}
            <div className="hidden md:flex flex-col items-end mr-1">
              <span className="text-[9px] font-bold text-stone-400 uppercase tracking-widest leading-none">
                Welcome
              </span>
              <span className="text-xs font-serif font-bold text-[#431021] leading-tight mt-0.5">
                {username}
              </span>
            </div>

            {/* User Avatar Circle */}
            <button
              type="button"
              onClick={() => navigate('/profile')}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#5B172E] text-white flex items-center justify-center font-serif font-bold text-xs border-2 border-[#C5A059]/40 shadow-xs cursor-pointer hover:scale-105 transition-transform overflow-hidden shrink-0"
              title={`${username} (${role}) — open profile`}
            >
              {avatarUrl ? (
                <img src={avatarUrl} alt="" className="w-full h-full object-cover" />
              ) : (
                username ? username.substring(0, 2).toUpperCase() : 'SG'
              )}
            </button>

            {/* Logout Action Button */}
            <button
              onClick={() => {
                logout();
                window.location.replace('/login');
              }}
              className="p-1.5 sm:p-2 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors shrink-0 cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* SCROLLABLE MAIN CONTENT (STABLE SCROLLBAR GUTTER TO PREVENT ANY JUMPING) */}
        <main
          ref={mainRef}
          className={`flex-1 min-h-0 min-w-0 bg-[#FAF6F0] ${
            isWhatsAppActive
              ? 'overflow-hidden flex flex-col'
              : 'overflow-y-auto overflow-x-hidden'
          }`}
          style={isWhatsAppActive ? undefined : { scrollbarGutter: 'stable' }}
        >
          <div
            className={
              isWhatsAppActive
                ? 'w-full min-w-0 p-0 flex-1 min-h-0 flex flex-col'
                : 'w-full min-w-0 max-w-[1440px] mx-auto p-2 sm:p-3.5 md:p-4 lg:p-5 flex-1'
            }
          >
            {children}
          </div>
        </main>

        {/* NATIVE MOBILE APP BOTTOM TAB BAR (< 768px: Phone Mode Only) */}
        {!isWhatsAppActive ? (
          <nav
            aria-label="Mobile module switcher bar"
            className="md:hidden shrink-0 border-t border-[#E8DFD3] bg-white/95 backdrop-blur-md px-1.5 pt-1 pb-[max(0.4rem,env(safe-area-inset-bottom))] grid grid-cols-4 items-center gap-1 z-20 shadow-[0_-4px_20px_rgba(67,16,33,0.08)] print:hidden"
          >
            {canDash ? (
              <button
                type="button"
                onClick={() => handleNavigate('/dashboard')}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-bold transition-all cursor-pointer active:scale-95 ${
                  isDashboardActive
                    ? 'text-[#5B172E] bg-[#F3ECE2] dark:bg-[#1F242D]'
                    : 'text-stone-500 hover:text-[#5B172E]'
                }`}
              >
                <Home className={`w-4 h-4 ${isDashboardActive ? 'text-[#5B172E]' : 'text-[#9B783E]'}`} />
                <span>Home</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openModuleSwitcher(null)}
                className="flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-bold text-stone-500 active:scale-95 cursor-pointer"
              >
                <Home className="w-4 h-4 text-[#9B783E]" />
                <span>Start</span>
              </button>
            )}

            {activeMobileModule && activeMobileModule.subPages.length > 0 ? (
              <button
                type="button"
                onClick={() => openModuleSwitcher(activeMobileModule.id)}
                className="flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl text-[10px] font-bold text-[#431021] hover:bg-[#FAF5EE] transition-all cursor-pointer active:scale-95 min-w-0"
              >
                <Layers className="w-4 h-4 text-[#9B783E] shrink-0" />
                <span className="truncate max-w-full">{activeMobileModule.shortLabel}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleNavigate('/checklist/notifications')}
                className="relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-bold text-stone-500 hover:text-[#5B172E] transition-all cursor-pointer active:scale-95"
              >
                <Bell className="w-4 h-4 text-[#9B783E]" />
                <span>Alerts</span>
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-4 min-w-[14px] h-3.5 px-1 rounded-full bg-rose-600 text-white text-[8px] font-bold flex items-center justify-center">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => openModuleSwitcher(null)}
              className="flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl bg-[#5B172E] hover:bg-[#431021] text-white border border-[#C5A059]/40 text-[10px] font-bold shadow-xs transition-all cursor-pointer active:scale-95"
            >
              <LayoutGrid className="w-4 h-4 text-[#C5A059]" />
              <span>Modules</span>
            </button>

            <button
              type="button"
              onClick={() => handleNavigate('/profile')}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-bold transition-all cursor-pointer active:scale-95 ${
                isProfile
                  ? 'text-[#5B172E] bg-[#F3ECE2] dark:bg-[#1F242D]'
                  : 'text-stone-500 hover:text-[#5B172E]'
              }`}
            >
              <UserCheck className={`w-4 h-4 ${isProfile ? 'text-[#5B172E]' : 'text-[#9B783E]'}`} />
              <span>Profile</span>
            </button>
          </nav>
        ) : (
          <button
            type="button"
            onClick={() => openModuleSwitcher(null)}
            className="md:hidden fixed bottom-[4.4rem] right-3 z-40 inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#5B172E] hover:bg-[#431021] text-white border border-[#C5A059]/50 shadow-lg text-xs font-bold cursor-pointer active:scale-95 print:hidden"
            aria-label="Switch module"
          >
            <LayoutGrid className="w-3.5 h-3.5 text-[#C5A059]" />
            <span>Modules</span>
          </button>
        )}

        {/* FRONT-SCREEN MODULE & PAGE SWITCHER SHEET (BOTTOM SHEET ON MOBILE / CENTER APP DIALOG ON TABLET) */}
        {moduleSwitcherOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex items-end md:items-center justify-center p-0 md:p-6 print:hidden">
            <div
              className="fixed inset-0 bg-black/50 backdrop-blur-xs animate-in fade-in duration-150"
              onClick={() => setModuleSwitcherOpen(false)}
            />
            <div className="relative z-10 w-full md:max-w-xl bg-white border-t md:border border-[#E8DFD3] rounded-t-3xl md:rounded-3xl shadow-2xl max-h-[86dvh] md:max-h-[82dvh] flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)] md:pb-0 animate-in slide-in-from-bottom-4 md:zoom-in-95 duration-200">
              {/* Native Bottom-Sheet Drag Pill on Phones */}
              <div className="md:hidden flex justify-center pt-2.5 pb-1 bg-[#FAF6F0] shrink-0">
                <div className="w-10 h-1 rounded-full bg-[#DECDB8]" />
              </div>
              <div className="px-4 py-3 border-b border-[#E8DFD3] bg-[#FAF6F0] flex items-center justify-between gap-2 shrink-0">
                {(() => {
                  const selectedMod = moduleSwitcherTarget
                    ? mobileModules.find((m) => m.id === moduleSwitcherTarget)
                    : null;
                  return selectedMod ? (
                    <div className="flex items-center gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={() => {
                          setModuleSwitcherTarget(null);
                          setModuleSearch('');
                        }}
                        className="p-1.5 rounded-lg bg-white border border-[#E8DFD3] text-[#5B172E] shrink-0 cursor-pointer"
                        title="Back to all modules"
                      >
                        <ArrowLeft className="w-4 h-4" />
                      </button>
                      <div className="min-w-0">
                        <h3 className="font-serif font-bold text-sm text-[#431021] truncate">
                          {selectedMod.label}
                        </h3>
                        <p className="text-[10px] text-[#9B783E] font-bold uppercase tracking-wider">
                          Select Section
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-7 h-7 rounded-lg bg-[#5B172E] text-[#C5A059] flex items-center justify-center shrink-0">
                        <LayoutGrid className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-serif font-bold text-sm text-[#431021] truncate">
                          Switch Module
                        </h3>
                        <p className="text-[10px] text-stone-500">
                          Apne samne screen se module open karein
                        </p>
                      </div>
                    </div>
                  );
                })()}

                <button
                  type="button"
                  onClick={() => setModuleSwitcherOpen(false)}
                  className="p-1.5 rounded-lg text-stone-400 hover:text-[#5B172E] hover:bg-white cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="px-3 py-2 border-b border-[#E8DFD3] bg-white shrink-0">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={moduleSearch}
                    onChange={(e) => setModuleSearch(e.target.value)}
                    placeholder={
                      moduleSwitcherTarget ? 'Search pages inside module...' : 'Search module or page...'
                    }
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#FAF8F5] border border-[#DECDB8] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#5B172E]/25"
                  />
                </div>
              </div>

              <div className="p-3 overflow-y-auto flex-1 space-y-2">
                {(() => {
                  const q = moduleSearch.trim().toLowerCase();
                  const selectedMod = moduleSwitcherTarget
                    ? mobileModules.find((m) => m.id === moduleSwitcherTarget)
                    : null;

                  if (selectedMod) {
                    const filteredSubs = selectedMod.subPages.filter((sp) =>
                      !q || sp.label.toLowerCase().includes(q)
                    );
                    return (
                      <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                        {filteredSubs.map((sub) => {
                          const SubIcon = sub.icon;
                          const isCurrent = location.pathname === sub.href;
                          return (
                            <button
                              key={sub.href}
                              type="button"
                              onClick={() => {
                                handleNavigate(sub.href);
                                setModuleSwitcherOpen(false);
                              }}
                              className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                                isCurrent
                                  ? 'bg-[#5B172E] text-white border-[#5B172E] shadow-xs'
                                  : 'bg-[#FAF8F5] hover:bg-[#F3ECE2] border-[#E8DFD3] text-[#431021]'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                {SubIcon && (
                                  <SubIcon
                                    className={`w-4 h-4 shrink-0 ${
                                      isCurrent ? 'text-[#C5A059]' : 'text-[#9B783E]'
                                    }`}
                                  />
                                )}
                                <span className="text-xs font-bold leading-tight truncate">
                                  {sub.label}
                                </span>
                              </div>
                              {Boolean(sub.badge) && (
                                <span
                                  className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold shrink-0 ${
                                    isCurrent ? 'bg-[#C5A059] text-[#431021]' : 'bg-rose-600 text-white'
                                  }`}
                                >
                                  {sub.badge}
                                </span>
                              )}
                            </button>
                          );
                        })}
                        {filteredSubs.length === 0 && (
                          <div className="col-span-2 text-center py-6 text-xs text-stone-400">
                            No matching pages
                          </div>
                        )}
                      </div>
                    );
                  }

                  const matchingModules = mobileModules.filter(
                    (m) =>
                      !q ||
                      m.label.toLowerCase().includes(q) ||
                      m.desc.toLowerCase().includes(q) ||
                      m.subPages.some((sp) => sp.label.toLowerCase().includes(q))
                  );

                  return (
                    <div className="grid grid-cols-2 xs:grid-cols-3 md:grid-cols-3 gap-2">
                      {matchingModules.map((mod) => {
                        const ModIcon = mod.icon;
                        return (
                          <div
                            key={mod.id}
                            className={`rounded-xl border p-2.5 flex flex-col justify-between transition-all ${
                              mod.active
                                ? 'bg-[#FAF5EE] border-[#5B172E] ring-1 ring-[#5B172E]/20'
                                : 'bg-[#FAF8F5] border-[#E8DFD3] hover:bg-[#F3ECE2]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                if (mod.subPages.length > 0 && mod.id !== 'dashboard') {
                                  setModuleSwitcherTarget(mod.id);
                                  setModuleSearch('');
                                } else {
                                  handleNavigate(mod.href);
                                  setModuleSwitcherOpen(false);
                                }
                              }}
                              className="w-full text-left cursor-pointer"
                            >
                              <div className="flex items-center justify-between gap-2 mb-1.5">
                                <div
                                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                    mod.active
                                      ? 'bg-[#5B172E] text-[#C5A059]'
                                      : 'bg-white border border-[#E8DFD3] text-[#9B783E]'
                                  }`}
                                >
                                  <ModIcon className="w-4 h-4" />
                                </div>
                                {mod.badge ? (
                                  <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-rose-600 text-white">
                                    {mod.badge}
                                  </span>
                                ) : mod.subPages.length > 0 ? (
                                  <span className="text-[9px] font-bold text-stone-400">
                                    {mod.subPages.length} pages
                                  </span>
                                ) : null}
                              </div>
                              <div className="text-xs font-bold text-[#431021] leading-snug">
                                {mod.label}
                              </div>
                              <div className="text-[10px] text-stone-500 truncate mt-0.5">
                                {mod.desc}
                              </div>
                            </button>
                            {mod.subPages.length > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  handleNavigate(mod.href);
                                  setModuleSwitcherOpen(false);
                                }}
                                className="mt-2 pt-1.5 border-t border-[#E8DFD3]/70 w-full flex items-center justify-between text-[10px] font-bold text-[#5B172E] cursor-pointer"
                              >
                                <span>Open Direct</span>
                                <ChevronRight className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                      {matchingModules.length === 0 && (
                        <div className="col-span-2 text-center py-6 text-xs text-stone-400">
                          No matching module found
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        )}
      </div>

      {waPopupMsg && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100vw-1.5rem)] max-w-md pointer-events-auto">
          <div className="bg-white border-2 border-[#5B172E]/30 rounded-2xl px-4 py-2.5 shadow-2xl flex items-center gap-3 animate-in fade-in slide-in-from-top-4 duration-200">
            <div className="w-10 h-10 rounded-full bg-[#5B172E] text-white flex items-center justify-center font-bold text-xs shrink-0">
              {String(waPopupMsg.recipient_name || waPopupMsg.phone_number || 'WA')
                .trim()
                .slice(0, 2)
                .toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="px-1.5 py-0.5 rounded bg-[#5B172E] text-white text-[9px] font-bold uppercase tracking-wide">
                  WHATSAPP
                </span>
                <span className="text-xs font-bold text-[#431021] truncate">
                  {waPopupMsg.recipient_name || waPopupMsg.phone_number}
                </span>
              </div>
              <div className="text-xs text-stone-600 truncate mt-0.5">
                {String(waPopupMsg.message_content || '').startsWith('http')
                  ? <span className="inline-flex items-center gap-1"><Paperclip className="w-3 h-3 shrink-0 text-[#9B783E]" /><span>Media / Document received</span></span>
                  : waPopupMsg.message_content}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setWaPopupMsg(null);
                handleNavigate('/whatsapp/chat-inbox');
              }}
              className="px-3.5 py-1.5 rounded-full bg-[#5B172E] hover:bg-[#431021] text-white text-xs font-bold shrink-0 cursor-pointer transition-colors"
            >
              Reply →
            </button>
            <button
              type="button"
              onClick={() => setWaPopupMsg(null)}
              className="p-1 rounded-full hover:bg-[#FAF6F0] text-stone-400 hover:text-stone-600 shrink-0 cursor-pointer"
              title="Dismiss"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
