import React, { useState } from 'react';
import {
  X,
  Mail,
  Lock,
  User,
  ShieldCheck,
  GraduationCap,
  Briefcase,
  AlertCircle,
  CheckCircle2,
  Loader2,
  LogOut
} from 'lucide-react';
import { useAppStore } from '../../stores/useAppStore';
import { authService } from '../../services/authService';
import { UserRole } from '../../types';

export const AuthModal: React.FC = () => {
  const {
    isAuthModalOpen,
    setAuthModalOpen,
    userProfile,
    setUserProfile,
    syncWithSupabase,
  } = useAppStore();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [role, setRole] = useState<UserRole>('student');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!isAuthModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);

    try {
      if (mode === 'register') {
        if (!firstName.trim() || !lastName.trim()) {
          throw new Error('Por favor ingresa tanto tus nombres como tus apellidos.');
        }

        if (password.length < 6) {
          throw new Error('La contraseña debe tener al menos 6 caracteres por política de seguridad.');
        }

        const data = await authService.signUp(email, password, firstName, lastName, role);
        if (data.user) {
          const profile = {
            id: data.user.id,
            email: data.user.email || email,
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            fullName: `${firstName.trim()} ${lastName.trim()}`,
            role: role,
          };
          setUserProfile(profile);
          setSuccessMsg('¡Cuenta registrada exitosamente!');
          await syncWithSupabase(data.user.id);
          setTimeout(() => {
            setAuthModalOpen(false);
          }, 1200);
        }
      } else {
        // Iniciar sesión
        const data = await authService.signIn(email, password);
        if (data.user) {
          const profile = await authService.getProfile(data.user.id);
          const metaFirst = data.user.user_metadata?.first_name || '';
          const metaLast = data.user.user_metadata?.last_name || '';
          const finalProfile = profile || {
            id: data.user.id,
            email: data.user.email || email,
            firstName: metaFirst || email.split('@')[0],
            lastName: metaLast || '',
            fullName: data.user.user_metadata?.full_name || email.split('@')[0],
            role: (data.user.user_metadata?.role as UserRole) || 'student',
          };
          setUserProfile(finalProfile);
          setSuccessMsg('¡Sesión iniciada con éxito!');
          await syncWithSupabase(data.user.id);
          setTimeout(() => {
            setAuthModalOpen(false);
          }, 1000);
        }
      }
    } catch (err: any) {
      console.error(err);
      if (err.message?.includes('Invalid login credentials')) {
        setErrorMsg('Correo o contraseña incorrectos.');
      } else if (err.message?.includes('User already registered')) {
        setErrorMsg('Este correo ya está registrado. Intenta iniciar sesión.');
      } else {
        setErrorMsg(err.message || 'Error al procesar la solicitud.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    setLoading(true);
    try {
      await authService.signOut(userProfile?.id);
      setUserProfile(null);
      setAuthModalOpen(false);
    } catch (err: any) {
      setErrorMsg(err.message || 'Error al cerrar sesión.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 sm:p-8 overflow-hidden">
        {/* Botón Cerrar */}
        <button
          onClick={() => setAuthModalOpen(false)}
          className="absolute top-5 right-5 p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition"
        >
          <X className="w-5 h-5" />
        </button>

        {/* SI EL USUARIO YA ESTÁ LOGUEADO: Ver perfil y cerrar sesión */}
        {userProfile ? (
          <div className="flex flex-col items-center text-center space-y-4 py-2">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-focus-teal to-focus-cyan flex items-center justify-center text-white shadow-lg shadow-teal-500/20">
              <ShieldCheck className="w-9 h-9" />
            </div>

            <div>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                {userProfile.fullName || 'Usuario FocusTasks'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {userProfile.email}
              </p>
            </div>

            {/* Insignia de Rol (RBAC) */}
            <div className="flex items-center gap-1.5 px-3 py-1 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 rounded-full">
              {userProfile.role === 'teacher' ? (
                <>
                  <Briefcase className="w-3.5 h-3.5 text-focus-teal" />
                  <span className="text-xs font-bold text-focus-teal">Rol: Docente</span>
                </>
              ) : (
                <>
                  <GraduationCap className="w-3.5 h-3.5 text-focus-teal" />
                  <span className="text-xs font-bold text-focus-teal">Rol: Estudiante</span>
                </>
              )}
            </div>

            <div className="w-full bg-slate-50 dark:bg-slate-800/50 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/60 text-left text-xs text-slate-600 dark:text-slate-300 space-y-1.5">
              <div className="flex items-center justify-between">
                <span>Estado de sesión:</span>
                <span className="font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" /> Activa (JWT)
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Base de datos:</span>
                <span className="font-semibold text-focus-teal">PostgreSQL (Supabase)</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Seguridad:</span>
                <span className="font-semibold text-slate-500">Row Level Security (RLS)</span>
              </div>
            </div>

            <button
              onClick={handleSignOut}
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-3 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/40 text-rose-600 dark:text-rose-400 font-bold text-sm rounded-xl transition active:scale-95"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogOut className="w-4 h-4" />}
              <span>Cerrar Sesión</span>
            </button>
          </div>
        ) : (
          /* FORMULARIO DE LOGIN / REGISTRO */
          <div className="flex flex-col space-y-5">
            {/* Header */}
            <div className="text-center">
              <div className="w-12 h-12 mx-auto mb-3 rounded-2xl bg-gradient-to-tr from-focus-teal to-focus-cyan flex items-center justify-center text-white shadow-md shadow-teal-500/20">
                <ShieldCheck className="w-7 h-7" />
              </div>
              <h3 className="text-xl font-black text-slate-900 dark:text-white">
                {mode === 'login' ? 'Iniciar Sesión' : 'Crear Cuenta Académica'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {mode === 'login'
                  ? 'Accede a tu agenda y notas seguras en la nube'
                  : 'Regístrate para respaldar tus datos en PostgreSQL'}
              </p>
            </div>

            {/* Mensajes de Alerta */}
            {errorMsg && (
              <div className="flex items-center gap-2 p-3 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-xl text-rose-700 dark:text-rose-300 text-xs font-medium">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}
            {successMsg && (
              <div className="flex items-center gap-2 p-3 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-xl text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            {/* Formulario */}
            <form onSubmit={handleSubmit} className="space-y-3.5">
              {mode === 'register' && (
                <>
                  {/* Nombres y Apellidos por Separado */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Nombres
                      </label>
                      <div className="relative">
                        <User className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
                        <input
                          required
                          type="text"
                          value={firstName}
                          onChange={(e) => setFirstName(e.target.value)}
                          placeholder="Ej. Juan David"
                          className="w-full pl-9 pr-3 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-focus-teal/30 focus:border-focus-teal"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Apellidos
                      </label>
                      <div className="relative">
                        <User className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
                        <input
                          required
                          type="text"
                          value={lastName}
                          onChange={(e) => setLastName(e.target.value)}
                          placeholder="Ej. Pérez Gómez"
                          className="w-full pl-9 pr-3 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-focus-teal/30 focus:border-focus-teal"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Selección de Rol (RBAC) */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Rol en la Plataforma (RBAC)
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setRole('student')}
                        className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl border text-xs font-bold transition ${
                          role === 'student'
                            ? 'bg-focus-teal text-white border-focus-teal shadow-sm'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        <GraduationCap className="w-4 h-4" />
                        <span>Estudiante</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setRole('teacher')}
                        className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl border text-xs font-bold transition ${
                          role === 'teacher'
                            ? 'bg-focus-teal text-white border-focus-teal shadow-sm'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        <Briefcase className="w-4 h-4" />
                        <span>Docente</span>
                      </button>
                    </div>
                  </div>
                </>
              )}

              {/* Email */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Correo Electrónico
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-3 w-4 h-4 text-slate-400" />
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="usuario@unipaz.edu.co"
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-focus-teal/30 focus:border-focus-teal"
                  />
                </div>
              </div>

              {/* Contraseña */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Contraseña
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-3 w-4 h-4 text-slate-400" />
                  <input
                    required
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-focus-teal/30 focus:border-focus-teal"
                  />
                </div>
                {mode === 'register' && (
                  <p className="text-[10px] text-slate-400 mt-1">
                    Mínimo 6 caracteres con cifrado bcrypt en PostgreSQL.
                  </p>
                )}
              </div>

              {/* Botón Principal */}
              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 py-3 bg-gradient-to-r from-focus-teal to-focus-cyan hover:from-teal-700 hover:to-cyan-600 text-white font-bold text-sm rounded-xl shadow-lg shadow-teal-500/20 active:scale-95 transition disabled:opacity-50 mt-4"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{mode === 'login' ? 'Entrar a FocusTasks' : 'Crear Mi Cuenta'}</span>
              </button>
            </form>

            {/* Alternar entre Login y Registro */}
            <div className="text-center pt-2 border-t border-slate-100 dark:border-slate-800">
              {mode === 'login' ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  ¿No tienes una cuenta aún?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setErrorMsg(null);
                    }}
                    className="font-bold text-focus-teal hover:underline ml-1"
                  >
                    Regístrate aquí
                  </button>
                </p>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  ¿Ya tienes cuenta?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setErrorMsg(null);
                    }}
                    className="font-bold text-focus-teal hover:underline ml-1"
                  >
                    Inicia sesión
                  </button>
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

