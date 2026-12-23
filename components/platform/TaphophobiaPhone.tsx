'use client';

import { useEffect, useState } from 'react';

type PhoneAction = {
  id: string;
  label: string;
  action?: string;
  shortcut?: string;
  tone?: 'primary' | 'secondary' | 'danger';
  detail?: string;
  disabled?: boolean;
};

type PhoneLayout = {
  asset: string;
  screen: 'pin' | 'contacts';
  entered: string;
  pinLength: number;
  hints?: string[];
  hintTotal?: number;
};

export function TaphophobiaPhone({
  phone,
  actions,
  assetBase,
  title,
  detail,
  onAction,
}: {
  phone: PhoneLayout;
  actions: readonly PhoneAction[];
  assetBase: string;
  title: string;
  detail?: string;
  onAction: (action: string) => void;
}) {
  const asset = /^(https?:|data:|\/)/.test(phone.asset)
    ? phone.asset
    : `${assetBase}${phone.asset.replace(/^\//, '')}`;
  const digits = Array.from({ length: Math.max(1, phone.pinLength) }, (_, index) => index < phone.entered.length ? '•' : '—').join(' ');
  const hints = phone.screen === 'pin' ? (phone.hints ?? []) : [];
  const hintTotal = phone.hintTotal ?? hints.length;
  const [showHints, setShowHints] = useState(false);

  useEffect(() => {
    setShowHints(false);
  }, [phone.screen]);

  return (
    <div className={`taphophone${hints.length ? ' has-hints' : ''}`} aria-label={title}>
      <div className="taphophone-frame" style={{ backgroundImage: `url("${asset}")` }}>
        <div className={`taphophone-screen${phone.screen === 'pin' && hints.length ? ' has-forgot' : ''}`}>
          {showHints && hints.length > 0 ? (
            <div className="taphophone-hints-view">
              <div className="taphophone-hints-head">
                <span>ВОСПОМИНАНИЯ</span>
                <span>{hints.length} / {hintTotal}</span>
              </div>
              <ol className="taphophone-hints-list" aria-live="polite">
                {hints.map((hint, index) => (
                  <li key={`${index}-${hint}`}>
                    <span className="taphophone-hint-index" aria-hidden="true">{index + 1}</span>
                    <p>{hint}</p>
                  </li>
                ))}
              </ol>
              <button
                type="button"
                className="taphophone-back"
                onClick={() => setShowHints(false)}
              >
                ← К ВВОДУ PIN
              </button>
            </div>
          ) : phone.screen === 'pin' ? (
            <>
              <div className="taphophone-screen-head">{title}</div>
              <div className="taphophone-prompt">ВВЕДИТЕ PIN</div>
              <div className="taphophone-pin" aria-label={`Введено ${phone.entered.length} из ${phone.pinLength}`}>{digits}</div>
              {detail && <div className="taphophone-detail">{detail}</div>}
              <div className="taphophone-actions is-keypad">
                {actions.map((action) => (
                  <button
                    key={action.id}
                    type="button"
                    className={`taphophone-button${action.tone === 'danger' ? ' is-danger' : ''}${action.tone === 'primary' ? ' is-primary' : ''}`}
                    disabled={action.disabled}
                    onClick={() => onAction(action.action ?? action.id)}
                  >
                    {action.label}
                  </button>
                ))}
              </div>
              {hints.length > 0 && (
                <button
                  type="button"
                  className="taphophone-forgot"
                  onClick={() => setShowHints(true)}
                >
                  ЗАБЫЛИ ПАРОЛЬ?
                </button>
              )}
            </>
          ) : (
            <div className="taphophone-contacts-view">
              <div className="taphophone-contacts-top">
                <span className="taphophone-contacts-title">ВСЕ КОНТАКТЫ</span>
                <span className="taphophone-contacts-count">{actions.length}</span>
              </div>
              {detail && <div className="taphophone-contacts-detail">{detail}</div>}
              <div className="taphophone-contacts-list" role="list">
                {actions.map((action, index) => (
                  <button
                    key={action.id}
                    type="button"
                    className="taphophone-contact"
                    role="listitem"
                    disabled={action.disabled}
                    onClick={() => onAction(action.action ?? action.id)}
                  >
                    <span className={`taphophone-contact-avatar is-tone-${index % 4}`} aria-hidden="true">
                      {Array.from(action.label)[0]?.toUpperCase() ?? '?'}
                    </span>
                    <span className="taphophone-contact-body">
                      <span className="taphophone-contact-name">{action.label}</span>
                      {action.detail && <span className="taphophone-contact-number">{action.detail}</span>}
                    </span>
                    {action.shortcut && <span className="taphophone-contact-key" aria-hidden="true">{action.shortcut}</span>}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
