import { jsPDF } from 'jspdf';
import {
  evaluatePersonalBudgetMonth,
  formatPersonalCLP,
  formatPersonalMonthLabel,
} from '../finance/personalBudget';
import type { PersonalBudgetState } from '../types/personalBudget';

export function exportPersonalBudgetToPDF(
  state: PersonalBudgetState,
  month: string
): void {
  const evalMonth = evaluatePersonalBudgetMonth(state, month);
  const plan = state.monthPlans[month];
  const monthLabel = formatPersonalMonthLabel(month);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  // Encabezado editorial GROWy
  doc.setFillColor(255, 247, 243);
  doc.rect(0, 0, 210, 36, 'F');
  doc.setTextColor(31, 27, 46);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('GROWy. — Presupuesto Personal para Creadores de Grandes Ideas', 14, 15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(90, 84, 112);
  doc.text(
    `Resumen mensual: ${monthLabel} · Moneda: CLP · Generado: ${new Date().toLocaleDateString('es-CL')}`,
    14,
    23
  );
  doc.text(
    'Objetivo: ordenar tus finanzas personales y proteger la caja de tu pyme.',
    14,
    29
  );

  let y = 46;
  doc.setTextColor(31, 27, 46);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('1. Resumen del mes', 14, y);
  y += 7;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);

  const summaryRows = [
    `Ingresos reales: ${formatPersonalCLP(evalMonth.actualTotalIncome)} (Base planificada: ${formatPersonalCLP(evalMonth.planningBaseIncome)})`,
    `Gastos reales: ${formatPersonalCLP(evalMonth.actualTotalExpenses)} (Planificado: ${formatPersonalCLP(evalMonth.plannedTotalExpenses)})`,
    `Ahorro del mes: ${formatPersonalCLP(evalMonth.actualSavingsMonth)} (Meta mensual: ${formatPersonalCLP(evalMonth.plannedSavingsTarget)})`,
    `Pagos de deudas del mes: ${formatPersonalCLP(evalMonth.actualDebtPaymentsMonth)} (Saldo total: ${formatPersonalCLP(evalMonth.totalDebtBalance)})`,
    `Saldo libre del mes: ${formatPersonalCLP(evalMonth.freeBalanceReal)}`,
    `Fondo de emergencia/estabilización: ${formatPersonalCLP(state.emergencyFundBalance)} (${evalMonth.emergencyCoverageMonths} meses aprox.)`,
  ];

  for (const row of summaryRows) {
    doc.text(`• ${row}`, 16, y);
    y += 5.8;
  }

  if (evalMonth.alerts.length > 0) {
    y += 4;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('2. Alertas clave del mes', 14, y);
    y += 6.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    for (const alert of evalMonth.alerts.slice(0, 5)) {
      const lines = doc.splitTextToSize(`• ${alert.title}: ${alert.message}`, 178);
      if (y + lines.length * 4.6 > 275) {
        doc.addPage();
        y = 18;
      }
      doc.text(lines, 16, y);
      y += lines.length * 4.6 + 1.5;
    }
  }

  y += 4;
  if (y > 240) {
    doc.addPage();
    y = 18;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('3. Planificado vs Real por categoría', 14, y);
  y += 7;

  doc.setFillColor(237, 234, 248);
  doc.rect(14, y - 4.5, 182, 7, 'F');
  doc.setFontSize(8.5);
  doc.text('Categoría', 16, y);
  doc.text('Tipo', 84, y);
  doc.text('Planificado', 110, y);
  doc.text('Real', 138, y);
  doc.text('Diferencia', 164, y);
  y += 6.5;

  doc.setFont('helvetica', 'normal');
  for (const row of evalMonth.categories) {
    if (y > 274) {
      doc.addPage();
      y = 18;
    }
    doc.text(row.category.name.slice(0, 34), 16, y);
    doc.text(row.category.kind === 'fixed' ? 'Fijo' : 'Variable', 84, y);
    doc.text(formatPersonalCLP(row.planned), 110, y);
    doc.text(formatPersonalCLP(row.actual), 138, y);
    const diffLabel = `${row.diffMoney > 0 ? '+' : ''}${formatPersonalCLP(row.diffMoney)} (${row.diffPercent > 0 ? '+' : ''}${row.diffPercent}%)`;
    doc.text(diffLabel, 164, y);
    y += 5.5;
  }

  if (plan?.closeReflection && plan.closeReflection.trim()) {
    y += 6;
    if (y > 255) {
      doc.addPage();
      y = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('4. Cierre de mes — ¿Qué ajustarás el próximo mes?', 14, y);
    y += 6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    const refLines = doc.splitTextToSize(plan.closeReflection.trim(), 180);
    doc.text(refLines, 14, y);
  }

  doc.save(`growy-presupuesto-personal-${month}.pdf`);
}
