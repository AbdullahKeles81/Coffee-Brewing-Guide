import React, { useState } from 'react';
import { DESIGN_ASSETS } from '../data/assets.ts';
import { ADMIN_CONFIG } from '../data/adminContentConfig.ts';
import { Icon } from './Icon.tsx';
import type { Language, TabId } from '../types/brew.ts';
import type { Translations } from '../i18n/translations.ts';

interface AppShellProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  lang: Language;
  onChangeLang: (lang: Language) => void;
  t: Translations;
  isSessionMode: boolean;
  onExitSession?: () => void;
  onResetData: () => void;
  tempUnit: 'C' | 'F';
  onChangeTempUnit: (unit: 'C' | 'F') => void;
  children: React.ReactNode;
}

export function AppShell({
  activeTab,
  onSelectTab,
  lang,
  onChangeLang,
  t,
  isSessionMode,
  onExitSession,
  onResetData,
  tempUnit,
  onChangeTempUnit,
  children,
}: AppShellProps) {
  const [profileOpen, setProfileOpen] = useState(false);

  const navItems: Array<{ id: TabId; label: string; icon: string }> = [
    { id: 'brew', label: t.navBrew, icon: 'coffee_maker' },
    { id: 'calculator', label: t.navCalculator, icon: 'scale' },
    { id: 'recipes', label: t.navRecipes, icon: 'menu_book' },
    { id: 'log', label: t.navLog, icon: 'history_edu' },
  ];

  const currentHeaderTitle = isSessionMode
    ? t.headerSession
    : activeTab === 'brew'
      ? t.headerBrew
      : activeTab === 'calculator'
        ? t.headerCalculator
        : activeTab === 'recipes'
          ? t.headerRecipes
          : activeTab === 'admin'
            ? t.headerAdmin
            : t.headerLog;

  return (
    <div className="min-h-screen w-full bg-surface text-on-surface flex flex-col">
      {/* Top App Bar */}
      <header className="fixed top-0 left-0 right-0 z-50 pt-safe bg-surface/85 backdrop-blur-xl shadow-[0_1px_8px_rgba(0,0,0,0.04)]">
        <div
          className={`max-w-6xl mx-auto h-16 px-4 sm:px-6 ${
            !isSessionMode
              ? 'flex items-center justify-between md:grid md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]'
              : 'flex items-center justify-between'
          } gap-2 sm:gap-4`}
        >
          {/* Left: Brand & Section */}
          <div
            className={`flex items-center gap-2 min-w-0 ${
              !isSessionMode
                ? 'flex-1 md:flex-initial md:justify-self-start md:max-w-full overflow-hidden'
                : 'flex-1 md:flex-initial'
            }`}
          >
            {isSessionMode && onExitSession && (
              <button
                type="button"
                aria-label="Go Back"
                onClick={onExitSession}
                className="w-10 h-10 -ml-2 flex items-center justify-center rounded-full text-on-surface hover:bg-surface-container transition-colors shrink-0"
              >
                <Icon name="arrow_back_ios_new" size={20} />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isSessionMode && onExitSession) onExitSession();
                onSelectTab('brew');
              }}
              className="flex items-center gap-2 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary shrink-0"
            >
              <img
                src={DESIGN_ASSETS.logo}
                alt="Drip & Ratio Logo"
                referrerPolicy="no-referrer"
                className="h-8 w-8 rounded-lg object-cover border border-outline-variant/40 shrink-0"
              />
              <span
                lang="en"
                className={`font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold whitespace-nowrap ${
                  isSessionMode ? 'hidden sm:inline' : 'md:hidden lg:inline'
                }`}
              >
                Drip &amp; Ratio
              </span>
            </button>
            <span
              className={`text-outline-variant font-mono text-[11px] select-none shrink-0 ${
                isSessionMode ? 'hidden sm:inline' : 'md:hidden lg:inline'
              }`}
            >
              /
            </span>
            <h1 className="text-[16px] sm:text-[18px] leading-[24px] text-on-surface font-semibold truncate">
              {currentHeaderTitle}
            </h1>
          </div>

          {/* Center: Desktop Navigation Links (hidden on mobile where bottom tab bar lives) */}
          {!isSessionMode && (
            <nav
              aria-label="Primary navigation"
              className="hidden md:flex md:justify-self-center items-center gap-1 bg-surface-container-low p-1 rounded-full border border-outline-variant/30"
            >
              {navItems.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => onSelectTab(item.id)}
                    className={`flex items-center gap-1.5 px-3 lg:px-4 py-1.5 rounded-full font-mono text-[11px] uppercase tracking-[0.08em] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-primary text-on-primary shadow-sm'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    <Icon name={item.icon} size={16} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          )}

          {/* Right: Language Switcher & Profile */}
          <div
            className={`flex items-center gap-2 shrink-0 ${
              !isSessionMode ? 'md:justify-self-end' : ''
            }`}
          >
            <div
              role="group"
              aria-label="Language selector"
              className="flex items-center bg-surface-container rounded-full p-0.5 border border-outline-variant/40"
            >
              <button
                type="button"
                onClick={() => onChangeLang('en')}
                className={`px-2.5 py-1 rounded-full font-mono text-[10px] font-semibold tracking-wider transition-colors ${
                  lang === 'en'
                    ? 'bg-primary text-on-primary'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => onChangeLang('tr')}
                className={`px-2.5 py-1 rounded-full font-mono text-[10px] font-semibold tracking-wider transition-colors ${
                  lang === 'tr'
                    ? 'bg-primary text-on-primary'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                TR
              </button>
            </div>
            {!isSessionMode && ADMIN_CONFIG.ENABLE_ADMIN_UI && (
              <button
                type="button"
                aria-label={t.headerAdmin}
                title={t.headerAdmin}
                aria-current={activeTab === 'admin' ? 'page' : undefined}
                onClick={() => onSelectTab('admin')}
                className={`h-9 px-2.5 rounded-full flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.06em] font-semibold transition-colors ${
                  activeTab === 'admin'
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'bg-surface-container text-on-surface-variant hover:text-on-surface border border-outline-variant/40'
                }`}
              >
                <Icon name="admin_panel" size={15} />
                <span className="hidden sm:inline">{t.navAdmin}</span>
              </button>
            )}
            <button
              type="button"
              aria-label={t.baristaProfile}
              onClick={() => setProfileOpen(true)}
              className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-surface-container transition-colors"
            >
              <img
                src={DESIGN_ASSETS.profile}
                alt="Profile"
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover border border-outline-variant/40"
              />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main
        className={`flex-1 w-full pt-16 ${
          isSessionMode ? 'pb-28' : 'pb-24 md:pb-12'
        } bg-surface`}
      >
        <div className="max-w-6xl mx-auto w-full">{children}</div>
      </main>

      {/* Fixed Bottom Navigation Bar (Mobile & Tablet) */}
      {!isSessionMode && (
        <nav
          aria-label="Bottom navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-50 pb-safe bg-surface/90 backdrop-blur-xl shadow-[0_-2px_12px_rgba(0,0,0,0.04)] border-t border-outline-variant/20"
        >
          <div className="h-16 px-4 flex items-center justify-around">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => onSelectTab(item.id)}
                  className={`flex-1 flex flex-col items-center justify-center min-w-[56px] min-h-[44px] gap-0.5 font-semibold transition-colors ${
                    isActive
                      ? 'text-primary'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <Icon name={item.icon} size={21} filled={isActive} />
                  <span className="font-mono text-[10px] uppercase tracking-[0.08em]">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Profile & Preferences Modal */}
      {profileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="profileModalTitle"
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-primary/40 backdrop-blur-sm p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setProfileOpen(false);
          }}
        >
          <div className="w-full max-w-md bg-surface rounded-t-2xl sm:rounded-2xl shadow-xl p-6">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-3">
                <img
                  src={DESIGN_ASSETS.profile}
                  alt="Barista avatar"
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-full object-cover border border-outline-variant/50"
                />
                <div>
                  <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-secondary font-semibold block">
                    {t.baristaProfile}
                  </span>
                  <h2 id="profileModalTitle" className="text-[18px] font-semibold text-on-surface">
                    {t.preferencesTitle}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                aria-label={t.closeLabel}
                onClick={() => setProfileOpen(false)}
                className="w-9 h-9 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between bg-surface-container-low rounded-xl p-3.5">
                <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold">
                  {t.temperatureUnit}
                </span>
                <div className="flex items-center gap-1 bg-surface-container rounded-lg p-1">
                  <button
                    type="button"
                    onClick={() => onChangeTempUnit('C')}
                    className={`px-3 py-1 rounded-md font-mono text-[12px] font-semibold transition-colors ${
                      tempUnit === 'C'
                        ? 'bg-primary text-on-primary'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    °C
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeTempUnit('F')}
                    className={`px-3 py-1 rounded-md font-mono text-[12px] font-semibold transition-colors ${
                      tempUnit === 'F'
                        ? 'bg-primary text-on-primary'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    °F
                  </button>
                </div>
              </div>

              {ADMIN_CONFIG.ENABLE_ADMIN_UI && (
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    if (isSessionMode && onExitSession) onExitSession();
                    onSelectTab('admin');
                  }}
                  className="w-full h-11 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface font-medium text-[14px] flex items-center justify-center gap-2 transition-colors"
                >
                  <Icon name="admin_panel" size={18} className="text-secondary" />
                  <span>{t.openAdminPanelBtn}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  onResetData();
                  setProfileOpen(false);
                }}
                className="w-full h-11 rounded-xl bg-surface-container-low hover:bg-error-container hover:text-on-error-container text-on-surface-variant font-medium text-[14px] flex items-center justify-center gap-2 transition-colors"
              >
                <Icon name="restart_alt" size={18} />
                <span>{t.resetDemoDataBtn}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
