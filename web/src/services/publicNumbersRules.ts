/**
 * Validation for the admin-edited home page numbers (platform_stats row 1).
 * Pure so it can be unit tested without a database.
 */

export interface PublicNumbersInput {
  liveFunnels: number;
  reviewsDelivered: number;
  rankedFirstCount: number | null;
  rankedFirstSearch: string | null;
  rankedFirstCheckedOn: string | null; // YYYY-MM-DD
}

const MAX_COUNT = 100_000_000;

function toCount(value: unknown): number | null | 'invalid' {
  if (value === null || value === undefined || value === '') return null;
  const n = typeof value === 'number' ? value : Number(String(value).replace(/,/g, '').trim());
  if (!Number.isInteger(n) || n < 0 || n > MAX_COUNT) return 'invalid';
  return n;
}

/** Today's date in India (YYYY-MM-DD), used to reject check dates in the future. */
export function todayInIndia(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

export function validatePublicNumbers(raw: unknown, now: Date = new Date()): { value?: PublicNumbersInput; errors: string[] } {
  const errors: string[] = [];
  const body = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;

  const liveFunnels = toCount(body.liveFunnels);
  const reviewsDelivered = toCount(body.reviewsDelivered);
  const rankedFirstCount = toCount(body.rankedFirstCount);
  if (liveFunnels === null || liveFunnels === 'invalid') errors.push('Review pages created must be a whole number of 0 or more.');
  if (reviewsDelivered === null || reviewsDelivered === 'invalid') errors.push('Customers sent to Google must be a whole number of 0 or more.');
  if (rankedFirstCount === 'invalid') errors.push('Businesses ranked #1 must be a whole number of 0 or more.');

  const search = typeof body.rankedFirstSearch === 'string' ? body.rankedFirstSearch.trim().replace(/\s+/g, ' ') : '';
  const checkedOn = typeof body.rankedFirstCheckedOn === 'string' ? body.rankedFirstCheckedOn.trim() : '';

  const rankedProvided = [rankedFirstCount !== null && rankedFirstCount !== 'invalid' && rankedFirstCount > 0, search !== '', checkedOn !== ''];
  const anyRanked = rankedProvided.some(Boolean);
  if (anyRanked && !rankedProvided.every(Boolean)) {
    errors.push('To show "ranked #1", fill in the number, the Google search it was checked for, and the date you checked. Leave all three empty to hide it.');
  }
  if (search && (search.length < 3 || search.length > 200)) errors.push('The Google search must be 3 to 200 characters.');
  if (checkedOn) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(checkedOn) || Number.isNaN(Date.parse(`${checkedOn}T00:00:00Z`))) {
      errors.push('The check date must be a valid date.');
    } else if (checkedOn > todayInIndia(now)) {
      errors.push('The check date cannot be in the future.');
    }
  }

  if (errors.length) return { errors };
  const showRanked = anyRanked;
  return {
    errors,
    value: {
      liveFunnels: liveFunnels as number,
      reviewsDelivered: reviewsDelivered as number,
      rankedFirstCount: showRanked ? (rankedFirstCount as number) : null,
      rankedFirstSearch: showRanked ? search : null,
      rankedFirstCheckedOn: showRanked ? checkedOn : null,
    },
  };
}
