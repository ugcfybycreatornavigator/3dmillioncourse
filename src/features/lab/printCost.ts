export type Numeric = number | string;
export interface Filament {
  type: string;
  grams: Numeric;
  pricePerKg: Numeric;
}
export const currencies = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'AUD', 'CAD'] as const;
export interface PrintSettings {
  currency: (typeof currencies)[number];
  electricityMode: 'simple' | 'advanced';
  ratePerHour: Numeric;
  powerWatts: Numeric;
  tariff: Numeric;
  printerPrice: Numeric;
  lifeMonths: Numeric;
  failurePercent: Numeric;
  packaging: Numeric;
  multiplier: Numeric;
}
export interface PrintInput {
  product: string;
  nozzle: Numeric;
  hours: Numeric;
  minutes: Numeric;
  materials: Filament[];
  finalPrice: Numeric | null;
  settings: PrintSettings;
}

export function defaultSettings(): PrintSettings {
  return {
    currency: 'INR',
    electricityMode: 'simple',
    ratePerHour: 0.85,
    powerWatts: 150,
    tariff: 8,
    printerPrice: 70000,
    lifeMonths: 36,
    failurePercent: 20,
    packaging: 85,
    multiplier: 6,
  };
}
export function defaultPrint(): PrintInput {
  return {
    product: 'Calendar with Headphone Stand',
    nozzle: 0.4,
    hours: 10,
    minutes: 55,
    materials: [{ type: 'PLA Pro+', grams: 261, pricePerKg: 550 }],
    finalPrice: '',
    settings: defaultSettings(),
  };
}

export interface MaterialResult {
  grams: number;
  filamentCostPerGram: number;
  cost: number;
}
export interface PrintResult {
  materials: MaterialResult[];
  totalObjectWeight: number;
  printTimeMinutes: number;
  printTimeHours: number;
  materialCost: number;
  electricityRatePerHour: number;
  electricityCost: number;
  printerLifeMinutes: number;
  machineWearPerMinute: number;
  machineWearCost: number;
  productCost: number;
  costAfterFailures: number;
  failureAllowance: number;
  packagingAndShippingCost: number;
  landedCost: number;
  suggestedSellingPrice: number;
  earningsPerPrintHour: number;
  finalSellingPrice: number | null;
  profitPerUnit: number | null;
  profitMarginPercentage: number | null;
  dailyProductionCapacity: number;
}
export interface Calculation {
  errors: Record<string, string>;
  result: PrintResult | null;
  materialRows: (MaterialResult | null)[];
}

export function calculatePrintCost(input: PrintInput): Calculation {
  const errors: Record<string, string> = {};
  function numeric(key: string, value: unknown, positive = false): number {
    const n =
      typeof value === 'string' && /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim())
        ? Number(value)
        : value;
    if (typeof n !== 'number' || !Number.isFinite(n)) {
      errors[key] = 'Enter a valid number.';
      return NaN;
    }
    if (n < 0 || (positive && n === 0))
      errors[key] = positive ? 'Enter a value greater than zero.' : 'Enter zero or more.';
    return n;
  }
  const s = input.settings;
  if (!input.product?.trim()) errors.product = 'Enter a product name.';
  numeric('nozzle', input.nozzle, true);
  const hours = numeric('hours', input.hours);
  const minutes = numeric('minutes', input.minutes);
  if (!errors.hours && !Number.isSafeInteger(hours)) errors.hours = 'Use whole hours.';
  if (!errors.minutes && (!Number.isSafeInteger(minutes) || minutes >= 60))
    errors.minutes = 'Use whole minutes from 0 to 59.';
  const printTimeMinutes = hours * 60 + minutes;
  if (!errors.hours && !errors.minutes) {
    if (!Number.isSafeInteger(printTimeMinutes)) errors.hours = 'Duration is too large.';
    else if (printTimeMinutes <= 0) errors.minutes = 'Enter a duration greater than zero.';
  }
  if (!currencies.includes(s.currency)) errors.currency = 'Select a currency.';
  if (!['simple', 'advanced'].includes(s.electricityMode))
    errors.electricityMode = 'Select an electricity mode.';
  const electricityRatePerHour =
    s.electricityMode === 'advanced'
      ? (numeric('powerWatts', s.powerWatts) / 1000) * numeric('tariff', s.tariff)
      : numeric('ratePerHour', s.ratePerHour);
  const printerPrice = numeric('printerPrice', s.printerPrice);
  const lifeMonths = numeric('lifeMonths', s.lifeMonths, true);
  const failure = numeric('failurePercent', s.failurePercent);
  if (failure >= 100) errors.failurePercent = 'Use a failure rate below 100%.';
  const multiplier = numeric('multiplier', s.multiplier, true);
  const packagingAndShippingCost = numeric('packaging', s.packaging);
  if (!input.materials.length) errors.materials = 'Add at least one material.';
  const materialRows = input.materials.map((entry, i) => {
    if (!entry.type?.trim()) errors['type' + i] = 'Enter a filament type.';
    const grams = numeric('grams' + i, entry.grams, true);
    const filamentCostPerGram = numeric('price' + i, entry.pricePerKg) / 1000;
    const cost = grams * filamentCostPerGram;
    if (!errors['grams' + i] && !errors['price' + i] && !Number.isFinite(cost))
      errors['price' + i] = 'Material cost is too large.';
    return errors['grams' + i] || errors['price' + i] ? null : { grams, filamentCostPerGram, cost };
  });
  const missing = input.finalPrice == null || input.finalPrice === '';
  const price = missing ? null : numeric('finalPrice', input.finalPrice, true);
  const finalSellingPrice = errors.finalPrice ? null : price;
  if (Object.keys(errors).some((k) => k !== 'finalPrice'))
    return { result: null, errors, materialRows };
  const materials = materialRows.filter((row): row is MaterialResult => row !== null);
  const totalObjectWeight = materials.reduce((sum, m) => sum + m.grams, 0);
  const materialCost = materials.reduce((sum, m) => sum + m.cost, 0);
  const printTimeHours = printTimeMinutes / 60;
  const electricityCost = printTimeHours * electricityRatePerHour;
  const printerLifeMinutes = lifeMonths * 30 * 24 * 60;
  const machineWearPerMinute = printerPrice / printerLifeMinutes;
  const machineWearCost = printTimeMinutes * machineWearPerMinute;
  const productCost = materialCost + electricityCost + machineWearCost;
  const costAfterFailures = productCost / (1 - failure / 100);
  const landedCost = costAfterFailures + packagingAndShippingCost;
  const suggestedSellingPrice = costAfterFailures * multiplier;
  const profitPerUnit = finalSellingPrice === null ? null : finalSellingPrice - landedCost;
  const result: PrintResult = {
    materials,
    totalObjectWeight,
    materialCost,
    printTimeMinutes,
    printTimeHours,
    electricityRatePerHour,
    electricityCost,
    printerLifeMinutes,
    machineWearPerMinute,
    machineWearCost,
    productCost,
    costAfterFailures,
    failureAllowance: costAfterFailures - productCost,
    packagingAndShippingCost,
    landedCost,
    suggestedSellingPrice,
    earningsPerPrintHour: suggestedSellingPrice / printTimeHours,
    finalSellingPrice,
    profitPerUnit,
    profitMarginPercentage:
      profitPerUnit === null || finalSellingPrice === null
        ? null
        : (profitPerUnit / finalSellingPrice) * 100,
    dailyProductionCapacity: Math.floor(1440 / printTimeMinutes),
  };
  if (Object.values(result).some((n) => typeof n === 'number' && !Number.isFinite(n))) {
    errors.range =
      'These values exceed the calculator’s range. Reduce the amounts or check the duration and rates.';
    return { result: null, errors, materialRows };
  }
  return { result, errors, materialRows };
}

export function formatPrice(
  value: number | null | undefined,
  currency: PrintSettings['currency'],
): string {
  if (value == null || !Number.isFinite(value) || !currencies.includes(currency)) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

// Old saves have a batch shipping charge and decimal hours. Preserve compatible inputs only.
export function restorePrint(
  fields: PrintInput | Record<string, Numeric>,
  title: string,
): PrintInput {
  if (Array.isArray(fields.materials) && typeof fields.settings === 'object')
    return fields as PrintInput;
  const old = fields as Record<string, Numeric>;
  const total = Number(old.printHours) * 60;
  const quantity = Number(old.quantity);
  return {
    ...defaultPrint(),
    product: title,
    hours: Math.floor(total / 60),
    minutes: total % 60,
    materials: [{ type: '', grams: old.filamentGrams, pricePerKg: old.filamentCostPerKg }],
    finalPrice: old.sellingPrice || '',
    settings: {
      ...defaultSettings(),
      electricityMode: 'advanced',
      powerWatts: old.printerWatts,
      tariff: old.electricityRate,
      packaging: quantity > 0 ? Number(old.packaging) + Number(old.shipping) / quantity : '',
    },
  };
}
