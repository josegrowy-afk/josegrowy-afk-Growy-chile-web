export const PRECIO_ANUAL_EQUILIBRIO = 49990; // Valor plan anual de Equilibrio en CLP (12 meses)
export const PRECIO_LITE_EXCEL = 4990; // Editable: valor pago único de Equilibrio Lite Excel en CLP

export type GrowyProductId = 'equilibrio' | 'equilibrio-lite-excel' | 'presupuesto-personal';

export interface GrowyProductCatalogItem {
  id: GrowyProductId;
  orderNumber: '01' | '02' | '03';
  name: string;
  shortName: string;
  formatLabel: 'Aplicación web' | 'Planilla Excel';
  paymentTypeLabel: 'Suscripción mensual' | 'Pago único' | 'Pago único por período';
  paymentBadgeNote: string;
  annualBadgeLabel?: string;
  annualNoteWhenZero?: string;
  monthlyPriceClp?: number;
  annualPriceClp?: number;
  oneTimePriceClp?: number;
  priceSuffix: string;
  oneLineDescription: string;
  idealFor: string;
  benefits: readonly [string, string, string, string];
  ctaLabel: 'Suscribirme' | 'Comprar';
  hasAnnualToggle?: boolean;
  cartItemMonthlyId?: 'equilibrio_monthly' | 'excel_lite' | 'personal_budget';
  cartItemAnnualId?: 'equilibrio_annual';
  previewTagline: string;
  previewHighlights: readonly string[];
}

export const GROWY_PRODUCTS: readonly GrowyProductCatalogItem[] = [
  {
    id: 'equilibrio',
    orderNumber: '01',
    name: 'Equilibrio',
    shortName: 'Equilibrio',
    formatLabel: 'Aplicación web',
    paymentTypeLabel: 'Pago único por período',
    paymentBadgeNote: 'Pago único por 1 o 12 meses · No se renueva solo',
    annualBadgeLabel: 'Plan anual · $49.990 / año',
    annualNoteWhenZero: 'definir precio',
    monthlyPriceClp: 5990,
    annualPriceClp: PRECIO_ANUAL_EQUILIBRIO,
    priceSuffix: '/ mes',
    oneLineDescription:
      'Control financiero completo en línea para calcular tu punto de equilibrio, proyectar ventas y seguir tu caja real. Incluye gratis Presupuesto Personal para Creadores de Grandes Ideas.',
    idealFor:
      'Ideal para pymes y emprendimientos que quieren orden continuo, proyecciones automáticas y acceso desde computador o celular.',
    benefits: [
      'Incluye GRATIS Presupuesto Personal para Creadores de Grandes Ideas (mensual o anual)',
      'Calcula tu punto de equilibrio, meta de ganancia y compara real vs proyectado',
      'Incluye inventario, cuentas por cobrar/pagar y Analista PYME en simple',
      'Respaldo seguro en la nube para administrar hasta 2 empresas',
    ],
    ctaLabel: 'Suscribirme',
    hasAnnualToggle: true,
    cartItemMonthlyId: 'equilibrio_monthly',
    cartItemAnnualId: 'equilibrio_annual',
    previewTagline: 'Tu panel financiero pyme siempre al día + Presupuesto Personal gratis.',
    previewHighlights: [
      'Al suscribirte mensual o anual obtienes gratis Presupuesto Personal para Creadores de Grandes Ideas',
      'Tablero en vivo con punto de equilibrio, margen de seguridad y caja real',
      'Simulador "¿Y si...?" y asistente "Explícame con peras y manzanas" sin tecnicismos',
    ],
  },
  {
    id: 'equilibrio-lite-excel',
    orderNumber: '02',
    name: 'Equilibrio Lite Excel',
    shortName: 'Equilibrio Lite Excel',
    formatLabel: 'Planilla Excel',
    paymentTypeLabel: 'Pago único',
    paymentBadgeNote: 'Pago único, sin mensualidad',
    oneTimePriceClp: PRECIO_LITE_EXCEL,
    priceSuffix: 'pago único',
    oneLineDescription:
      'Planilla en Excel lista para llenar con 10 hojas ordenadas, semáforos y gráficos automáticos para tu negocio.',
    idealFor:
      'Ideal para negocios que prefieren trabajar en su propio archivo local de Excel sin pagar mensualidades.',
    benefits: [
      '10 hojas conectadas: costos fijos, productos, equilibrio, ventas y caja',
      'Semáforos visuales y gráficos listos apenas ingresas tus datos',
      'Entrega automática en tu correo con licencia personal única',
      'Pago único, sin mensualidades ni suscripciones recurrentes',
    ],
    ctaLabel: 'Comprar',
    hasAnnualToggle: false,
    cartItemMonthlyId: 'excel_lite',
    previewTagline: 'Archivo .xlsx ordenado, sin macros complejas y listo para tu pyme.',
    previewHighlights: [
      '10 pestañas estructuradas desde Inicio hasta Siguiente paso',
      'Soporta hasta 10 productos o servicios con cálculo de margen',
      'Funciona offline en tu computador con Microsoft Excel',
    ],
  },
  {
    id: 'presupuesto-personal',
    orderNumber: '03',
    name: 'Presupuesto Personal para Creadores de Grandes Ideas',
    shortName: 'Presupuesto Personal',
    formatLabel: 'Aplicación web',
    paymentTypeLabel: 'Suscripción mensual',
    paymentBadgeNote: 'Suscripción mensual · Finanzas del dueño',
    monthlyPriceClp: 990,
    priceSuffix: '/ mes',
    oneLineDescription:
      'Ordena tus finanzas personales en CLP y evita retiros improvisados o mezcla de cuentas con tu pyme.',
    idealFor:
      'Ideal para dueños y representantes legales de pymes que necesitan ordenar sus gastos personales y proteger la caja del negocio.',
    benefits: [
      'Asistente inicial paso a paso que arma tu presupuesto CLP al instante',
      'Alerta automática si retiras más de tu sueldo fijo desde la pyme',
      'Control de gastos fijos/variables, fondo de emergencia y deudas por tasa',
      'Cierre de mes guiado en 15 minutos con exportación a PDF',
    ],
    ctaLabel: 'Suscribirme',
    hasAnnualToggle: false,
    cartItemMonthlyId: 'personal_budget',
    previewTagline: 'Separa tu bolsillo personal de la caja de tu empresa sin complicaciones.',
    previewHighlights: [
      'Diagnóstico inicial con 3 fortalezas y 3 alertas en lenguaje cotidiano',
      'Planificación conservadora para ingresos fijos y variables en CLP',
      'Datos guardados directamente en tu dispositivo con respaldo imprimible',
    ],
  },
] as const;

export interface ComparisonMatrixRow {
  label: string;
  equilibrio: boolean | string;
  excelLite: boolean | string;
  personalBudget: boolean | string;
}

export function formatCatalogClp(amount: number): string {
  const safe = Math.max(0, Math.round(Number(amount) || 0));
  return `$${safe.toLocaleString('es-CL')}`;
}

export function buildComparisonRows(): ComparisonMatrixRow[] {
  const annualPriceText =
    PRECIO_ANUAL_EQUILIBRIO > 0
      ? ` o ${formatCatalogClp(PRECIO_ANUAL_EQUILIBRIO)} / año`
      : ' (Anual: definir precio)';

  return [
    {
      label: 'Para quién es',
      equilibrio: 'Pymes que buscan control automático y continuo',
      excelLite: 'Emprendedores que prefieren planilla local manual',
      personalBudget: 'Dueños y representantes legales de pymes',
    },
    {
      label: 'Formato',
      equilibrio: 'Aplicación web',
      excelLite: 'Planilla Excel',
      personalBudget: 'Aplicación web',
    },
    {
      label: 'Tipo de pago',
      equilibrio: 'Mensual: débito automático (cancelable). Anual: pago único 12 meses (no se renueva solo)',
      excelLite: 'Pago único',
      personalBudget: 'Pago único mensual (o gratis con Equilibrio)',
    },
    {
      label: 'Precio',
      equilibrio: `${formatCatalogClp(5990)} / mes${annualPriceText}`,
      excelLite: `${formatCatalogClp(PRECIO_LITE_EXCEL)} pago único`,
      personalBudget: `${formatCatalogClp(990)} / mes`,
    },
    {
      label: 'Punto de equilibrio y metas de venta',
      equilibrio: true,
      excelLite: true,
      personalBudget: false,
    },
    {
      label: 'Proyecciones y seguimiento mensual real',
      equilibrio: true,
      excelLite: true,
      personalBudget: true,
    },
    {
      label: 'Analista PYME e inventario / CxC / CxP',
      equilibrio: true,
      excelLite: false,
      personalBudget: false,
    },
    {
      label: 'Respaldo en la nube hasta 2 empresas',
      equilibrio: true,
      excelLite: false,
      personalBudget: false,
    },
    {
      label: 'Archivo Excel (.xlsx) sin mensualidades',
      equilibrio: false,
      excelLite: true,
      personalBudget: false,
    },
    {
      label: 'Presupuesto Personal para Creadores de Grandes Ideas',
      equilibrio: 'Incluido GRATIS (mensual y anual)',
      excelLite: false,
      personalBudget: true,
    },
    {
      label: 'Alertas de retiros desde la pyme y deudas personales',
      equilibrio: 'Incluido GRATIS (mensual y anual)',
      excelLite: false,
      personalBudget: true,
    },
  ];
}

export type QuizFormatAnswer = 'app' | 'excel';
export type QuizPaymentAnswer = 'mensual' | 'unico';
export type QuizScopeAnswer = 'empresa' | 'personal';

export interface ProductRecommendationResult {
  productId: GrowyProductId;
  reason: string;
}

export function recommendGrowyProduct(answers: {
  format: QuizFormatAnswer | null;
  payment: QuizPaymentAnswer | null;
  scope: QuizScopeAnswer | null;
}): ProductRecommendationResult | null {
  if (!answers.format || !answers.payment || !answers.scope) {
    return null;
  }

  if (answers.scope === 'personal') {
    const extraNote =
      answers.format === 'excel' || answers.payment === 'unico'
        ? ' Aunque marcaste planilla o pago único, para finanzas personales del dueño nuestra herramienta dedicada es esta aplicación web mensual de $990/mes.'
        : '';
    return {
      productId: 'presupuesto-personal',
      reason:
        'Está diseñado específicamente para dueños y representantes legales de pymes que quieren ordenar sus gastos personales en CLP y frenar retiros improvisados desde el negocio.' +
        extraNote,
    };
  }

  if (answers.format === 'excel' || answers.payment === 'unico') {
    const extraNote =
      answers.format === 'app' && answers.payment === 'unico'
        ? ' Como prefieres pagar una sola vez sin mensualidades, Equilibrio Lite Excel es la opción de pago único.'
        : answers.format === 'excel' && answers.payment === 'mensual'
          ? ' Como elegiste planilla en Excel, pagas una sola vez y queda tuya para siempre.'
          : '';
    return {
      productId: 'equilibrio-lite-excel',
      reason:
        'Te entrega 10 hojas ordenadas en Excel con semáforos y gráficos mediante un solo pago, sin suscripción mensual.' +
        extraNote,
    };
  }

  return {
    productId: 'equilibrio',
    reason:
      'Buscas una aplicación web para gestionar tu empresa: puedes elegir mensual con débito automático cancelable cuando quieras o anual en pago único por 12 meses (sin renovación automática), con punto de equilibrio automático, flujo real vs proyectado, inventario y Analista PYME.',
  };
}
