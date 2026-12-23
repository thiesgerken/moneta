import { describe, expect, it } from 'vitest';
import { matchingOptions } from './filters';

const options = ['Girokonto', 'Krösus / Girokonto', 'Tagesgeld', 'Öffentlicher Nahverkehr'].map(
	(name) => ({ name })
);
const names = (query: string) => matchingOptions(options, query).map((o) => o.name);

describe('matchingOptions', () => {
	it('leaves the list alone while nothing is typed', () => {
		expect(names('')).toHaveLength(options.length);
		expect(names('  ')).toHaveLength(options.length);
	});

	it('finds a name by any part of it, in the order given', () => {
		expect(names('giro')).toEqual(['Girokonto', 'Krösus / Girokonto']);
	});

	it('ignores case, umlauts included', () => {
		expect(names('ÖFF')).toEqual(['Öffentlicher Nahverkehr']);
		expect(names('KRÖSUS')).toEqual(['Krösus / Girokonto']);
	});

	it('finds nothing when nothing matches', () => {
		expect(names('xyz')).toEqual([]);
	});
});
