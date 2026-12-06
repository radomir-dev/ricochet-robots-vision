const PREFIX = "ricochet.pref.";
const values = new Map<string, unknown>();
const listeners = new Map<string, Set<(value: unknown) => void>>();

export interface LocalStorageState<T> {
  get(): T;
  set(value: T | ((previous: T) => T)): void;
  remove(): void;
  subscribe(listener: (value: T) => void): () => void;
}

/**
 * Same shape as usehooks-ts `useLocalStorage`, minus React: reads once, writes
 * on set, supports updater functions, and keeps every instance and tab in sync.
 */
export function useLocalStorage<T>(key: string, initialValue: T | (() => T)): LocalStorageState<T> {
  const storageKey = PREFIX + key;
  const fallback = (): T => (typeof initialValue === "function" ? (initialValue as () => T)() : initialValue);

  const current = (): T => {
    if (!values.has(storageKey)) values.set(storageKey, read(storageKey, fallback()));
    return values.get(storageKey) as T;
  };

  return {
    get: current,
    set: (next) => {
      const previous = current();
      const value = typeof next === "function" ? (next as (value: T) => T)(previous) : next;
      values.set(storageKey, value);
      try {
        localStorage.setItem(storageKey, JSON.stringify(value));
      } catch {
        // Private mode or a full quota: the choice just will not survive the tab.
      }
      emit(storageKey, value);
    },
    remove: () => {
      values.set(storageKey, fallback());
      try {
        localStorage.removeItem(storageKey);
      } catch {
        // ignore
      }
      emit(storageKey, fallback());
    },
    subscribe: (listener) => {
      const set = listeners.get(storageKey) ?? new Set<(value: unknown) => void>();
      listeners.set(storageKey, set);
      set.add(listener as (value: unknown) => void);
      return () => set.delete(listener as (value: unknown) => void);
    },
  };
}

/** Two-way binding between a checkbox and a stored boolean. */
export function useCheckbox(input: HTMLInputElement, state: LocalStorageState<boolean>): void {
  input.checked = state.get();
  input.addEventListener("change", () => state.set(input.checked));
  state.subscribe((value) => {
    if (input.checked !== value) input.checked = value;
  });
}

function emit(storageKey: string, value: unknown): void {
  for (const listener of listeners.get(storageKey) ?? []) listener(value);
}

function read<T>(storageKey: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(storageKey);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

window.addEventListener("storage", (event) => {
  if (event.key === null) return;
  values.delete(event.key);
  emit(event.key, read(event.key, values.get(event.key)));
});
