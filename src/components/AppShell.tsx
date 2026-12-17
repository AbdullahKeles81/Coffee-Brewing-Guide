import React, { useState } from 'react';
import { DESIGN_ASSETS } from '../data/assets.ts';
import { ADMIN_CONFIG } from '../data/adminContentConfig.ts';
import { Icon } from './Icon.tsx';
import type { Language, TabId } from '../types/brew.ts';
import type { Translations } from '../i18n/translations.ts';
import type { SyncStatus } from '../lib/cloudSync.ts';

interface AppShellProps {
  activeTab: TabId;
  roastsCount: number;
  onSelectTab: (tab: TabId) => void;
  lang: Language;
  onChangeLang: (lang: Language) => void;
  t: Translations;
  isSessionMode: boolean;
  onExitSession?: () => void;
  onResetData: () => void;
  tempUnit: 'C' | 'F';
  onChangeTempUnit: (unit: 'C' | 'F') => void;
  vaultKey: string | null;
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  syncError: string | null;
  onEnableCloudSync: () => Promise<void>;
  onConnectCloudSync: (code: string) => Promise<boolean>;
  onDisconnectDevice: () => void;
  onDeleteCloudVault: () => Promise<boolean>;
  onSyncNow: () => Promise<void>;
  onExportBackup: () => void;
  onOpenImportBackup: () => void;
  onOpenTutorial: () => void;
  storageError?: boolean;
  onDismissStorageError?: () => void;
  children: React.ReactNode;
}

export function AppShell({
  activeTab,
  roastsCount,
  onSelectTab,
  lang,
  onChangeLang,
  t,
  isSessionMode,
  onExitSession,
  onResetData,
  tempUnit,
  onChangeTempUnit,
  vaultKey,
  syncStatus,
  lastSyncedAt,
  syncError,
  onEnableCloudSync,
  onConnectCloudSync,
  onDisconnectDevice,
  onDeleteCloudVault,
  onSyncNow,
  onExportBackup,
  onOpenImportBackup,
  onOpenTutorial,
  storageError = false,
  onDismissStorageError,
  children,
}: AppShellProps) {
  const [confirmReset, setConfirmReset] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [connectCodeInput, setConnectCodeInput] = useState('');
  const [copiedKey, setCopiedKey] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const syncStatusLabel =
    syncStatus === 'syncing'
      ? t.cloudSyncStatusSyncing
      : syncStatus === 'synced'
        ? t.cloudSyncStatusSynced
        : syncStatus === 'offline'
          ? t.cloudSyncStatusOffline
          : syncStatus === 'error'
            ? t.cloudSyncStatusError
            : t.cloudSyncStatusLocal;

  const syncErrors: Record<string, string> = {
    invalid_vault_key: t.cloudSyncErrorInvalidCode,
    vault_not_found: t.cloudSyncErrorNotFound,
    rate_limited: t.cloudSyncErrorRateLimited,
    photo_too_large: t.cloudSyncErrorPhotoTooLarge,
    payload_too_large: t.cloudSyncErrorPayloadTooLarge,
  };
  const syncErrorText = syncError ? syncErrors[syncError] ?? t.cloudSyncErrorGeneric : null;

  const formattedLastSynced = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString(lang === 'tr' ? 'tr-TR' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  const handleCopyVaultKey = async () => {
    if (!vaultKey) return;
    try {
      await navigator.clipboard.writeText(vaultKey);
      setCopiedKey(true);
      window.setTimeout(() => setCopiedKey(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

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
          : activeTab === 'coffees'
            ? t.headerCoffees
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
              className="relative w-10 h-10 flex items-center justify-center rounded-full hover:bg-surface-container transition-colors"
            >
              <img
                src={DESIGN_ASSETS.profile}
                alt="Profile"
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover border border-outline-variant/40"
              />
              {vaultKey && (
                <span
                  title={syncStatusLabel}
                  className={`absolute bottom-1 right-1 w-2.5 h-2.5 rounded-full border-2 border-surface ${
                    syncStatus === 'synced'
                      ? 'bg-emerald-500'
                      : syncStatus === 'syncing'
                        ? 'bg-amber-400 animate-pulse'
                        : syncStatus === 'error'
                          ? 'bg-error'
                          : 'bg-outline'
                  }`}
                />
              )}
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
        {storageError && (
          <div
            role="alert"
            className="mx-auto max-w-6xl px-4 sm:px-6 pt-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-error/40 bg-error-container/40 px-4 py-2.5 text-sm text-on-surface">
              <div className="flex items-center gap-2 min-w-0">
                <Icon name="warning" size={18} className="text-error shrink-0" />
                <span className="font-medium text-error">{t.storageWarningBody}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onExportBackup}
                  className="h-8 px-3 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-mono text-[11px] uppercase tracking-[0.06em] font-semibold transition-colors"
                >
                  {t.storageWarningExportBtn}
                </button>
                {onDismissStorageError && (
                  <button
                    type="button"
                    onClick={onDismissStorageError}
                    className="h-8 px-3 rounded-lg border border-outline-variant/40 text-on-surface-variant hover:text-on-surface font-mono text-[11px] uppercase tracking-[0.06em] font-semibold transition-colors"
                  >
                    {t.storageWarningDismissBtn}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
        {vaultKey && !profileOpen && syncError === 'vault_not_found' && (
          <p role="alert" className="mx-auto max-w-6xl px-5 py-2 text-sm text-error">
            {syncErrorText}
          </p>
        )}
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
      {confirmReset && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="resetTitle"
          aria-describedby="resetDescription"
          className="fixed inset-0 z-[70] flex items-center justify-center bg-primary/40 backdrop-blur-sm p-4"
          onKeyDown={(event) => { if (event.key === 'Escape') setConfirmReset(false); }}
          onClick={(event) => { if (event.target === event.currentTarget) setConfirmReset(false); }}
        >
          <div className="w-full max-w-md bg-surface rounded-2xl shadow-xl p-6">
            <h2 id="resetTitle" className="text-lg font-semibold">{t.resetConfirmTitle}</h2>
            <div id="resetDescription" className="text-sm my-4 space-y-3">
              <p>{t.resetConfirmBody}</p>
              {vaultKey && <p className="font-semibold text-error">{t.resetCloudWarning}</p>}
            </div>
            <div className="flex gap-2">
              <button type="button" autoFocus className="flex-1 rounded-xl bg-surface-container p-3"
                onClick={() => setConfirmReset(false)}>{t.cancel}</button>
              <button type="button" className="flex-1 rounded-xl bg-error text-on-error p-3"
                onClick={() => {
                  setConfirmReset(false);
                  setProfileOpen(false);
                  onResetData();
                }}>{t.resetConfirmBtn}</button>
            </div>
          </div>
        </div>
      )}
      {profileOpen && !confirmReset && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="profileModalTitle"
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-primary/40 backdrop-blur-sm p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setProfileOpen(false);
          }}
        >
          <div className="w-full max-w-md max-h-[92dvh] overflow-y-auto bg-surface rounded-t-2xl sm:rounded-2xl shadow-xl p-6">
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
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  if (isSessionMode && onExitSession) onExitSession();
                  onSelectTab('coffees');
                }}
                className="flex items-center gap-3 rounded-xl bg-primary px-4 py-3 text-on-primary shadow-sm hover:opacity-90"
              >
                <Icon name="local_cafe" size={22} />
                <span className="flex-1 text-left">
                  <span className="block text-sm font-semibold">{t.myCoffeesLabel}</span>
                  <span className="block text-xs opacity-80">{t.coffeeStudioKicker}</span>
                </span>
                <span className="rounded-full bg-white/15 px-2.5 py-1 font-mono text-xs">{roastsCount}</span>
                <Icon name="arrow_forward" size={16} />
              </button>
              <button
                type="button"
                onClick={() => { setProfileOpen(false); onOpenTutorial(); }}
                className="flex items-center gap-3 rounded-xl border border-secondary/25 bg-secondary-fixed/40 px-4 py-3 text-secondary hover:bg-secondary-fixed"
              >
                <Icon name="compass" size={22} />
                <span className="flex-1 text-left text-sm font-semibold">{t.tutorial.open}</span>
                <Icon name="chevron_right" size={16} />
              </button>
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

              {/* Cloud Sync (Zero-PII D1 Vault) */}
              <div className="flex flex-col gap-3 bg-surface-container-low rounded-xl p-3.5 border border-outline-variant/30">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Icon
                      name={syncStatus === 'offline' ? 'cloud_off' : 'cloud'}
                      size={16}
                      className={vaultKey ? 'text-secondary' : 'text-on-surface-variant'}
                    />
                    <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-on-surface font-semibold">
                      {t.cloudSyncTitle}
                    </span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full font-mono text-[10px] uppercase tracking-[0.06em] font-semibold ${
                      syncStatus === 'synced'
                        ? 'bg-secondary-fixed text-on-secondary-fixed'
                        : syncStatus === 'error'
                          ? 'bg-error-container text-on-error-container'
                          : 'bg-surface-container-high text-on-surface-variant'
                    }`}
                  >
                    {syncStatusLabel}
                  </span>
                </div>

                {!vaultKey ? (
                  <>
                    <p className="text-[12px] text-on-surface-variant leading-relaxed">
                      {t.cloudSyncPrivacyNote}
                    </p>
                    <button
                      type="button"
                      disabled={syncStatus === 'syncing'}
                      onClick={() => void onEnableCloudSync()}
                      className="w-full h-10 rounded-xl bg-primary text-on-primary font-mono text-[11px] uppercase tracking-[0.08em] font-semibold flex items-center justify-center gap-1.5 hover:opacity-90 disabled:opacity-60 transition-opacity"
                    >
                      <Icon name="cloud" size={15} />
                      <span>{t.cloudSyncEnableBtn}</span>
                    </button>

                    <div className="pt-2 border-t border-outline-variant/30 flex flex-col gap-1.5">
                      <label
                        htmlFor="cloudSyncCodeInput"
                        className="font-mono text-[10px] uppercase tracking-[0.08em] text-on-surface-variant font-semibold"
                      >
                        {t.cloudSyncConnectTitle}
                      </label>
                      <form
                        className="flex items-center gap-1.5"
                        onSubmit={(e) => {
                          e.preventDefault();
                          void onConnectCloudSync(connectCodeInput).then((ok) => {
                            if (ok) setConnectCodeInput('');
                          });
                        }}
                      >
                        <input
                          id="cloudSyncCodeInput"
                          type="text"
                          value={connectCodeInput}
                          onChange={(e) => setConnectCodeInput(e.target.value)}
                          placeholder={t.cloudSyncCodePlaceholder}
                          className="flex-1 min-w-0 h-9 px-2.5 rounded-lg bg-surface border border-outline-variant/60 text-on-surface font-mono text-[11px] uppercase focus:outline-none focus:border-primary"
                        />
                        <button
                          type="submit"
                          disabled={syncStatus === 'syncing' || !connectCodeInput.trim()}
                          className="h-9 px-3 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-on-surface font-mono text-[11px] uppercase tracking-[0.06em] font-semibold flex items-center gap-1 disabled:opacity-50 shrink-0"
                        >
                          <Icon name="link" size={14} />
                          <span>{t.cloudSyncConnectBtn}</span>
                        </button>
                      </form>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex flex-col gap-1.5 bg-surface rounded-lg p-2.5 border border-outline-variant/40">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-secondary font-semibold flex items-center gap-1">
                          <Icon name="key" size={12} />
                          <span>{t.cloudSyncVaultKeyLabel}</span>
                        </span>
                        {formattedLastSynced && (
                          <span className="font-mono text-[10px] text-on-surface-variant">
                            {t.cloudSyncLastSynced(formattedLastSynced)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <code className="font-mono text-[11px] text-on-surface break-all select-all">
                          {vaultKey}
                        </code>
                        <button
                          type="button"
                          onClick={() => void handleCopyVaultKey()}
                          className="px-2.5 py-1 rounded-md bg-surface-container hover:bg-surface-container-high text-on-surface font-mono text-[10px] uppercase tracking-[0.06em] font-semibold flex items-center gap-1 shrink-0"
                        >
                          <Icon name={copiedKey ? 'check' : 'content_copy'} size={12} />
                          <span>{copiedKey ? t.cloudSyncCopiedBtn : t.cloudSyncCopyBtn}</span>
                        </button>
                      </div>
                    </div>

                    <p className="text-[11px] text-on-surface-variant leading-relaxed">
                      {t.cloudSyncSaveKeyWarning}
                    </p>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={syncStatus === 'syncing'}
                        onClick={() => void onSyncNow()}
                        className="flex-1 h-9 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-mono text-[11px] uppercase tracking-[0.06em] font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
                      >
                        <Icon name="refresh" size={13} />
                        <span>{t.cloudSyncSyncNowBtn}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteOpen(false);
                          onDisconnectDevice();
                        }}
                        className="flex-1 h-9 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface-variant font-mono text-[11px] uppercase tracking-[0.06em] font-semibold flex items-center justify-center gap-1.5"
                      >
                        <Icon name="link_off" size={13} />
                        <span>{t.cloudSyncDisconnectBtn}</span>
                      </button>
                    </div>

                    {!confirmDeleteOpen ? (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteOpen(true)}
                        className="w-full h-8 rounded-lg text-error hover:bg-error-container/40 font-mono text-[10px] uppercase tracking-[0.06em] font-semibold flex items-center justify-center gap-1 transition-colors"
                      >
                        <Icon name="delete_outline" size={13} />
                        <span>{t.cloudSyncDeleteBtn}</span>
                      </button>
                    ) : (
                      <div className="flex flex-col gap-2 bg-error-container/30 rounded-lg p-2.5 border border-error/30">
                        <p className="text-[11px] text-on-surface leading-snug font-medium">
                          {t.cloudSyncDeleteConfirmTitle}
                        </p>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteOpen(false)}
                            className="flex-1 h-8 rounded-lg bg-surface text-on-surface font-mono text-[10px] uppercase font-semibold"
                          >
                            {t.cancel}
                          </button>
                          <button
                            type="button"
                            disabled={syncStatus === 'syncing'}
                            onClick={() => {
                              void onDeleteCloudVault().then((ok) => {
                                if (ok) setConfirmDeleteOpen(false);
                              });
                            }}
                            className="flex-1 h-8 rounded-lg bg-error text-on-error font-mono text-[10px] uppercase font-semibold"
                          >
                            {t.cloudSyncDeleteConfirmBtn}
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}

                {syncErrorText && (
                  <p role="alert" className="text-[11px] text-error font-medium">
                    {syncErrorText}
                  </p>
                )}

                <div className="grid grid-cols-2 gap-2 font-mono text-[11px] tracking-wide font-semibold">
                  <button type="button" onClick={onExportBackup}
                    className="h-9 rounded-lg bg-surface-container hover:bg-surface-container-high flex items-center justify-center gap-1.5 uppercase">
                    <Icon name="download" size={14} />
                    <span>{t.cloudSyncExportJsonBtn}</span>
                  </button>
                  <button type="button" onClick={() => { setProfileOpen(false); onOpenImportBackup(); }}
                    className="h-9 rounded-lg bg-surface-container hover:bg-surface-container-high flex items-center justify-center gap-1.5 uppercase">
                    <Icon name="upload" size={14} />
                    <span>{t.backupImport.button}</span>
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
                onClick={() => setConfirmReset(true)}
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
