import { describe, expect, it } from 'vitest';

import type { SnapshotField, ZakatForm } from '../types';
import { NISAB_GRAMS, calculateSnapshot, calculateZakat, formatNaira, numberValue } from './finance';

const GOLD_PRICE = 100_000;
const SILVER_PRICE = 1_000;
const GOLD_NISAB = NISAB_GRAMS.gold * GOLD_PRICE;
const SILVER_NISAB = NISAB_GRAMS.silver * SILVER_PRICE;

const zakatForm = (overrides: Partial<ZakatForm> = {}): ZakatForm => ({
  cash: '',
  bank: '',
  goldGrams: '',
  goldPurity: '1',
  silverGrams: '',
  silverPurity: '1',
  inventory: '',
  investments: '',
  debt: '',
  goldPrice: String(GOLD_PRICE),
  silverPrice: String(SILVER_PRICE),
  ...overrides,
});

describe('numberValue', () => {
  it('parses numeric strings and numbers', () => {
    expect(numberValue('1500.5')).toBe(1500.5);
    expect(numberValue(42)).toBe(42);
  });

  it('treats empty or invalid input as zero', () => {
    expect(numberValue('')).toBe(0);
    expect(numberValue('abc')).toBe(0);
  });

  it('never returns a negative amount', () => {
    expect(numberValue('-200')).toBe(0);
  });
});

describe('formatNaira', () => {
  it('rounds to whole naira and groups thousands', () => {
    expect(formatNaira(1234567.6)).toBe('₦1,234,568');
  });

  it('formats invalid values as zero', () => {
    expect(formatNaira(Number.NaN)).toBe('₦0');
  });
});

describe('calculateZakat', () => {
  it('owes nothing below the gold Nisab', () => {
    const result = calculateZakat(zakatForm({ cash: String(GOLD_NISAB - 1) }));

    expect(result.eligible).toBe(false);
    expect(result.due).toBe(0);
    expect(result.nisab).toBeCloseTo(GOLD_NISAB);
  });

  it('is due once wealth reaches the Nisab exactly', () => {
    const result = calculateZakat(zakatForm({ cash: String(GOLD_NISAB) }));

    expect(result.eligible).toBe(true);
    expect(result.due).toBeCloseTo(GOLD_NISAB * 0.025);
  });

  it('adds every asset type and charges 2.5% of the total', () => {
    const result = calculateZakat(
      zakatForm({ cash: '4000000', bank: '3000000', inventory: '2000000', investments: '1000000' }),
    );

    expect(result.total).toBe(10_000_000);
    expect(result.due).toBe(250_000);
  });

  it('subtracts short-term debts before checking the Nisab', () => {
    const result = calculateZakat(zakatForm({ cash: String(GOLD_NISAB + 500_000), debt: '1000000' }));

    expect(result.total).toBeCloseTo(GOLD_NISAB - 500_000);
    expect(result.eligible).toBe(false);
  });

  it('never reports negative wealth when debts exceed assets', () => {
    const result = calculateZakat(zakatForm({ cash: '1000', debt: '5000' }));

    expect(result.total).toBe(0);
    expect(result.due).toBe(0);
  });

  it('values gold and silver by weight, purity and price per gram', () => {
    const result = calculateZakat(
      zakatForm({ goldGrams: '10', goldPurity: '0.75', silverGrams: '100', silverPurity: '0.925' }),
    );

    expect(result.goldValue).toBe(10 * 0.75 * GOLD_PRICE);
    expect(result.silverValue).toBeCloseTo(100 * 0.925 * SILVER_PRICE);
    expect(result.total).toBeCloseTo(result.goldValue + result.silverValue);
  });

  it('falls back to 22K gold and sterling silver when purity is left blank', () => {
    const result = calculateZakat(zakatForm({ goldGrams: '10', goldPurity: '', silverGrams: '10', silverPurity: '' }));

    expect(result.goldValue).toBeCloseTo(10 * 0.9167 * GOLD_PRICE);
    expect(result.silverValue).toBeCloseTo(10 * 0.925 * SILVER_PRICE);
  });

  it('uses the silver price and weight for the silver standard', () => {
    const cash = String(SILVER_NISAB + 1);
    const silver = calculateZakat(zakatForm({ cash }), 'silver');
    const gold = calculateZakat(zakatForm({ cash }), 'gold');

    expect(silver.standard).toBe('silver');
    expect(silver.nisab).toBeCloseTo(SILVER_NISAB);
    expect(silver.eligible).toBe(true);
    expect(gold.eligible).toBe(false);
  });
});

describe('calculateSnapshot', () => {
  const field = (id: string, kind: SnapshotField['kind'], value: string): SnapshotField => ({
    id,
    label: id,
    kind,
    value,
  });

  it('totals each kind of field and works out the monthly surplus', () => {
    const result = calculateSnapshot({
      fields: [
        field('salary', 'income', '500000'),
        field('side', 'income', '100000'),
        field('rent', 'expense', '200000'),
        field('food', 'expense', '150000'),
        field('emergency', 'savings', '300000'),
      ],
    });

    expect(result.income).toBe(600_000);
    expect(result.expenses).toBe(350_000);
    expect(result.savings).toBe(300_000);
    expect(result.monthlySurplus).toBe(250_000);
    expect(result.available).toBe(550_000);
  });

  it('shows a negative surplus when spending is more than income', () => {
    const result = calculateSnapshot({
      fields: [field('salary', 'income', '100000'), field('rent', 'expense', '150000')],
    });

    expect(result.monthlySurplus).toBe(-50_000);
    expect(result.available).toBe(-50_000);
  });

  it('ignores blank and invalid values', () => {
    const result = calculateSnapshot({
      fields: [field('salary', 'income', ''), field('rent', 'expense', 'n/a')],
    });

    expect(result.income).toBe(0);
    expect(result.expenses).toBe(0);
  });
});
