export const API_URL = (process.env.EXPO_PUBLIC_API_URL || 'https://funnel.pixoraautomations.com').replace(/\/$/, '');
export const WEB_ADMIN_URL = `${API_URL}/admin`;
/** Web preview with sample data (never set in the phone build). */
export const DEMO = process.env.EXPO_PUBLIC_DEMO === '1';
