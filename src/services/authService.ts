import { supabase } from '../lib/supabase';
import { UserProfile, UserRole } from '../types';

export const authService = {
  // 1. Registro de Usuario con RBAC (Role-Based Access Control)
  async signUp(email: string, password: string, firstName: string, lastName: string, role: UserRole = 'student') {
    const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();

    // Redirigir siempre a la aplicación en Vercel al confirmar correo
    const redirectTo = typeof window !== 'undefined' && window.location.origin && !window.location.origin.includes('localhost')
      ? window.location.origin
      : 'https://focustasks-six.vercel.app';

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: redirectTo,
        data: {
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          full_name: fullName,
          role: role,
        },
      },
    });

    if (error) throw error;

    // Registrar en auditoría (RNF-SEC-04)
    if (data.user) {
      await this.logAuditEvent(data.user.id, 'USER_SIGNUP', 'auth', {
        role,
        emailDomain: email.split('@')[1] || 'unknown',
      });
    }

    return data;
  },

  // 2. Inicio de Sesión con JWT (RNF-SEC-01 & RNF-SEC-03)
  async signIn(email: string, password: string) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) throw error;

    // Registrar inicio de sesión en auditoría sin PII
    if (data.user) {
      await this.logAuditEvent(data.user.id, 'USER_LOGIN', 'auth', {
        provider: data.user.app_metadata.provider || 'email',
      });
    }

    return data;
  },

  // 3. Cierre Seguro de Sesión
  async signOut(userId?: string) {
    if (userId) {
      await this.logAuditEvent(userId, 'USER_LOGOUT', 'auth', {});
    }
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  },

  // 4. Obtener Perfil del Usuario Autenticado
  async getProfile(userId: string): Promise<UserProfile | null> {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();

    if (error || !data) return null;

    return {
      id: data.id,
      email: data.email,
      firstName: data.first_name || data.full_name?.split(' ')[0] || '',
      lastName: data.last_name || data.full_name?.split(' ').slice(1).join(' ') || '',
      fullName: data.full_name || `${data.first_name || ''} ${data.last_name || ''}`.trim(),
      role: (data.role as UserRole) || 'student',
      createdAt: data.created_at,
    };
  },

  // 5. Registro de Auditoría Estructurado (RNF-SEC-04: Trazabilidad y Auditoría sin PII)
  async logAuditEvent(userId: string | null, action: string, resource: string, details: Record<string, unknown> = {}) {
    try {
      await supabase.from('audit_logs').insert([
        {
          user_id: userId,
          action,
          resource,
          details,
        },
      ]);
    } catch {
      // Si falla la auditoría, no interrumpir la experiencia de usuario
    }
  },
};

