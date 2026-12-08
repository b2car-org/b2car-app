"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Autocomplete, { type AutocompleteOption } from "@/app/components/ui/Autocomplete";
import { useOptionalProductos, type Producto } from "@/app/providers/ProductosProvider";
import { useDebouncedAbortableAsync } from "@/app/hooks/useDebouncedAbortableAsync";

export type ProductoAutocompleteProps = {
  value: string;
  onChange: (productoId: string, producto?: Producto) => void;
  prependOptions?: AutocompleteOption[];
  fallbackOption?: AutocompleteOption | null;
  formatOption?: (producto: Producto) => AutocompleteOption;
  placeholder?: string;
  disabled?: boolean;
  isLoading?: boolean;
  dataTestId?: string;
  style?: React.CSSProperties;
};

const defaultFormatOption = (p: Producto): AutocompleteOption => ({
  value: p.id,
  label: p.nombre,
  secondaryLabel: p.codigo,
  searchText: p.codigo,
});

const EMPTY_PRODUCTOS: Producto[] = [];
const NOOP_SEARCH_PRODUCTOS = async (): Promise<Producto[]> => [];

export default function ProductoAutocomplete({
  value,
  onChange,
  prependOptions = [],
  fallbackOption = null,
  formatOption = defaultFormatOption,
  placeholder = "Buscar producto...",
  disabled = false,
  isLoading = false,
  dataTestId,
  style,
}: ProductoAutocompleteProps) {
  const productosCtx = useOptionalProductos();
  const productos = productosCtx?.productos ?? EMPTY_PRODUCTOS;
  const searchProductos = productosCtx?.searchProductos ?? NOOP_SEARCH_PRODUCTOS;
  const getProductoById = productosCtx?.getProductoById;
  const [searchResults, setSearchResults] = useState<Producto[] | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [resolvedProducto, setResolvedProducto] = useState<Producto | null>(null);

  const canSearchServer = typeof productosCtx?.searchProductos === "function";

  const { run, cancel } = useDebouncedAbortableAsync(
    async (signal, term: string) => {
      return searchProductos(term, { pageSize: 25, signal });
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
    const alreadyKnown =
      productos.some((p) => p.id === value) ||
      searchResults?.some((p) => p.id === value) ||
      resolvedProducto?.id === value;
    if (alreadyKnown || typeof getProductoById !== "function") return;

    let active = true;
    void Promise.resolve(getProductoById(value, { silent: true })).then((res) => {
      if (active && res?.producto && res.producto.id === value) {
        setResolvedProducto(res.producto);
      }
    });
    return () => {
      active = false;
    };
  }, [value, isPrependValue, productos, searchResults, resolvedProducto, getProductoById]);

  const visibleProductos = useMemo(() => {
    const base = searchResults !== null ? searchResults : productos;
    if (
      resolvedProducto &&
      resolvedProducto.id === value &&
      !base.some((p) => p.id === resolvedProducto.id)
    ) {
      return [resolvedProducto, ...base];
    }
    return base;
  }, [productos, searchResults, resolvedProducto, value]);

  const options = useMemo<AutocompleteOption[]>(() => {
    const list = [...prependOptions, ...visibleProductos.map(formatOption)];
    if (
      value &&
      !isPrependValue &&
      fallbackOption &&
      fallbackOption.value === value &&
      !list.some((opt) => opt.value === value)
    ) {
      list.push(fallbackOption);
    }
    return list;
  }, [prependOptions, visibleProductos, formatOption, value, isPrependValue, fallbackOption]);

  const handleSelect = useCallback(
    (nextId: string) => {
      const matched = visibleProductos.find((p) => p.id === nextId);
      if (matched) setResolvedProducto(matched);
      onChange(nextId, matched);
    },
    [visibleProductos, onChange]
  );

  return (
    <Autocomplete
      options={options}
      value={value}
      onChange={handleSelect}
      onSearchChange={canSearchServer ? handleSearchChange : undefined}
      isLoading={isLoading || isSearching}
      placeholder={placeholder}
      disabled={disabled}
      dataTestId={dataTestId}
      style={style}
    />
  );
}
