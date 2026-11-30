"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type ConfigUpdate<T> =
  | ((prev: T) => T)
  | (T extends Record<string, unknown> ? Partial<T> : T);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function defaultParse<T>(raw: unknown, defaultConfig: T): T {
  if (!isPlainObject(defaultConfig)) {
    return typeof raw === typeof defaultConfig ? (raw as T) : defaultConfig;
  }
  if (!isPlainObject(raw)) return defaultConfig;
  const result: Record<string, unknown> = { ...defaultConfig };
  for (const key of Object.keys(defaultConfig)) {
    if (typeof raw[key] === typeof defaultConfig[key]) {
      result[key] = raw[key];
    }
  }
  return result as T;
}

function readStoredConfig<T>(
  storageKey: string,
  defaultConfig: T,
  parse?: (raw: unknown) => T
): T {
  if (typeof window === "undefined") return defaultConfig;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return defaultConfig;
    const parsed: unknown = JSON.parse(raw);
    return parse ? parse(parsed) : defaultParse(parsed, defaultConfig);
  } catch {
    return defaultConfig;
  }
}

function writeStoredConfig<T>(storageKey: string, config: T): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(config));
  } catch {
    // Sin almacenamiento disponible (modo privado o bloqueado).
  }
}

export function useStoredConfig<T>(
  storageKey: string,
  defaultConfig: T,
  parse?: (raw: unknown) => T
) {
  const [config, setConfig] = useState<T>(defaultConfig);
  const defaultConfigRef = useRef(defaultConfig);
  defaultConfigRef.current = defaultConfig;
  const parseRef = useRef(parse);
  parseRef.current = parse;

  useEffect(() => {
    const load = () =>
      readStoredConfig(storageKey, defaultConfigRef.current, parseRef.current);

    setConfig(load());

    const onStorage = (e: StorageEvent) => {
      if (e.key === storageKey) {
        setConfig(load());
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [storageKey]);

  const updateConfig = useCallback(
    (update: ConfigUpdate<T>) => {
      setConfig((prev) => {
        const next =
          typeof update === "function"
            ? (update as (prev: T) => T)(prev)
            : isPlainObject(prev) && isPlainObject(update)
            ? ({ ...prev, ...update } as T)
            : (update as T);
        writeStoredConfig(storageKey, next);
        return next;
      });
    },
    [storageKey]
  );

  return { config, updateConfig };
}
