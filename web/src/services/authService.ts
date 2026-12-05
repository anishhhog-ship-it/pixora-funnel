import { User } from '@/types';
import { supabase, isSupabaseConfigured } from '@/lib/supabase/client';

const isBrowser = typeof window !== 'undefined';
const USER_STORAGE_KEY = 'pixora_current_user';

export const authService = {
  getCurrentUser: (): User | null => {
    if (!isBrowser) return null;
    try {
      const raw = localStorage.getItem(USER_STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}

    return null;
  },

  getSession: async () => {
    if (!isSupabaseConfigured()) return null;
    try {
      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;
      return data.session;
    } catch (err) {
      console.warn('Could not fetch Supabase session', err);
      return null;
    }
  },

  isAuthenticated: (): boolean => {
    if (!isBrowser) return false;
    return !!localStorage.getItem(USER_STORAGE_KEY);
  },

  setUser: (user: User): void => {
    if (!isBrowser) return;
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
  },

  updateUserPhone: async (userId: string, phone: string): Promise<User | null> => {
    const cleanPhone = phone.trim();
    let user = authService.getCurrentUser();
    if (user) {
      user = { ...user, phone: cleanPhone };
      authService.setUser(user);
    }
    if (isSupabaseConfigured()) {
      try {
        await supabase
          .from('profiles')
          .update({ phone: cleanPhone })
          .or(`id.eq.${userId},auth_user_id.eq.${userId}`);
      } catch (e) {
        console.warn('Could not update profile phone in Supabase:', e);
      }
    }
    return user;
  },

  syncSessionUser: async (): Promise<User | null> => {
    if (!isBrowser) return null;
    if (isSupabaseConfigured()) {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user) {
          const authUser = session.user;
          const { data: profile } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', authUser.id)
            .maybeSingle();

          const existing = authService.getCurrentUser();
          const syncedUser: User = {
            id: authUser.id,
            name: profile?.full_name || authUser.user_metadata?.full_name || authUser.user_metadata?.name || existing?.name || (authUser.email ? authUser.email.split('@')[0] : 'Business Owner'),
            email: authUser.email || existing?.email || '',
            phone: profile?.phone || authUser.user_metadata?.phone || existing?.phone || '',
            avatar: profile?.avatar_url || authUser.user_metadata?.avatar_url || authUser.user_metadata?.picture || existing?.avatar,
            businessSlots: 1,
            createdAt: authUser.created_at || existing?.createdAt || new Date().toISOString(),
          };
          localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(syncedUser));
          return syncedUser;
        }
      } catch (err) {
        console.warn('Error syncing session user:', err);
      }
    }
    return authService.getCurrentUser();
  },


  updateUserProfile: async (userId: string, updates: Partial<User>): Promise<void> => {
    if (isBrowser) {
      try {
        const raw = localStorage.getItem(USER_STORAGE_KEY);
        if (raw) {
          const u = { ...JSON.parse(raw), ...updates };
          localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(u));
        }
      } catch (e) {}
    }

    if (isSupabaseConfigured() && userId) {
      try {
        const payload: any = {};
        if (updates.name) payload.full_name = updates.name;
        if (updates.phone !== undefined) payload.phone = updates.phone;
        await supabase.from('profiles').update(payload).eq('id', userId);
      } catch (err) {
        console.warn('Could not update profile in Supabase:', err);
      }
    }
  },

  requestPasswordReset: async (email: string): Promise<{ success: boolean; message: string }> => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      return { success: false, message: 'A valid account email is required to request a password reset.' };
    }

    if (!isSupabaseConfigured()) {
      return { success: false, message: 'Password reset is unavailable until the account service is configured.' };
    }

    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: typeof window !== 'undefined' ? `${window.location.origin}/reset-password` : undefined,
    });

    if (error) {
      return { success: false, message: error.message };
    }

    return { success: true, message: `Password reset instructions sent to ${cleanEmail}.` };
  },

  signOut: async (): Promise<void> => {
    return authService.logout();
  },

  logout: async (): Promise<void> => {
    if (isSupabaseConfigured()) {
      try {
        await supabase.auth.signOut();
      } catch (e) {}
    }
    if (isBrowser) {
      localStorage.removeItem(USER_STORAGE_KEY);
    }
  }
};
