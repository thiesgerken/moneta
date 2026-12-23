/// Decimal numbers as they are typed into a field: the German way, `1.234,56`.
///
/// For fields only. An amount that is read rather than edited goes through `euro()`.

/// A dot is accepted where it groups thousands and nowhere else. A leading zero does not group, or
/// `0.500` would be five hundred.
const DECIMAL = /^-?(\d+|[1-9]\d{0,2}(\.\d{3})+)(,\d+)?$/;

/// What was typed, or NaN for anything that is not a German number, an empty field included.
///
/// `48.96` is refused rather than understood: `1.234` can only be read one way, and guessing which
/// was meant would book a wrong amount without a word.
export function parseDecimal(typed: string | undefined): number {
	const text = typed?.trim() ?? '';
	return DECIMAL.test(text) ? Number(text.replaceAll('.', '').replace(',', '.')) : NaN;
}

/// An amount in euros as integer cents, or NaN. A third decimal is refused rather than rounded:
/// there is no such amount, and `1,234` is more likely to be a thousand written the English way.
export function parseCents(typed: string | undefined): number {
	return /,\d{3}/.test(typed ?? '') ? NaN : Math.round(parseDecimal(typed) * 100);
}

/// No thousands separators, which are in the way of editing, and every decimal there is, so that
/// saving a form nobody touched changes nothing.
export const formatDecimal = (value: number) => String(value).replace('.', ',');

export const formatCents = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');

/// A stored fraction as the percentage that was typed for it. 0.55 × 100 is 55.00000000000001 in
/// floating point, so the noise is dropped wherever dropping it still gives the same fraction.
export function formatPercent(fraction: number): string {
	const exact = fraction * 100;
	const rounded = Number(exact.toPrecision(15));
	return formatDecimal(rounded / 100 === fraction ? rounded : exact);
}
