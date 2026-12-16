import { useEffect, useRef, useState } from 'react';

const ACCENT = '#0A44BD';

export interface StatusOption<T extends string> {
  value: T;
  label: string;
}

interface AdminCardActionsProps<T extends string> {
  itemName: string;
  currentStatus: T;
  statusOptions: readonly StatusOption<T>[];
  disabled?: boolean;
  onChangeStatus: (next: T) => void;
  onDelete: () => void;
  deleteLabel?: string;
  statusLabel?: string;
}

export function AdminCardActions<T extends string>({
  itemName,
  currentStatus,
  statusOptions,
  disabled = false,
  onChangeStatus,
  onDelete,
  deleteLabel = 'Delete',
  statusLabel = 'Change status',
}: AdminCardActionsProps<T>) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="volunteers-card-actions" style={{ position: 'relative', flex: '0 0 auto' }}>
      <button
        type="button"
        className="admin-icon-btn"
        aria-label={`${statusLabel} for ${itemName}`}
        aria-haspopup="menu"
        aria-expanded={open}
        title={statusLabel}
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
      >
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
        </svg>
      </button>

      <button
        type="button"
        className="admin-icon-btn admin-icon-btn--danger"
        aria-label={`${deleteLabel} ${itemName}`}
        title={deleteLabel}
        disabled={disabled}
        onClick={onDelete}
      >
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="3 6 5 6 21 6" />
          <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
          <path d="M10 11v6" />
          <path d="M14 11v6" />
          <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
        </svg>
      </button>

      {open && (
        <div role="menu" aria-label={statusLabel} className="admin-status-menu">
          {statusOptions.map((opt) => {
            const active = opt.value === currentStatus;
            return (
              <button
                key={opt.value}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                className="admin-status-menu-item"
                style={{
                  color: active ? ACCENT : '#111',
                  fontWeight: active ? 700 : 500,
                }}
                onClick={() => {
                  setOpen(false);
                  if (opt.value !== currentStatus) {
                    onChangeStatus(opt.value);
                  }
                }}
              >
                <span>{opt.label}</span>
                {active && (
                  <svg
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
