import React, { useState } from 'react';
import { ShieldCheck, Lock, LogIn, AlertTriangle, Loader2 } from 'lucide-react';
import { signInWithGoogle, signOutUser } from '../lib/firebase';
import type { UserProfile } from '../shared/types';

interface AuthGateProps {
  authLoading: boolean;
  firebaseUser: { uid: string; email: string | null; emailVerified: boolean; displayName: string | null } | null;
  userProfile: UserProfile | null;
  authError: string | null;
  children: React.ReactNode;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  authLoading,
  firebaseUser,
  userProfile,
  authError,
  children,
}) => {
  const [signingIn, setSigningIn] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSignIn = async () => {
    setSigningIn(true);
    setLocalError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No fue posible iniciar sesión con Google.';
      setLocalError(msg);
    } finally {
      setSigningIn(false);
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-slate-600 dark:text-slate-300">
          <Loader2 className="w-8 h-8 animate-spin text-blue-900 dark:text-blue-400" />
          <p className="text-sm font-medium">Verificando sesión institucional...</p>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !firebaseUser.emailVerified) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm p-8 space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-slate-900 dark:bg-blue-900 text-white flex items-center justify-center">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                SGR-Control Pro
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Gobernanza SGR/PGN, Cumplimiento y Valor Ganado (EVM)
              </p>
            </div>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
              <Lock className="w-4 h-4 text-blue-900 dark:text-blue-400" />
              Acceso Institucional Verificado
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Esta plataforma exige autenticación real con cuenta Google verificada.
              Los roles operativos (Ordenador del Gasto, Supervisor, Interventor,
              Apoyo a la Supervisión y Auditor Externo) se aplican desde el servidor
              y las reglas de Firestore.
            </p>
          </div>

          {(authError || localError || (firebaseUser && !firebaseUser.emailVerified)) && (
            <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl p-3 flex items-start gap-2 text-xs text-red-800 dark:text-red-300">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {firebaseUser && !firebaseUser.emailVerified
                  ? 'Tu correo electrónico aún no está verificado en Google.'
                  : localError || authError}
              </span>
            </div>
          )}

          <div className="space-y-2">
            <button
              type="button"
              onClick={handleSignIn}
              disabled={signingIn}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-blue-900 text-white text-sm font-semibold transition-colors disabled:opacity-60"
            >
              {signingIn ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <LogIn className="w-4 h-4" />
              )}
              {signingIn ? 'Conectando...' : 'Ingresar con Google Institucional'}
            </button>
            {firebaseUser && !firebaseUser.emailVerified && (
              <button
                type="button"
                onClick={() => signOutUser()}
                className="w-full py-2 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              >
                Cerrar sesión
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (userProfile && !userProfile.active) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 space-y-4 text-center">
          <AlertTriangle className="w-10 h-10 text-amber-600 mx-auto" />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Usuario inactivo
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            La cuenta <strong>{userProfile.email}</strong> se encuentra desactivada por el administrador institucional.
          </p>
          <button
            type="button"
            onClick={() => signOutUser()}
            className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-700"
          >
            Cerrar sesión
          </button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};
