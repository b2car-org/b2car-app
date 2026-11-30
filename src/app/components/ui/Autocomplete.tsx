"use client";

import { useState, useRef, useEffect, useId, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { COLOR } from "@/theme/theme";
import { ChevronDown, Plus, X } from "lucide-react";

export interface AutocompleteOption {
  value: string;
  label: string;
  labelNode?: ReactNode;
  secondaryLabel?: ReactNode;
  searchText?: string;
  icon?: ReactNode;
}

export interface AutocompleteProps {
  options: AutocompleteOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  style?: React.CSSProperties;
  inputStyle?: React.CSSProperties;
  optionLabelStyle?: React.CSSProperties;
  allowCustomValue?: boolean;
  isLoading?: boolean;
  dataTestId?: string;
  hideClearButton?: boolean;
  onSearchChange?: (term: string) => void;
  onInputChange?: (text: string) => void;
  action?: { label: string; secondaryLabel?: string; onSelect: (search: string) => void };
  restoredSearch?: string;
  "aria-label"?: string;
  maxLength?: number;
}

export default function Autocomplete({
  options,
  value,
  onChange,
  placeholder = "Buscar...",
  disabled = false,
  style,
  inputStyle,
  optionLabelStyle,
  allowCustomValue = false,
  isLoading = false,
  dataTestId,
  hideClearButton = false,
  onSearchChange,
  onInputChange,
  action,
  restoredSearch,
  "aria-label": ariaLabel,
  maxLength,
}: AutocompleteProps) {
  const [isOpen, setIsOpen] = useState(restoredSearch !== undefined);
  const [searchTerm, setSearchTerm] = useState(restoredSearch ?? "");
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [dropdownStyle, setDropdownStyle] = useState<React.CSSProperties | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const showAction = Boolean(action) && !isLoading;

  // Filtrar opciones basadas en el término de búsqueda
  const filteredOptions = onSearchChange
    ? options
    : options.filter((option) => {
        if (!searchTerm.trim()) return true;
        const term = searchTerm.toLowerCase().trim();
        const searchable = `${option.label} ${option.searchText ?? ""}`.toLowerCase();
        return searchable.includes(term);
      });

  const actionOption: (Omit<AutocompleteOption, "value"> & { value: null }) | null = showAction && action ? {
    value: null,
    label: action.label,
    secondaryLabel: action.secondaryLabel,
    icon: <Plus size={14} aria-hidden="true" />,
  } : null;
  const actionFirst = Boolean(actionOption) && !searchTerm.trim();
  const menuOptions = actionOption
    ? actionFirst ? [actionOption, ...filteredOptions] : [...filteredOptions, actionOption]
    : filteredOptions;

  // Encontrar la opción seleccionada
  const selectedOption = options.find((opt) => opt.value === value);

  useEffect(() => {
    if (restoredSearch !== undefined && !disabled) inputRef.current?.focus();
  }, [restoredSearch, disabled]);

  useEffect(() => {
    if (showAction && isOpen && highlightedIndex >= 0) {
      document.getElementById(`${listId}-${highlightedIndex}`)?.scrollIntoView?.({ block: "nearest" });
    }
  }, [showAction, highlightedIndex, isOpen, listId]);

  const onSearchChangeRef = useRef(onSearchChange);
  useEffect(() => {
    onSearchChangeRef.current = onSearchChange;
  });

  // Cerrar dropdown cuando se hace clic fuera
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node) &&
        !dropdownRef.current?.contains(event.target as Node)
      ) {
        setIsOpen(false);
        if (!allowCustomValue) {
          setSearchTerm("");
          onSearchChangeRef.current?.("");
        }
        setHighlightedIndex(-1);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [allowCustomValue]);

  useEffect(() => {
    if (!isOpen || disabled) return;

    const updatePosition = () => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const viewportHeight = window.innerHeight || 0;
      const spaceBelow = Math.max(0, viewportHeight - rect.bottom - 8);
      const spaceAbove = Math.max(0, rect.top - 8);
      const placeAbove = spaceBelow < 180 && spaceAbove > spaceBelow;
      const maxHeight = Math.min(300, Math.max(140, placeAbove ? spaceAbove : spaceBelow));

      setDropdownStyle(
        placeAbove
          ? {
              position: "fixed",
              bottom: viewportHeight - rect.top + 4,
              left: rect.left,
              width: rect.width,
              maxHeight,
              zIndex: 2000,
            }
          : {
              position: "fixed",
              top: rect.bottom + 4,
              left: rect.left,
              width: rect.width,
              maxHeight,
              zIndex: 2000,
            }
      );
    };

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [isOpen, disabled]);

  useEffect(() => {
    // Avoid injecting duplicate keyframes when multiple Autocomplete instances mount.
    const styleId = "autocomplete-spinner-keyframes";
    if (typeof document === "undefined") return;
    if (document.getElementById(styleId)) return;

    const el = document.createElement("style");
    el.id = styleId;
    el.textContent = `@keyframes autocomplete-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`;
    document.head.appendChild(el);
  }, []);

  // Manejar navegación con teclado
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;

    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setIsOpen(true);
        setHighlightedIndex((prev) =>
          prev < menuOptions.length - 1 ? prev + 1 : prev
        );
        break;
      case "ArrowUp":
        e.preventDefault();
        setHighlightedIndex((prev) => (prev > 0 ? prev - 1 : -1));
        break;
      case "Enter": {
        e.preventDefault();
        const highlightedOption = menuOptions[highlightedIndex];
        if (highlightedOption && highlightedOption.value !== null) {
          handleSelect(highlightedOption);
        } else if (highlightedOption && isOpen) {
          handleAction();
        } else if (allowCustomValue && searchTerm.trim()) {
          // Si se permite valor personalizado, usar lo que escribió el usuario
          onChange(searchTerm.trim());
          setIsOpen(false);
          setHighlightedIndex(-1);
        }
        break;
      }
      case "Escape":
        if (showAction && isOpen) {
          e.preventDefault();
          e.stopPropagation();
        }
        setIsOpen(false);
        if (!allowCustomValue) {
          setSearchTerm("");
          onSearchChange?.("");
        }
        setHighlightedIndex(-1);
        inputRef.current?.blur();
        break;
      case "Tab":
        setIsOpen(false);
        if (allowCustomValue && searchTerm.trim()) {
          onChange(searchTerm.trim());
        }
        break;
    }
  };

  const handleSelect = (option: AutocompleteOption) => {
    onChange(option.value);
    setIsOpen(false);
    setSearchTerm("");
    onSearchChange?.("");
    setHighlightedIndex(-1);
  };

  const handleAction = () => {
    const query = searchTerm.trim();
    setIsOpen(false);
    setHighlightedIndex(-1);
    action?.onSelect(query);
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange("");
    setSearchTerm("");
    onSearchChange?.("");
    setIsOpen(false);
    inputRef.current?.focus();
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newValue = e.target.value;
    setSearchTerm(newValue);
    onInputChange?.(newValue);
    onSearchChange?.(newValue);
    setIsOpen(true);
    setHighlightedIndex(-1);
  };

  const handleInputClick = () => {
    if (!disabled) {
      setIsOpen(!isOpen);
    }
  };

  const handleBlur = () => {
    // Si se permite valor personalizado, asegurar que se guarde lo escrito
    if (allowCustomValue) {
      if (searchTerm.trim()) {
        onChange(searchTerm.trim());
      } else if (!value) {
        // If it was already empty, ensure it stays empty
        onChange("");
      }
    }
  };

  return (
    <div ref={containerRef} style={{ ...styles.container, ...style }}>
      <div style={styles.inputWrapper}>
        <input
          ref={inputRef}
          type="text"
          aria-label={ariaLabel}
          role={showAction ? "combobox" : undefined}
          aria-expanded={showAction ? isOpen : undefined}
          aria-autocomplete={showAction ? "list" : undefined}
          aria-controls={showAction && isOpen ? listId : undefined}
          aria-activedescendant={showAction && isOpen && highlightedIndex >= 0 ? `${listId}-${highlightedIndex}` : undefined}
          maxLength={maxLength}
          data-testid={dataTestId}
          style={{
            ...styles.input,
            ...(inputStyle ?? {}),
            ...(disabled && styles.inputDisabled),
          }}
          value={
            isOpen
              ? searchTerm
              : selectedOption?.label || (allowCustomValue ? value : "")
          }
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          onClick={handleInputClick}
          onBlur={handleBlur}
          placeholder={placeholder}
          disabled={disabled}
          autoComplete="off"
        />
        <div style={styles.iconContainer}>
          {value && !disabled && !hideClearButton && (
            <button
              type="button"
              onClick={handleClear}
              style={styles.clearButton}
              aria-label="Limpiar"
              data-testid="autocomplete-clear-button"
            >
              <X size={16} color={COLOR.TEXT.SECONDARY} />
            </button>
          )}
          <ChevronDown
            size={18}
            color={disabled ? COLOR.TEXT.TERTIARY : COLOR.TEXT.SECONDARY}
            style={{
              transform: isOpen ? "rotate(180deg)" : "rotate(0deg)",
              transition: "transform 0.2s",
            }}
            onClick={() => setIsOpen(!isOpen)}
          />
        </div>
      </div>

      {isOpen && !disabled
        ? createPortal(
            <div
              ref={dropdownRef}
              id={showAction ? listId : undefined}
              role={showAction ? "listbox" : undefined}
              style={{ ...styles.dropdown, ...(dropdownStyle ?? {}) }}
            >
              {isLoading ? (
                <div style={styles.spinnerContainer} aria-label="Cargando opciones">
                  <div style={styles.spinner} />
                </div>
              ) : (
                <>
                  {!filteredOptions.length && !actionFirst && (
                    <div style={styles.emptyState} aria-label="Sin resultados">
                      {searchTerm.trim() ? "Sin resultados" : "No hay opciones"}
                    </div>
                  )}
                  {menuOptions.map((option, index) => {
                    const isAction = option.value === null;
                    const selected = !isAction && value === option.value;
                    return (
                      <div
                        key={isAction ? "action" : `option-${option.value}`}
                        id={showAction ? `${listId}-${index}` : undefined}
                        role={showAction ? "option" : undefined}
                        aria-selected={showAction ? selected : undefined}
                        style={{
                          ...styles.option,
                          ...(highlightedIndex === index && styles.optionHighlighted),
                          ...(selected && styles.optionSelected),
                        }}
                        onClick={() => isAction ? handleAction() : handleSelect(option)}
                        onMouseDown={isAction ? (event) => event.preventDefault() : undefined}
                        onMouseEnter={() => setHighlightedIndex(index)}
                      >
                        <div style={styles.optionContent}>
                          <span style={styles.optionLabelRow}>
                            {option.icon && <span style={styles.optionIcon}>{option.icon}</span>}
                            <span style={{ ...styles.optionLabel, ...(optionLabelStyle ?? {}) }}>
                              {option.labelNode ?? option.label}
                            </span>
                          </span>
                          {option.secondaryLabel && <span style={styles.optionSecondary}>{option.secondaryLabel}</span>}
                        </div>
                      </div>
                    );
                  })}
                </>
              )}
            </div>,
            document.body
          )
        : null}
    </div>
  );
}

const styles = {
  container: {
    position: "relative",
    width: "100%",
  },
  inputWrapper: {
    position: "relative",
    display: "flex",
    alignItems: "center",
  },
  input: {
    width: "100%",
    padding: "8px 40px 8px 10px",
    borderRadius: 8,
    border: `1px solid ${COLOR.BORDER.SUBTLE}`,
    backgroundColor: COLOR.INPUT.PRIMARY.BACKGROUND,
    fontSize: 14,
    outline: "none",
    transition: "border-color 0.2s",
    cursor: "pointer",
  },
  inputDisabled: {
    backgroundColor: COLOR.BACKGROUND.PRIMARY,
    cursor: "not-allowed",
    color: COLOR.TEXT.TERTIARY,
  },
  iconContainer: {
    position: "absolute",
    right: 8,
    display: "flex",
    alignItems: "center",
    gap: 4,
    cursor: "pointer",
  },
  clearButton: {
    border: "none",
    background: "transparent",
    cursor: "pointer",
    padding: 4,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 4,
    transition: "background 0.2s",
  },
  dropdown: {
    position: "fixed",
    backgroundColor: COLOR.BACKGROUND.SECONDARY,
    border: `1px solid ${COLOR.BORDER.SUBTLE}`,
    borderRadius: 8,
    boxShadow: "0 4px 12px rgba(0, 0, 0, 0.1)",
    zIndex: 2000,
    maxHeight: 300,
    overflowX: "hidden",
    overflowY: "auto",
  },
  option: {
    padding: "10px 12px",
    cursor: "pointer",
    transition: "background 0.15s",
    borderBottom: `1px solid ${COLOR.BORDER.SUBTLE}`,
  },
  optionHighlighted: {
    backgroundColor: COLOR.BACKGROUND.PRIMARY,
  },
  optionSelected: {
    backgroundColor: COLOR.BACKGROUND.SUBTLE,
  },
  optionContent: {
    display: "flex",
    flexDirection: "column",
  },
  optionLabelRow: {
    display: "flex",
    alignItems: "center",
    gap: 8,
  },
  optionIcon: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    color: COLOR.TEXT.SECONDARY,
  },
  optionLabel: {
    fontSize: 14,
    color: COLOR.TEXT.PRIMARY,
    fontWeight: 500,
  },
  optionSecondary: {
    fontSize: 12,
    color: COLOR.TEXT.SECONDARY,
    display: "inline-flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 4,
  },
  spinnerContainer: {
    padding: "12px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  spinner: {
    width: 18,
    height: 18,
    borderRadius: "50%",
    border: `2px solid ${COLOR.BORDER.SUBTLE}`,
    borderTopColor: COLOR.ACCENT.PRIMARY,
    animation: "autocomplete-spin 0.8s linear infinite",
  },
  emptyState: {
    padding: "12px",
    color: COLOR.TEXT.SECONDARY,
    fontSize: 13,
  },
} as const;
