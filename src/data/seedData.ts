import type { ExpenseCategory, ExpenseSource, ExtractedItemSummary } from '../types';

export interface SeedExpense {
  id: string;
  date: string;
  monthKey: string;
  description: string;
  category: ExpenseCategory;
  source: ExpenseSource;
  amount: number;
  weekOfMonth: number;
}

export interface SeedMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timeLabel: string;
  extractedItems: ExtractedItemSummary[];
  extractedTotal: number;
}

export const SAMPLE_EXPENSES: SeedExpense[] = [
  {
    id: 'seed_exp_1',
    date: '31/12/2026',
    monthKey: '2026-12',
    description: 'Supermercado Pão de Açúcar',
    category: 'Alimentação',
    source: 'Via assistente',
    amount: 248.9,
    weekOfMonth: 4,
  },
  {
    id: 'seed_exp_2',
    date: '31/12/2026',
    monthKey: '2026-12',
    description: 'Uber — Centro',
    category: 'Transporte',
    source: 'Via assistente',
    amount: 42.0,
    weekOfMonth: 4,
  },
  {
    id: 'seed_exp_3',
    date: '31/12/2026',
    monthKey: '2026-12',
    description: 'Conta de energia (Enel)',
    category: 'Casa',
    source: 'Via assistente',
    amount: 189.4,
    weekOfMonth: 4,
  },
  {
    id: 'seed_exp_4',
    date: '28/12/2026',
    monthKey: '2026-12',
    description: 'Aluguel + Condomínio',
    category: 'Casa',
    source: 'Recorrente',
    amount: 1450.0,
    weekOfMonth: 3,
  },
  {
    id: 'seed_exp_5',
    date: '27/12/2026',
    monthKey: '2026-12',
    description: 'Hortifruti Vila Madalena',
    category: 'Alimentação',
    source: 'Via assistente',
    amount: 114.3,
    weekOfMonth: 2,
  },
  {
    id: 'seed_exp_6',
    date: '24/12/2026',
    monthKey: '2026-12',
    description: 'Farmácia Droga Raia',
    category: 'Saúde',
    source: 'Via assistente',
    amount: 94.0,
    weekOfMonth: 1,
  },
];

export const SAMPLE_MESSAGES: SeedMessage[] = [
  {
    id: 'seed_msg_1',
    role: 'user',
    content:
      'Oi! Hoje gastei R$ 248,90 no Pão de Açúcar, R$ 42,00 de Uber pro centro e paguei a conta de luz de R$ 189,40.',
    timeLabel: '14:08',
    extractedItems: [],
    extractedTotal: 0,
  },
  {
    id: 'seed_msg_2',
    role: 'assistant',
    content:
      'Anotei os 3 gastos na sua planilha de dezembro e já organizei por categoria:',
    timeLabel: '14:08',
    extractedItems: [
      {
        description: 'Supermercado Pão de Açúcar',
        category: 'Alimentação',
        amount: 248.9,
      },
      {
        description: 'Uber — Centro',
        category: 'Transporte',
        amount: 42.0,
      },
      {
        description: 'Conta de energia (Enel)',
        category: 'Casa',
        amount: 189.4,
      },
    ],
    extractedTotal: 480.3,
  },
];
