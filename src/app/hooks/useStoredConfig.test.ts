import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useStoredConfig } from "./useStoredConfig";

type SampleConfig = {
  showPrices: boolean;
  showDiscounts: boolean;
  label: string;
};

const STORAGE_KEY = "b2car.test.sampleConfig";
const DEFAULTS: SampleConfig = {
  showPrices: true,
  showDiscounts: false,
  label: "default",
};

describe("useStoredConfig", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it("usa los valores por defecto cuando no hay nada guardado", () => {
    const { result } = renderHook(() => useStoredConfig(STORAGE_KEY, DEFAULTS));
    expect(result.current.config).toEqual(DEFAULTS);
  });

  it("actualiza el estado y persiste en localStorage", () => {
    const { result } = renderHook(() => useStoredConfig(STORAGE_KEY, DEFAULTS));

    act(() => {
      result.current.updateConfig({ showPrices: false, label: "custom" });
    });

    expect(result.current.config).toEqual({
      showPrices: false,
      showDiscounts: false,
      label: "custom",
    });
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}")).toEqual({
      showPrices: false,
      showDiscounts: false,
      label: "custom",
    });
  });

  it("ignora campos con tipo inválido o JSON corrupto haciendo fallback a defaults", () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ showPrices: "no-bool", showDiscounts: true, extra: 123 })
    );

    const { result, unmount } = renderHook(() => useStoredConfig(STORAGE_KEY, DEFAULTS));
    expect(result.current.config).toEqual({
      showPrices: true,
      showDiscounts: true,
      label: "default",
    });
    unmount();

    window.localStorage.setItem(STORAGE_KEY, "{invalid-json");
    const { result: fallbackResult } = renderHook(() =>
      useStoredConfig(STORAGE_KEY, DEFAULTS)
    );
    expect(fallbackResult.current.config).toEqual(DEFAULTS);
  });

  it("sincroniza cambios cuando otra pestaña actualiza localStorage", () => {
    const { result } = renderHook(() => useStoredConfig(STORAGE_KEY, DEFAULTS));

    expect(result.current.config.showDiscounts).toBe(false);

    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ showPrices: false, showDiscounts: true, label: "other-tab" })
    );

    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: STORAGE_KEY }));
    });

    expect(result.current.config).toEqual({
      showPrices: false,
      showDiscounts: true,
      label: "other-tab",
    });
  });

  it("tolera errores de localStorage sin lanzar excepciones", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });

    const { result } = renderHook(() => useStoredConfig(STORAGE_KEY, DEFAULTS));
    expect(result.current.config).toEqual(DEFAULTS);

    act(() => {
      result.current.updateConfig({ showPrices: false });
    });
    expect(result.current.config.showPrices).toBe(false);
  });

  it("soporta updater funcional, valores primitivos y parse personalizado", () => {
    const { result: objResult } = renderHook(() =>
      useStoredConfig(STORAGE_KEY, DEFAULTS)
    );

    act(() => {
      objResult.current.updateConfig((prev) => ({
        ...prev,
        showDiscounts: !prev.showDiscounts,
      }));
    });
    expect(objResult.current.config.showDiscounts).toBe(true);

    const BOOL_KEY = "b2car.test.boolFlag";
    window.localStorage.setItem(BOOL_KEY, "1");
    const { result: boolResult } = renderHook(() =>
      useStoredConfig(BOOL_KEY, false, (raw) => raw === true || raw === 1)
    );
    expect(boolResult.current.config).toBe(true);

    act(() => {
      boolResult.current.updateConfig(false);
    });
    expect(boolResult.current.config).toBe(false);
    expect(window.localStorage.getItem(BOOL_KEY)).toBe("false");
  });
});
