'use client';

import { createContext, useContext } from 'react';

export interface PartnerMe {
  member: { role: 'owner' | 'member' };
  partner: {
    code: string;
    legal_name: string;
    display_name: string;
    status: string;
    verification_status: string;
    funding_status: string;
    compliance_status: string;
    gst_registered: boolean;
    bank_account_last4: string | null;
    bank_verified: boolean;
  };
  trackingUrl: string;
}

export const PartnerContext = createContext<PartnerMe | null>(null);

export function usePartner(): PartnerMe {
  const value = useContext(PartnerContext);
  if (!value) throw new Error('usePartner must be used inside the partner layout');
  return value;
}
