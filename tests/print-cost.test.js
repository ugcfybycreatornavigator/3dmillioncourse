import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculatePrintCost,
  defaultPrint,
  defaultSettings,
  formatPrice,
  restorePrint,
} from '../src/features/lab/printCost.ts';

function run(input = {}, settings = {}) {
  const defaults = defaultPrint();
  return calculatePrintCost({
    ...defaults,
    ...input,
    settings: { ...defaults.settings, ...settings },
  });
}
const close = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 1e-10, `${actual} vs ${expected}`);
for (const [name, grams, time, full, display] of [
  [
    'Calendar with Headphone Stand',
    261,
    655,
    [
      182.31090534979424, 227.8886316872428, 312.88863168724276, 1367.3317901234568,
      125.25176703420978,
    ],
    ['₹182.31', '₹227.89', '₹312.89', '₹1,367.33', '₹125.25'],
  ],
  [
    'Rotating Clock',
    67,
    270,
    [
      52.82777777777778, 66.03472222222223, 151.03472222222223, 396.20833333333337,
      88.0462962962963,
    ],
    ['₹52.83', '₹66.03', '₹151.03', '₹396.21', '₹88.05'],
  ],
  [
    'Standing Calendar',
    301,
    515,
    [
      196.0261316872428, 245.0326646090535, 330.03266460905354, 1470.195987654321,
      171.28496943545488,
    ],
    ['₹196.03', '₹245.03', '₹330.03', '₹1,470.20', '₹171.28'],
  ],
]) {
  test(name + ' full precision and formatted INR', () => {
    const { result: r, errors } = run({
      product: name,
      hours: Math.floor(time / 60),
      minutes: time % 60,
      materials: [{ type: 'PLA Pro+', grams, pricePerKg: 550 }],
    });
    assert.deepEqual(errors, {});
    assert.equal(r.printTimeMinutes, time);
    const values = [
      r.productCost,
      r.costAfterFailures,
      r.landedCost,
      r.suggestedSellingPrice,
      r.earningsPerPrintHour,
    ];
    values.forEach((v, i) => close(v, full[i]));
    assert.deepEqual(
      values.map((n) => formatPrice(n, 'INR')),
      display,
    );
  });
}
test('manufacturing details, hourly revenue, margin and capacity', () => {
  const r = run({ finalPrice: '1299' }).result;
  close(r.materials[0].filamentCostPerGram, 0.55);
  close(r.materialCost, 143.55);
  close(r.electricityCost, 9.279166666666667);
  close(r.machineWearPerMinute, 70000 / 1555200);
  close(r.machineWearCost, 29.481738683127574);
  close(r.profitPerUnit, 986.1113683127572);
  close(r.profitMarginPercentage, 75.91311534355329);
  assert.equal(r.profitMarginPercentage.toFixed(2), '75.91');
  assert.deepEqual(
    [r.materialCost, r.electricityCost, r.machineWearCost, r.profitPerUnit].map((n) =>
      formatPrice(n, 'INR'),
    ),
    ['₹143.55', '₹9.28', '₹29.48', '₹986.11'],
  );
  assert.equal(r.dailyProductionCapacity, 2);
  assert.equal(run({ hours: 24, minutes: 1 }).result.dailyProductionCapacity, 0);
});
for (const [key, value] of Object.entries({ hours: '', minutes: '', nozzle: 0, product: ' ' })) {
  test('reject invalid ' + key, () => assert.ok(run({ [key]: value }).errors[key]));
}
test('duration, malformed numbers, blanks, range and overflow', () => {
  for (const [hours, minutes] of [
    [0, 0],
    ['', ''],
    [0, -1],
    [-1, 0],
    [1, 60],
    [1.5, 20],
    [0, 0.3],
    [NaN, 0],
    [Infinity, 0],
    ['0xff', 0],
    ['  ', 2],
    [null, 2],
  ])
    assert.equal(run({ hours, minutes }).result, null);
  assert.equal(run({ hours: '1', minutes: '05' }).result.printTimeMinutes, 65);
  assert.equal(run({}, { multiplier: Number.MAX_VALUE }).result, null);
  for (const n of [Infinity, NaN, null, undefined]) assert.equal(formatPrice(n, 'INR'), '—');
});
for (const [key, bad] of Object.entries({
  failurePercent: [-1, 100, 101],
  lifeMonths: [0, -1],
  printerPrice: [-1],
  packaging: [-1],
  multiplier: [0, -1],
  ratePerHour: [-1],
  powerWatts: [-1],
  tariff: [-1],
})) {
  test('validate ' + key, () => {
    for (const value of [...bad, '', Infinity, NaN, 'abc']) {
      const calc = run(
        {},
        {
          electricityMode: ['powerWatts', 'tariff'].includes(key) ? 'advanced' : 'simple',
          [key]: value,
        },
      );
      assert.ok(calc.errors[key]);
      assert.equal(calc.result, null);
    }
  });
}
test('filament validation and independent material totals', () => {
  const a = { grams: 100, pricePerKg: 500, type: 'PLA' };
  for (const materials of [
    [],
    [{ ...a, grams: -1 }],
    [{ ...a, grams: 0 }],
    [{ ...a, pricePerKg: -1 }],
    [{ ...a, type: '' }],
  ])
    assert.equal(run({ materials }).result, null);
  const r = run({ materials: [a, { grams: 10.5, pricePerKg: 1200, type: 'PETG' }] }).result;
  assert.equal(r.totalObjectWeight, 110.5);
  close(r.materialCost, 62.6);
  assert.equal(r.electricityCost, run().result.electricityCost);
  assert.equal(r.machineWearCost, run().result.machineWearCost);
  assert.deepEqual(
    run({ nozzle: 0.6, materials: [{ ...defaultPrint().materials[0], type: 'ABS' }] }).result,
    run().result,
  );
});
test('only selected electricity mode contributes', () => {
  close(run({}, { ratePerHour: 1.7, powerWatts: -1 }).result.electricityCost, (655 / 60) * 1.7);
  const r = run(
    {},
    { electricityMode: 'advanced', ratePerHour: '', powerWatts: 150, tariff: 8 },
  ).result;
  close(r.electricityRatePerHour, 1.2);
  close(r.electricityCost, 13.1);
});
test('zero failures, custom multiplier, printer price and packaging', () => {
  const r = run(
    {},
    { failurePercent: 0, printerPrice: 35000, multiplier: 4, packaging: 40 },
  ).result;
  assert.equal(r.costAfterFailures, r.productCost);
  close(r.machineWearCost, run().result.machineWearCost / 2);
  close(r.landedCost, r.productCost + 40);
  close(r.suggestedSellingPrice, r.productCost * 4);
  assert.equal(
    run({}, { packaging: 0 }).result.suggestedSellingPrice,
    run().result.suggestedSellingPrice,
  );
});
test('profit can be negative, absent and invalid prices never produce a margin', () => {
  for (const finalPrice of [null, '', undefined, 0, -1, 'abc', Infinity]) {
    const { result: r, errors } = run({ finalPrice });
    assert.equal(r.profitPerUnit, null);
    assert.equal(r.profitMarginPercentage, null);
    assert.equal(r.suggestedSellingPrice, run().result.suggestedSellingPrice);
    if (finalPrice != null && finalPrice !== '') assert.ok(errors.finalPrice);
  }
  const r = run({ finalPrice: 100 }).result;
  close(r.profitPerUnit, -212.88863168724276);
  close(r.profitMarginPercentage, -212.88863168724276);
});
test('fresh settings, currency and legacy decimal hours with batch shipping', () => {
  const changed = defaultPrint();
  changed.settings.failurePercent = 40;
  changed.settings = defaultSettings();
  assert.deepEqual(changed, defaultPrint());
  assert.equal(formatPrice(1234.5, 'USD'), '$1,234.50');
  const restored = restorePrint(
    {
      printHours: 1.5,
      quantity: 4,
      packaging: 10,
      shipping: 80,
      filamentGrams: 200,
      filamentCostPerKg: 600,
      sellingPrice: 333,
      printerWatts: 130,
      electricityRate: 9,
    },
    'Saved',
  );
  assert.equal(restored.settings.packaging, 30);
  assert.equal(restored.hours, 1);
  assert.equal(restored.minutes, 30);
  assert.equal(restored.materials[0].grams, 200);
  assert.deepEqual(restorePrint(changed, 'Saved'), changed);
});
