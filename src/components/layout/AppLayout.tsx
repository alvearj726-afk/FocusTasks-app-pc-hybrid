import React from 'react';
import {
  LayoutDashboard,
  BookMarked,
  Flame,
  BookOpen,
  Calendar,
  Sun,
  Moon,
  Plus,
  Clock,
  Sparkles,
  Smartphone,
  Monitor,
  User,
  ShieldCheck
} from 'lucide-react';
import { useAppStore } from '../../stores/useAppStore';
import { APP_VERSION } from '../../constants/version';

interface AppLayoutProps {
  children: React.ReactNode;
  onOpenNewTaskModal: () => void;
}

export const AppLayout: React.FC<AppLayoutProps> = ({ children, onOpenNewTaskModal }) => {
  const {
    isDarkMode,
    toggleDarkMode,
    activeTab,
    setActiveTab,
    pomodoro,
    userProfile,
    setAuthModalOpen,
  } = useAppStore();

  const navItems = [
    { id: 'calendar', label: 'Almanaque & Agenda', shortLabel: 'Agenda', icon: Calendar },
    { id: 'kanban', label: 'Tablero Kanban', shortLabel: 'Tablero', icon: LayoutDashboard },
    { id: 'notebook', label: 'Cuadernos', shortLabel: 'Cuadernos', icon: BookMarked },
    { id: 'pomodoro', label: 'Modo Enfoque', shortLabel: 'Enfoque', icon: Flame },
    { id: 'subjects', label: 'Asignaturas', shortLabel: 'Materias', icon: BookOpen },
  ];

  const pomodoroMinutes = Math.floor(pomodoro.timeLeft / 60);
  const pomodoroSeconds = pomodoro.timeLeft % 60;
  const pomodoroFormatted = `${String(pomodoroMinutes).padStart(2, '0')}:${String(pomodoroSeconds).padStart(2, '0')}`;

  return (
    <div className={`h-full w-full flex flex-col md:flex-row overflow-hidden ${isDarkMode ? 'dark' : ''}`}>
      {/* ------------------------------------------------------------- */}
      {/* SIDEBAR PC (Visible en pantallas medianas y grandes)          */}
      {/* ------------------------------------------------------------- */}
      <aside className="hidden md:flex flex-col w-64 bg-focus-darkest dark:bg-[#070B12] text-slate-300 border-r border-slate-800 shrink-0 select-none">
        {/* Branding & Logo */}
        <div className="flex items-center space-x-3 px-6 py-5 border-b border-slate-800/80">
          <img
            src="/logo.jpg"
            alt="FocusTasks Logo"
            className="w-10 h-10 rounded-full object-cover ring-2 ring-teal-500/40 shadow-md shadow-teal-500/20 shrink-0 bg-white"
          />
          <div className="flex flex-col leading-tight">
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-black text-white tracking-tight">FocusTasks</h1>
              <span className="px-1.5 py-0.5 text-[10px] font-extrabold rounded-md bg-teal-500/20 text-teal-300 border border-teal-500/30">
                {APP_VERSION}
              </span>
            </div>
          </div>
        </div>

        {/* Botón Acción Rápida */}
        <div className="px-4 py-4">
          <button
            onClick={onOpenNewTaskModal}
            className="w-full flex items-center justify-center space-x-2 py-2.5 px-4 rounded-xl bg-gradient-to-r from-focus-teal to-focus-cyan hover:from-teal-700 hover:to-cyan-600 text-white font-bold text-xs shadow-md shadow-teal-500/20 active:scale-95 transition"
          >
            <Plus className="w-4 h-4" />
            <span>Nueva Actividad</span>
          </button>
        </div>

        {/* Navegación Principal */}
        <nav className="flex-1 px-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id as any)}
                className={`w-full flex items-center space-x-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                  isActive
                    ? 'bg-gradient-to-r from-focus-navy to-slate-800 text-teal-400 border-l-4 border-focus-cyan shadow-sm font-bold'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-focus-cyan' : 'text-slate-400'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Widget Pomodoro Mini en Sidebar */}
        <div className="p-4 mx-3 my-3 rounded-2xl bg-slate-900/90 border border-slate-800">
          <div className="flex items-center justify-between text-xs font-bold text-slate-400 mb-2">
            <span className="flex items-center space-x-1.5 text-focus-cyan">
              <Flame className="w-3.5 h-3.5 text-amber-500" />
              <span>Pomodoro</span>
            </span>
            <span className="font-mono text-white">{pomodoroFormatted}</span>
          </div>
          <button
            onClick={() => setActiveTab('pomodoro')}
            className="w-full py-1 text-[11px] font-semibold text-center text-teal-400 hover:underline"
          >
            {pomodoro.isRunning ? 'En ejecución • Abrir' : 'Iniciar sesión de enfoque'}
          </button>
        </div>

        {/* Footer Sidebar */}
        <div className="p-4 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
          <div className="flex items-center space-x-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-medium text-[11px]">Sincronización Local & Cloud</span>
          </div>
          <button
            onClick={toggleDarkMode}
            title="Alternar tema claro/oscuro"
            className="p-1.5 hover:text-white rounded-lg hover:bg-slate-800 transition"
          >
            {isDarkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-300" />}
          </button>
        </div>
      </aside>

      {/* ------------------------------------------------------------- */}
      {/* CONTENIDO PRINCIPAL                                           */}
      {/* ------------------------------------------------------------- */}
      <div className="flex-1 flex flex-col h-full min-h-0 min-w-0 overflow-hidden bg-slate-50 dark:bg-[#0B121E]">
        {/* Barra Superior Móvil & Escritorio */}
        <header className="flex items-center justify-between gap-2 px-3 sm:px-8 py-3.5 bg-white dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-800 shrink-0">
          {/* Logo Móvil (Solo pantallas pequeñas) */}
          <div className="flex items-center gap-1.5 md:hidden min-w-0">
            <img
              src="/logo.jpg"
              alt="FocusTasks Logo"
              className="w-8 h-8 rounded-full object-cover ring-2 ring-teal-500/40 shrink-0 bg-white"
            />
            <span className="font-bold text-slate-900 dark:text-slate-100 text-sm sm:text-base whitespace-nowrap">FocusTasks</span>
            <span className="px-1.5 py-0.5 text-[9px] font-extrabold rounded-md bg-teal-500/15 text-focus-teal dark:text-teal-300 border border-teal-500/30 shrink-0">
              {APP_VERSION}
            </span>
          </div>

          {/* Breadcrumb / Título en Desktop */}
          <div className="hidden md:flex items-center space-x-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>Universidad & Productividad</span>
            <span>/</span>
            <span className="text-slate-900 dark:text-slate-100 font-bold capitalize">
              {activeTab === 'calendar' && 'Almanaque & Agenda Académica'}
              {activeTab === 'kanban' && 'Tablero Kanban de Tareas'}
              {activeTab === 'notebook' && 'Mis Cuadernos Digitales'}
              {activeTab === 'pomodoro' && 'Modo Enfoque & Pomodoro'}
              {activeTab === 'subjects' && 'Gestión de Asignaturas'}
            </span>
          </div>

          {/* Acciones de Cabecera */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Indicador de Pomodoro Rápido */}
            <button
              onClick={() => setActiveTab('pomodoro')}
              className={`flex items-center space-x-1.5 px-2.5 sm:px-3 py-1 rounded-full text-xs font-bold transition ${
                pomodoro.isRunning
                  ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700 animate-pulse'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Flame className="w-3.5 h-3.5 text-amber-500" />
              <span className="font-mono">{pomodoroFormatted}</span>
            </button>

            {/* Alternar Tema en Móvil */}
            <button
              onClick={toggleDarkMode}
              className="md:hidden p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl"
            >
              {isDarkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Botón de Autenticación / Cuenta (RBAC - RNF-SEC-01) */}
            <button
              onClick={() => setAuthModalOpen(true)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold transition ${
                userProfile
                  ? 'bg-teal-50 dark:bg-teal-950/60 text-focus-teal border border-teal-200 dark:border-teal-800'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
              title={userProfile ? `Conectado como ${userProfile.email}` : 'Iniciar sesión en la nube'}
            >
              <ShieldCheck className={`w-4 h-4 ${userProfile ? 'text-focus-teal' : 'text-slate-400'}`} />
              <span className="hidden sm:inline">
                {userProfile ? userProfile.fullName.split(' ')[0] : 'Cuenta'}
              </span>
            </button>

            {/* Botón flotante para móvil */}
            <button
              onClick={onOpenNewTaskModal}
              className="md:hidden p-2 bg-focus-teal text-white rounded-xl shadow-md"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Área de Visualización */}
        <main className="flex-1 min-h-0 min-w-0 overflow-x-hidden overflow-y-auto overscroll-contain p-4 sm:p-6 lg:p-8">
          {children}
        </main>

        {/* ------------------------------------------------------------- */}
        {/* BARRA INFERIOR MÓVIL (Android App Ready Navigation)           */}
        {/* ------------------------------------------------------------- */}
        <nav className="flex md:hidden items-center justify-around gap-1 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 py-2 px-1 shrink-0 select-none">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id as any)}
                className={`flex min-w-0 flex-1 flex-col items-center space-y-1 py-1 px-1 rounded-xl transition ${
                  isActive ? 'text-focus-teal dark:text-focus-cyan' : 'text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[9px] sm:text-[10px] font-semibold whitespace-nowrap">{item.shortLabel}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
};

export default AppLayout;
