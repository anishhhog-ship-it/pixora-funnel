import { redirect } from 'next/navigation';
import { getCanonicalOnboardingHref } from '../onboarding/legacyStepRedirect';
import type { OnboardingSearchParams } from '../onboarding/legacyStepRedirect';

/** Sign-up now happens in onboarding (Google or email), so this address forwards there. */
export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<OnboardingSearchParams>;
}) {
  redirect(getCanonicalOnboardingHref(await searchParams));
}
