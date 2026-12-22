import { useCallback, useState } from 'react';

export default function useSetting(name, options) {
  const key = `threathunter-${name}`;
  const [value, setValue] = useState(() => {
    try {
      const saved = localStorage.getItem(key);
      return options.includes(saved) ? saved : options[0];
    } catch {
      return options[0];
    }
  });

  const save = useCallback((next) => {
    setValue(next);
    try {
      localStorage.setItem(key, next);
    } catch {
      // The choice still applies until the page closes.
    }
  }, [key]);

  return [value, save];
}
