import { css } from "@emotion/react";
import { COLOR } from "@/theme/theme";

export const tabNavStyles = {
  list: css({
    display: "flex",
    gap: 24,
    borderBottom: `1px solid ${COLOR.BORDER.SUBTLE}`,
    overflowX: "auto",
    scrollbarWidth: "none",
    "&::-webkit-scrollbar": { display: "none" },
  }),
  item: css({
    display: "inline-flex",
    alignItems: "center",
    gap: 8,
    whiteSpace: "nowrap",
    padding: "10px 4px 12px",
    marginBottom: -1,
    borderBottom: "2px solid transparent",
    color: COLOR.TEXT.SECONDARY,
    fontSize: 15,
    fontWeight: 500,
    textDecoration: "none",
  }),
  active: css({
    color: COLOR.ACCENT.PRIMARY,
    fontWeight: 600,
    borderBottomColor: COLOR.ACCENT.PRIMARY,
  }),
  link: css({
    transition: "color 150ms ease, border-color 150ms ease",
    "&:hover:not([aria-current])": { color: COLOR.TEXT.PRIMARY },
    "&:focus-visible": {
      outline: `2px solid ${COLOR.ACCENT.PRIMARY}`,
      outlineOffset: 2,
      borderRadius: 4,
    },
  }),
};
