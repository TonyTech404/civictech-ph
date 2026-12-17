import { useRef, useState } from 'react';

/**
 * Spam guard for public forms; pairs with functions/_lib/formGuard.ts.
 * Spread `guardFields()` into the JSON body and render `<FormHoneypot />` inside the form.
 */
export function useFormGuard() {
  const startedAt = useRef(Date.now());
  const [website, setWebsite] = useState('');
  return {
    website,
    setWebsite,
    guardFields: () => ({ website, elapsedMs: Date.now() - startedAt.current }),
  };
}

/** Hidden from people and screen readers; bots that fill every input give themselves away. */
export function FormHoneypot({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div
      aria-hidden="true"
      style={{
        position: 'absolute',
        left: '-10000px',
        top: 'auto',
        width: 1,
        height: 1,
        overflow: 'hidden',
      }}
    >
      <label htmlFor={id}>Website</label>
      <input
        id={id}
        type="text"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
