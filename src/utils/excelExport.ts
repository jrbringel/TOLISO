import ExcelJS from 'exceljs';
import type { ExpenseRecord } from '../types';
import {
  EXPENSE_CATEGORIES,
  formatMonthFileSlug,
  formatMonthLabel,
  getDaysInMonth,
} from '../types';

const BRL_FORMAT = '"R$" #,##0.00';
const PCT_FORMAT = '0.0%';

const COLOR_PRIMARY = 'FF006493';
const COLOR_PRIMARY_DARK = 'FF005178';
const COLOR_TINT = 'FFE6F2FF';
const COLOR_BORDER = 'FFC0C7D0';
const COLOR_ROW_ALT = 'FFF7F9FE';
const COLOR_TEXT = 'FF191C1F';
const COLOR_MUTED = 'FF40484F';
const COLOR_WHITE = 'FFFFFFFF';

export async function exportExpensesToExcel(params: {
  expenses: ExpenseRecord[];
  monthKey: string;
  monthlyBudget: number;
}): Promise<string> {
  const { expenses, monthKey, monthlyBudget } = params;
  const monthLabel = formatMonthLabel(monthKey);
  const fileName = `Toliso_${formatMonthFileSlug(monthKey)}.xlsx`;
  const daysInMonth = getDaysInMonth(monthKey);

  const wb = new ExcelJS.Workbook();
  wb.creator = 'Toliso';
  wb.created = new Date();

  const wsResumo = wb.addWorksheet('Resumo', {
    views: [{ showGridLines: false }],
  });
  const wsLanc = wb.addWorksheet('Lançamentos', {
    views: [{ state: 'frozen', ySplit: 2, showGridLines: true }],
  });
  const wsSem = wb.addWorksheet('Por Semana', {
    views: [{ showGridLines: false }],
  });

  // ---- Sheet 2: Lançamentos (created first conceptually for formulas) ----
  const lastDataRow = Math.max(3, expenses.length + 2);

  wsLanc.columns = [
    { key: 'date', width: 14 },
    { key: 'description', width: 40 },
    { key: 'category', width: 18 },
    { key: 'source', width: 18 },
    { key: 'week', width: 14 },
    { key: 'amount', width: 18 },
  ];

  wsLanc.mergeCells('A1:F1');
  const lancTitle = wsLanc.getCell('A1');
  lancTitle.value = `Toliso — Lançamentos de ${monthLabel}`;
  lancTitle.font = { name: 'Calibri', size: 14, bold: true, color: { argb: COLOR_WHITE } };
  lancTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_PRIMARY } };
  lancTitle.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  wsLanc.getRow(1).height = 30;

  const lancHeaders = ['Data', 'Descrição', 'Categoria', 'Origem', 'Semana', 'Valor (R$)'];
  const headerRow = wsLanc.getRow(2);
  headerRow.height = 24;
  lancHeaders.forEach((label, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = label;
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: COLOR_PRIMARY_DARK } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_TINT } };
    cell.alignment = {
      vertical: 'middle',
      horizontal: idx === 5 ? 'right' : idx === 4 ? 'center' : 'left',
    };
    cell.border = {
      top: { style: 'thin', color: { argb: COLOR_BORDER } },
      bottom: { style: 'medium', color: { argb: COLOR_PRIMARY } },
      left: { style: 'thin', color: { argb: COLOR_BORDER } },
      right: { style: 'thin', color: { argb: COLOR_BORDER } },
    };
  });

  if (expenses.length === 0) {
    const emptyRow = wsLanc.getRow(3);
    emptyRow.getCell(1).value = '';
    emptyRow.getCell(2).value = 'Sem lançamentos neste mês';
    emptyRow.getCell(6).value = 0;
    emptyRow.getCell(6).numFmt = BRL_FORMAT;
  } else {
    expenses.forEach((exp, idx) => {
      const r = wsLanc.getRow(idx + 3);
      r.height = 21;
      const bg = idx % 2 === 1 ? COLOR_ROW_ALT : COLOR_WHITE;

      r.getCell(1).value = exp.date;
      r.getCell(2).value = exp.description;
      r.getCell(3).value = exp.category;
      r.getCell(4).value = exp.source;
      r.getCell(5).value = `Semana ${Math.min(4, Math.max(1, exp.weekOfMonth))}`;
      r.getCell(6).value = exp.amount;
      r.getCell(6).numFmt = BRL_FORMAT;

      for (let c = 1; c <= 6; c++) {
        const cell = r.getCell(c);
        cell.font = { name: 'Calibri', size: 10.5, color: { argb: COLOR_TEXT } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
        cell.alignment = {
          vertical: 'middle',
          horizontal: c === 6 ? 'right' : c === 5 ? 'center' : 'left',
        };
        cell.border = {
          bottom: { style: 'thin', color: { argb: 'FFE0E2E7' } },
          left: { style: 'thin', color: { argb: 'FFE0E2E7' } },
          right: { style: 'thin', color: { argb: 'FFE0E2E7' } },
        };
      }
    });
  }

  const totalRowIdx = lastDataRow + 1;
  const totalRow = wsLanc.getRow(totalRowIdx);
  totalRow.height = 24;
  wsLanc.mergeCells(`A${totalRowIdx}:E${totalRowIdx}`);
  const totalLabel = totalRow.getCell(1);
  totalLabel.value = 'TOTAL DO MÊS';
  totalLabel.font = { name: 'Calibri', size: 11, bold: true, color: { argb: COLOR_PRIMARY_DARK } };
  totalLabel.alignment = { vertical: 'middle', horizontal: 'right' };
  const totalVal = totalRow.getCell(6);
  totalVal.value = { formula: `SUM(F3:F${lastDataRow})` };
  totalVal.numFmt = BRL_FORMAT;
  totalVal.font = { name: 'Calibri', size: 11, bold: true, color: { argb: COLOR_PRIMARY_DARK } };
  totalVal.alignment = { vertical: 'middle', horizontal: 'right' };
  for (let c = 1; c <= 6; c++) {
    const cell = totalRow.getCell(c);
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_TINT } };
    cell.border = {
      top: { style: 'medium', color: { argb: COLOR_PRIMARY } },
      bottom: { style: 'medium', color: { argb: COLOR_PRIMARY } },
    };
  }

  wsLanc.autoFilter = {
    from: 'A2',
    to: `F${lastDataRow}`,
  };

  // ---- Sheet 1: Resumo ----
  wsResumo.columns = [
    { width: 4 },
    { width: 28 },
    { width: 20 },
    { width: 16 },
    { width: 4 },
  ];

  wsResumo.mergeCells('B2:D2');
  const titleCell = wsResumo.getCell('B2');
  titleCell.value = `Toliso — Resumo Financeiro (${monthLabel})`;
  titleCell.font = { name: 'Calibri', size: 15, bold: true, color: { argb: COLOR_WHITE } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_PRIMARY } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  wsResumo.getRow(2).height = 34;

  wsResumo.getCell('B4').value = 'Indicador';
  wsResumo.getCell('C4').value = 'Valor';
  wsResumo.getCell('D4').value = 'Referência';
  wsResumo.getRow(4).height = 24;
  for (let c = 2; c <= 4; c++) {
    const cell = wsResumo.getRow(4).getCell(c);
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: COLOR_PRIMARY_DARK } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_TINT } };
    cell.alignment = { vertical: 'middle', horizontal: c === 3 ? 'right' : 'left' };
    cell.border = { bottom: { style: 'medium', color: { argb: COLOR_PRIMARY } } };
  }

  const kpiRows: Array<{ label: string; value: ExcelJS.CellValue; fmt?: string; ref: string }> = [
    {
      label: 'Total gasto no mês',
      value: { formula: `'Lançamentos'!F${totalRowIdx}` },
      fmt: BRL_FORMAT,
      ref: monthLabel,
    },
    {
      label: 'Meta mensal definida',
      value: monthlyBudget,
      fmt: BRL_FORMAT,
      ref: 'Orçamento',
    },
    {
      label: 'Saldo do orçamento',
      value: { formula: 'C6-C5' },
      fmt: BRL_FORMAT,
      ref: 'Meta − Total',
    },
    {
      label: 'Média diária',
      value: { formula: `C5/${daysInMonth}` },
      fmt: BRL_FORMAT,
      ref: `${daysInMonth} dias`,
    },
    {
      label: 'Quantidade de lançamentos',
      value: expenses.length === 0 ? 0 : { formula: `COUNTA('Lançamentos'!B3:B${lastDataRow})` },
      fmt: '0',
      ref: 'Registros',
    },
  ];

  kpiRows.forEach((item, idx) => {
    const row = wsResumo.getRow(5 + idx);
    row.height = 22;
    const cLabel = row.getCell(2);
    const cVal = row.getCell(3);
    const cRef = row.getCell(4);

    cLabel.value = item.label;
    cVal.value = item.value;
    if (item.fmt) cVal.numFmt = item.fmt;
    cRef.value = item.ref;

    const bg = idx % 2 === 1 ? COLOR_ROW_ALT : COLOR_WHITE;
    cLabel.font = { name: 'Calibri', size: 11, color: { argb: COLOR_TEXT } };
    cVal.font = { name: 'Calibri', size: 11, bold: true, color: { argb: COLOR_PRIMARY_DARK } };
    cRef.font = { name: 'Calibri', size: 10, color: { argb: COLOR_MUTED } };

    cLabel.alignment = { vertical: 'middle', horizontal: 'left' };
    cVal.alignment = { vertical: 'middle', horizontal: 'right' };
    cRef.alignment = { vertical: 'middle', horizontal: 'left' };

    for (let c = 2; c <= 4; c++) {
      row.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      row.getCell(c).border = { bottom: { style: 'thin', color: { argb: 'FFE0E2E7' } } };
    }
  });

  // Category breakdown table with SUMIF formulas
  wsResumo.getCell('B12').value = 'Categoria';
  wsResumo.getCell('C12').value = 'Total (R$)';
  wsResumo.getCell('D12').value = '% do Total';
  wsResumo.getRow(12).height = 24;
  for (let c = 2; c <= 4; c++) {
    const cell = wsResumo.getRow(12).getCell(c);
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: COLOR_PRIMARY_DARK } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_TINT } };
    cell.alignment = { vertical: 'middle', horizontal: c === 2 ? 'left' : 'right' };
    cell.border = { bottom: { style: 'medium', color: { argb: COLOR_PRIMARY } } };
  }

  EXPENSE_CATEGORIES.forEach((cat, idx) => {
    const rIdx = 13 + idx;
    const row = wsResumo.getRow(rIdx);
    row.height = 21;
    const bg = idx % 2 === 1 ? COLOR_ROW_ALT : COLOR_WHITE;

    row.getCell(2).value = cat;
    row.getCell(3).value = {
      formula: `SUMIF('Lançamentos'!$C$3:$C$${lastDataRow},B${rIdx},'Lançamentos'!$F$3:$F$${lastDataRow})`,
    };
    row.getCell(3).numFmt = BRL_FORMAT;
    row.getCell(4).value = { formula: `IF($C$5=0,0,C${rIdx}/$C$5)` };
    row.getCell(4).numFmt = PCT_FORMAT;

    for (let c = 2; c <= 4; c++) {
      const cell = row.getCell(c);
      cell.font = { name: 'Calibri', size: 10.5, color: { argb: COLOR_TEXT } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cell.alignment = { vertical: 'middle', horizontal: c === 2 ? 'left' : 'right' };
      cell.border = { bottom: { style: 'thin', color: { argb: 'FFE0E2E7' } } };
    }
  });

  const catTotalRow = wsResumo.getRow(13 + EXPENSE_CATEGORIES.length);
  catTotalRow.height = 24;
  catTotalRow.getCell(2).value = 'TOTAL';
  catTotalRow.getCell(3).value = {
    formula: `SUM(C13:C${12 + EXPENSE_CATEGORIES.length})`,
  };
  catTotalRow.getCell(3).numFmt = BRL_FORMAT;
  catTotalRow.getCell(4).value = {
    formula: `SUM(D13:D${12 + EXPENSE_CATEGORIES.length})`,
  };
  catTotalRow.getCell(4).numFmt = PCT_FORMAT;
  for (let c = 2; c <= 4; c++) {
    const cell = catTotalRow.getCell(c);
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: COLOR_PRIMARY_DARK } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_TINT } };
    cell.alignment = { vertical: 'middle', horizontal: c === 2 ? 'left' : 'right' };
    cell.border = {
      top: { style: 'medium', color: { argb: COLOR_PRIMARY } },
      bottom: { style: 'medium', color: { argb: COLOR_PRIMARY } },
    };
  }

  // ---- Sheet 3: Por Semana ----
  wsSem.columns = [
    { width: 4 },
    { width: 20 },
    { width: 20 },
    { width: 16 },
    { width: 4 },
  ];

  wsSem.mergeCells('B2:D2');
  const semTitle = wsSem.getCell('B2');
  semTitle.value = `Gastos por Semana — ${monthLabel}`;
  semTitle.font = { name: 'Calibri', size: 14, bold: true, color: { argb: COLOR_WHITE } };
  semTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_PRIMARY } };
  semTitle.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  wsSem.getRow(2).height = 30;

  wsSem.getCell('B4').value = 'Semana';
  wsSem.getCell('C4').value = 'Total (R$)';
  wsSem.getCell('D4').value = '% do Mês';
  wsSem.getRow(4).height = 24;
  for (let c = 2; c <= 4; c++) {
    const cell = wsSem.getRow(4).getCell(c);
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: COLOR_PRIMARY_DARK } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_TINT } };
    cell.alignment = { vertical: 'middle', horizontal: c === 2 ? 'left' : 'right' };
    cell.border = { bottom: { style: 'medium', color: { argb: COLOR_PRIMARY } } };
  }

  for (let w = 1; w <= 4; w++) {
    const rIdx = 4 + w;
    const row = wsSem.getRow(rIdx);
    row.height = 22;
    const bg = w % 2 === 0 ? COLOR_ROW_ALT : COLOR_WHITE;

    row.getCell(2).value = `Semana ${w}`;
    row.getCell(3).value = {
      formula: `SUMIF('Lançamentos'!$E$3:$E$${lastDataRow},B${rIdx},'Lançamentos'!$F$3:$F$${lastDataRow})`,
    };
    row.getCell(3).numFmt = BRL_FORMAT;
    row.getCell(4).value = { formula: `IF($C$9=0,0,C${rIdx}/$C$9)` };
    row.getCell(4).numFmt = PCT_FORMAT;

    for (let c = 2; c <= 4; c++) {
      const cell = row.getCell(c);
      cell.font = { name: 'Calibri', size: 10.5, color: { argb: COLOR_TEXT } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cell.alignment = { vertical: 'middle', horizontal: c === 2 ? 'left' : 'right' };
      cell.border = { bottom: { style: 'thin', color: { argb: 'FFE0E2E7' } } };
    }
  }

  const semTotalRow = wsSem.getRow(9);
  semTotalRow.height = 24;
  semTotalRow.getCell(2).value = 'TOTAL';
  semTotalRow.getCell(3).value = { formula: 'SUM(C5:C8)' };
  semTotalRow.getCell(3).numFmt = BRL_FORMAT;
  semTotalRow.getCell(4).value = { formula: 'SUM(D5:D8)' };
  semTotalRow.getCell(4).numFmt = PCT_FORMAT;
  for (let c = 2; c <= 4; c++) {
    const cell = semTotalRow.getCell(c);
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: COLOR_PRIMARY_DARK } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_TINT } };
    cell.alignment = { vertical: 'middle', horizontal: c === 2 ? 'left' : 'right' };
    cell.border = {
      top: { style: 'medium', color: { argb: COLOR_PRIMARY } },
      bottom: { style: 'medium', color: { argb: COLOR_PRIMARY } },
    };
  }

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);

  return fileName;
}
