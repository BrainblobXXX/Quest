'use client';

type PhoneAction = {
  id: string;
  label: string;
  action?: string;
  shortcut?: string;
  tone?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
};

type PhoneLayout = {
  asset: string;
  screen: 'pin' | 'contacts';
  entered: string;
  pinLength: number;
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

  return (
    <div className="taphophone" aria-label={title}>
      <div className="taphophone-frame" style={{ backgroundImage: `url("${asset}")` }}>
        <div className="taphophone-screen">
          <div className="taphophone-screen-head">{title}</div>
          {phone.screen === 'pin' ? (
            <>
              <div className="taphophone-prompt">ВВЕДИТЕ PIN</div>
              <div className="taphophone-pin" aria-label={`Введено ${phone.entered.length} из ${phone.pinLength}`}>{digits}</div>
            </>
          ) : (
            <div className="taphophone-prompt">СПИСОК КОНТАКТОВ</div>
          )}
          {detail && <div className="taphophone-detail">{detail}</div>}
          <div className={`taphophone-actions ${phone.screen === 'pin' ? 'is-keypad' : 'is-contacts'}`}>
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
        </div>
      </div>
    </div>
  );
}
