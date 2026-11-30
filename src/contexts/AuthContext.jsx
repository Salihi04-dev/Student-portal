import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { isSuperAdminEmail } from '../lib/constants.js';

// eslint-disable-next-line react-refresh/only-export-components
export const AuthContext = createContext(null);

async function fetchProfile(userId) {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, role, full_name, email, must_change_password')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (nextSession) => {
    if (!nextSession?.user?.id) {
      setProfile(null);
      return null;
    }
    const data = await fetchProfile(nextSession.user.id);
    setProfile(data);
    return data;
  }, []);

  useEffect(() => {
    let mounted = true;

    async function init() {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (!mounted) return;
        setSession(data.session || null);
        if (data.session?.user?.id) {
          const p = await fetchProfile(data.session.user.id);
          if (mounted) setProfile(p);
        }
      } catch (error) {
        console.error('Auth init failed', error);
        if (mounted) {
          setSession(null);
          setProfile(null);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }

    init();

    const { data: listener } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession || null);
      if (!nextSession?.user?.id) {
        setProfile(null);
        setLoading(false);
        return;
      }
      try {
        const p = await fetchProfile(nextSession.user.id);
        if (mounted) setProfile(p);
      } catch (error) {
        console.error('Profile load failed', error);
        if (mounted) setProfile(null);
      } finally {
        if (mounted) setLoading(false);
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    setSession(data.session);
    const p = await loadProfile(data.session);
    return { session: data.session, profile: p };
  }, [loadProfile]);

  const signOut = useCallback(async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    setSession(null);
    setProfile(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!session?.user?.id) return null;
    const p = await fetchProfile(session.user.id);
    setProfile(p);
    return p;
  }, [session?.user?.id]);

  const isSuperAdmin = isSuperAdminEmail(session?.user?.email);

  const value = useMemo(
    () => ({
      session,
      user: session?.user || null,
      profile,
      isSuperAdmin,
      loading,
      signIn,
      signOut,
      refreshProfile,
    }),
    [session, profile, isSuperAdmin, loading, signIn, signOut, refreshProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
