/**
 * Free, template-based replies to Google reviews (no AI, no API cost).
 * The owner copies the reply and posts it on Google themselves.
 */

const pick = <T,>(items: T[], seed: number) => items[Math.abs(seed) % items.length];

const POSITIVE = [
  'Thank you so much, {name}! We are really glad you enjoyed your visit to {biz}. Hope to see you again soon!',
  'Thank you for the lovely review, {name}. It means a lot to the whole team at {biz}. See you next time!',
  '{name}, thank you for taking the time to share this! We are happy you had a great experience at {biz}.',
  'So happy to read this, {name}! Thank you for choosing {biz}. We look forward to welcoming you back.',
  'Thank you, {name}! Reviews like yours keep our team going. We hope to serve you again at {biz} soon.',
];

const MIXED = [
  'Thank you for your feedback, {name}. We are glad you liked parts of your visit and we are working on the rest. We hope to give you a better experience next time at {biz}.',
  'Thanks for sharing this, {name}. Your feedback helps us improve. We would love to welcome you back to {biz} and do even better.',
];

const NEGATIVE = [
  'Dear {name}, we are sorry your visit did not meet expectations. Thank you for telling us. Please message us so we can understand what happened and make it right.',
  '{name}, thank you for your honest feedback, and we apologise. This is not the experience we want for anyone at {biz}. Please contact us directly so we can fix this for you.',
  'We are really sorry to hear this, {name}. We take your feedback seriously and are looking into it. We would appreciate the chance to make it right. Please reach out to us.',
];

export function suggestReply(input: { name?: string; rating: number; businessName: string; variant?: number }): string {
  const name = (input.name || '').trim().split(/\s+/)[0] || 'there';
  const biz = input.businessName.trim() || 'our business';
  const pool = input.rating >= 4 ? POSITIVE : input.rating === 3 ? MIXED : NEGATIVE;
  return pick(pool, input.variant ?? 0).replace(/\{name\}/g, name).replace(/\{biz\}/g, biz);
}
