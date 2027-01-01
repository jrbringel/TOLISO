import type { Timestamp } from 'firebase/firestore';

export const EXPENSE_CATEGORIES = [
  'Alimentação',
  'Casa',
  'Transporte',
  'Saúde',
  'Lazer',
  'Outros',
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const EXPENSE_SOURCES = ['Via assistente', 'Manual', 'Recorrente'] as const;

export type ExpenseSource = (typeof EXPENSE_SOURCES)[number];

export const CATEGORY_CHART_COLORS: Record<ExpenseCategory, string> = {
  Casa: '#006493',
  Alimentação: '#7CC4FA',
  Transporte: '#E07A5F',
  Saúde: '#2A9D8F',
  Lazer: '#65CEBF',
  Outros: '#707880',
};

export const LIMITS = {
  DISPLAY_NAME_MAX: 100,
  PLAN_LABEL_MAX: 60,
  DESCRIPTION_MAX: 160,
  CONTENT_MAX: 2000,
  TIME_LABEL_MAX: 20,
  MAX_EXTRACTED_ITEMS: 10,
  MAX_AMOUNT: 1000000,
  MAX_BUDGET: 10000000,
} as const;

export const DEFAULT_MONTH_KEY = '2026-12';
export const DEFAULT_MONTH_LABEL = 'Dezembro 2026';
export const DEFAULT_TODAY_BR = '31/12/2026';
export const DEFAULT_BUDGET = 5000;

export interface UserProfile {
  ownerId: string;
  displayName: string;
  planLabel: string;
  monthlyBudget: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ExpenseRecord {
  id: string;
  ownerId: string;
  date: string; // DD/MM/YYYY
  monthKey: string; // YYYY-MM
  description: string;
  category: ExpenseCategory;
  source: ExpenseSource;
  amount: number;
  weekOfMonth: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ExtractedItemSummary {
  description: string;
  category: ExpenseCategory;
  amount: number;
}

export interface ParsedAssistantItem {
  description: string;
  category: ExpenseCategory;
  amount: number;
  date?: string;
}

export interface ChatMessageRecord {
  id: string;
  ownerId: string;
  role: 'user' | 'assistant';
  content: string;
  timeLabel: string;
  extractedItems: ExtractedItemSummary[];
  extractedTotal: number;
  createdAt?: Timestamp | null;
}

export interface AttachedReceipt {
  name: string;
  mimeType: string;
  base64: string;
  previewDataUrl: string;
  originalSizeBytes: number;
  compressedSizeBytes: number;
}

export interface PendingDuplicateReview {
  userText: string;
  assistantReply: string;
  monthKey: string;
  duplicateItems: ParsedAssistantItem[];
  savedCount: number;
}

export interface AssistantJobBanner {
  status: 'idle' | 'processing' | 'success' | 'error' | 'duplicate';
  message: string;
  monthKey?: string;
}

export type AppRoute = 'assistente' | 'planilha' | 'dashboard';

const MONTH_NAMES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
] as const;

export function formatMonthLabel(monthKey: string): string {
  const match = /^([0-9]{4})-([0-9]{2})$/.exec(monthKey);
  if (!match) return DEFAULT_MONTH_LABEL;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const name = MONTH_NAMES_PT[monthIdx] ?? 'Dezembro';
  return `${name} ${year}`;
}

export function formatMonthFileSlug(monthKey: string): string {
  return formatMonthLabel(monthKey)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '_');
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const match = /^([0-9]{4})-([0-9]{2})$/.exec(monthKey);
  if (!match) return DEFAULT_MONTH_KEY;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const date = new Date(year, monthIdx + delta, 1);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getDaysInMonth(monthKey: string): number {
  const match = /^([0-9]{4})-([0-9]{2})$/.exec(monthKey);
  if (!match) return 31;
  return new Date(Number(match[1]), Number(match[2]), 0).getDate();
}

export function getDefaultDateForMonth(monthKey: string): string {
  if (monthKey === DEFAULT_MONTH_KEY) return DEFAULT_TODAY_BR;
  const match = /^([0-9]{4})-([0-9]{2})$/.exec(monthKey);
  if (!match) return DEFAULT_TODAY_BR;
  const days = getDaysInMonth(monthKey);
  return `${String(days).padStart(2, '0')}/${match[2]}/${match[1]}`;
}

export function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatCompactNumber(value: number): string {
  return Math.round(value).toLocaleString('pt-BR');
}

export function parseBrAmount(raw: string): number {
  const cleaned = raw.replace(/R\$/gi, '').replace(/\s+/g, '').trim();
  if (!cleaned) return NaN;
  const normalized = cleaned.includes(',')
    ? cleaned.replace(/\./g, '').replace(',', '.')
    : cleaned;
  const num = Number(normalized);
  return Number.isFinite(num) ? Math.round(num * 100) / 100 : NaN;
}

export function getMonthKeyFromBrDate(dateBr: string): string {
  const match = /^([0-9]{2})\/([0-9]{2})\/([0-9]{4})$/.exec(dateBr.trim());
  if (!match) return DEFAULT_MONTH_KEY;
  return `${match[3]}-${match[2]}`;
}

export function getWeekOfMonthFromBrDate(dateBr: string): number {
  const match = /^([0-9]{2})\/([0-9]{2})\/([0-9]{4})$/.exec(dateBr.trim());
  if (!match) return 4;
  const day = Number(match[1]);
  if (day <= 7) return 1;
  if (day <= 14) return 2;
  if (day <= 21) return 3;
  return 4;
}

export function compareBrDates(a: string, b: string): number {
  const toNum = (d: string) => {
    const m = /^([0-9]{2})\/([0-9]{2})\/([0-9]{4})$/.exec(d.trim());
    if (!m) return 0;
    return Number(`${m[3]}${m[2]}${m[1]}`);
  };
  return toNum(a) - toNum(b);
}

export function normalizeTextForDedup(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function isDuplicateExpense(
  candidate: { description: string; amount: number; date: string },
  existing: ExpenseRecord[],
): boolean {
  const candDesc = normalizeTextForDedup(candidate.description);
  const candAmount = candidate.amount.toFixed(2);
  return existing.some((row) => {
    if (row.date !== candidate.date) return false;
    if (row.amount.toFixed(2) !== candAmount) return false;
    const rowDesc = normalizeTextForDedup(row.description);
    if (!candDesc || !rowDesc) return true;
    return rowDesc === candDesc || rowDesc.includes(candDesc) || candDesc.includes(rowDesc);
  });
}

export function getCurrentTimeLabel(): string {
  const now = new Date();
  return now.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'MC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function sanitizeIdSegment(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}
