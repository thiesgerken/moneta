import { describe, expect, it } from 'vitest';
import { formatCents, formatDecimal, formatPercent, parseCents, parseDecimal } from './decimals';

describe('parseDecimal', () => {
	it('reads a decimal comma', () => {
		expect(parseDecimal('48,96')).toBe(48.96);
		expect(parseDecimal('-48,96')).toBe(-48.96);
		expect(parseDecimal('48')).toBe(48);
		expect(parseDecimal(' 0,5 ')).toBe(0.5);
	});

	it('reads a dot as a thousands separator, where it can be one', () => {
		expect(parseDecimal('1.234,56')).toBe(1234.56);
		expect(parseDecimal('1.234')).toBe(1234);
		expect(parseDecimal('-1.234.567')).toBe(-1234567);
	});

	// each of these would be a plausible number if it were guessed at, and not always the right one
	it.each(['48.96', '0.500', '1.23', '1234.567', '1.234.56', '1,234.56', '1,2,3'])(
		'refuses %s',
		(typed) => expect(parseDecimal(typed)).toBeNaN()
	);

	it.each([undefined, '', '  ', '-', ',', '48,', ',5', '1e3', '0x10', 'Infinity', '48,96 €'])(
		'refuses %s, which is not a number',
		(typed) => expect(parseDecimal(typed)).toBeNaN()
	);
});

describe('parseCents', () => {
	it('gives whole cents', () => {
		expect(parseCents('48,96')).toBe(4896);
		expect(parseCents('-1.234,5')).toBe(-123450);
		// 1.15 * 100 is 114.99999999999999
		expect(parseCents('1,15')).toBe(115);
		expect(parseCents('0')).toBe(0);
	});

	it('refuses fractions of a cent, which is what 1,234 for a thousand would be', () => {
		expect(parseCents('1,234')).toBeNaN();
	});

	it('refuses what is not a number', () => {
		expect(parseCents('48.96')).toBeNaN();
		expect(parseCents('')).toBeNaN();
		expect(parseCents(undefined)).toBeNaN();
	});
});

describe('formatting a field', () => {
	it('writes amounts with a comma, two decimals and no thousands separator', () => {
		expect(formatCents(123456)).toBe('1234,56');
		expect(formatCents(-4896)).toBe('-48,96');
		expect(formatCents(500)).toBe('5,00');
	});

	it('writes other numbers with the decimals they have', () => {
		expect(formatDecimal(1)).toBe('1');
		expect(formatDecimal(0.5)).toBe('0,5');
	});

	it('writes a fraction as the percentage that was typed for it', () => {
		expect(formatPercent(0.55)).toBe('55');
		expect(formatPercent(-0.5)).toBe('-50');
		expect(formatPercent(0.125)).toBe('12,5');
	});

	// opening and saving an expense must not change it
	it('comes back as what it was', () => {
		for (let cents = -20000; cents <= 20000; cents += 7) {
			expect(parseCents(formatCents(cents))).toBe(cents);
		}
		for (let hundredths = 1; hundredths <= 10000; hundredths++) {
			const fraction = hundredths / 100 / 100;
			expect(parseDecimal(formatPercent(fraction)) / 100).toBe(fraction);
		}
	});
});
