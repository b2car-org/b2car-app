"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Autocomplete, {
  type AutocompleteOption,
  type AutocompleteProps,
} from "@/app/components/ui/Autocomplete";
import { buildStockAutocompleteOptions } from "@/app/components/stock/StockBreakdownBadge";
import { useOptionalInventario } from "@/app/providers/InventarioProvider";
import { useDebouncedAbortableAsync } from "@/app/hooks/useDebouncedAbortableAsync";
import type { StockItem } from "@/model/stock";

export type StockAutocompleteProps = {
  value: string;
  onChange: (stockId: string, stock?: StockItem) => void;
  tallerId?: string | null;
  proveedorId?: string;
  options?: AutocompleteOption[];
  prependOptions?: AutocompleteOption[];
  excludedIds?: ReadonlySet<string>;
  getCodePrefix?: (stock: StockItem) => string;
  action?: AutocompleteProps["action"];
  restoredSearch?: string;
  placeholder?: string;
  disabled?: boolean;
  isLoading?: boolean;
  dataTestId?: string;
  "aria-label"?: string;
  style?: React.CSSProperties;
  inputStyle?: React.CSSProperties;
};

const EMPTY_INVENTARIO: StockItem[] = [];
const NOOP_SEARCH_STOCKS = async (): Promise<StockItem[]> => [];

export default function StockAutocomplete({
  value,
  onChange,
  tallerId,
  proveedorId,
  options: propsOptions,
  prependOptions = [],
  excludedIds,
  getCodePrefix,
  action,
  restoredSearch,
  placeholder = "Buscar producto...",
  disabled = false,
  isLoading = false,
  dataTestId,
  "aria-label": ariaLabel,
  style,
  inputStyle,
}: StockAutocompleteProps) {
  const inventarioCtx = useOptionalInventario();
  const inventario = inventarioCtx?.inventario ?? EMPTY_INVENTARIO;
  const searchStocks = inventarioCtx?.searchStocks ?? NOOP_SEARCH_STOCKS;
  const getStockById = inventarioCtx?.getStockById;
  const [searchResults, setSearchResults] = useState<StockItem[] | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  const canSearchServer = typeof inventarioCtx?.searchStocks === "function" && Boolean(tallerId);

  const { run, cancel } = useDebouncedAbortableAsync(
    async (signal, term: string) => {
      if (!tallerId) return [];
      return searchStocks(term, {
        tallerId,
        proveedorId,
        pageSize: 25,
        signal,
      });
    },
    {
      debounceMs: 250,
      onStart: () => setIsSearching(true),
      onSuccess: (items) => setSearchResults(items),
      onError: () => setSearchResults([]),
      onFinally: () => setIsSearching(false),
    }
  );

  const handleSearchChange = useCallback(
    (term: string) => {
      const trimmed = term.trim();
      if (!trimmed) {
        cancel();
        setSearchResults(null);
        setIsSearching(false);
        return;
      }
      run(trimmed);
    },
    [cancel, run]
  );

  const isPrependValue = prependOptions.some((opt) => opt.value === value);

  useEffect(() => {
    if (!value || isPrependValue) return;
    if (inventario.some((s) => s.id === value)) return;
    if (propsOptions?.some((opt) => opt.value === value)) return;
    if (typeof getStockById !== "function") return;

    void getStockById(value, { silent: true });
  }, [value, isPrependValue, inventario, propsOptions, getStockById]);

  const filterByExcluded = useCallback(
    <T extends { value?: string; id?: string }>(items: T[]) => {
      if (!excludedIds || excludedIds.size === 0) return items;
      return items.filter((item) => {
        const id = item.value ?? item.id ?? "";
        return id === value || !excludedIds.has(id);
      });
    },
    [excludedIds, value]
  );

  const defaultOptions = useMemo<AutocompleteOption[]>(() => {
    if (propsOptions) {
      return filterByExcluded(propsOptions);
    }
    const filteredInventario = filterByExcluded(inventario ?? []);
    return buildStockAutocompleteOptions(filteredInventario, {
      prependOptions,
      getCodePrefix,
    });
  }, [propsOptions, inventario, prependOptions, getCodePrefix, filterByExcluded]);

  const visibleOptions = useMemo<AutocompleteOption[]>(() => {
    if (searchResults === null) return defaultOptions;

    const filteredResults = filterByExcluded(searchResults);
    const built = buildStockAutocompleteOptions(filteredResults, {
      prependOptions,
      getCodePrefix,
    });

    if (value && !isPrependValue && !built.some((opt) => opt.value === value)) {
      const selectedOption = defaultOptions.find((opt) => opt.value === value);
      if (selectedOption) {
        return [selectedOption, ...built];
      }
      const selectedStock = inventario.find((s) => s.id === value);
      if (selectedStock) {
        const [formatted] = buildStockAutocompleteOptions([selectedStock], { getCodePrefix });
        if (formatted) return [formatted, ...built];
      }
    }

    return built;
  }, [
    searchResults,
    defaultOptions,
    filterByExcluded,
    prependOptions,
    getCodePrefix,
    value,
    isPrependValue,
    inventario,
  ]);

  const handleSelect = useCallback(
    (nextId: string) => {
      const matched =
        searchResults?.find((s) => s.id === nextId) ??
        inventario.find((s) => s.id === nextId);
      onChange(nextId, matched);
    },
    [searchResults, inventario, onChange]
  );

  return (
    <Autocomplete
      options={visibleOptions}
      value={value}
      onChange={handleSelect}
      onSearchChange={canSearchServer ? handleSearchChange : undefined}
      isLoading={isLoading || isSearching}
      placeholder={placeholder}
      disabled={disabled}
      action={action}
      restoredSearch={restoredSearch}
      dataTestId={dataTestId}
      aria-label={ariaLabel}
      style={style}
      inputStyle={inputStyle}
    />
  );
}
