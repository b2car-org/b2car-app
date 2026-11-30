import { css } from "@emotion/react";
import { COLOR } from "@/theme/theme";

const base = css({
  borderRadius: 8,
  fontSize: 14,
  fontWeight: 600,
  cursor: "pointer",
  transition: "background-color 0.15s ease, border-color 0.15s ease, opacity 0.15s ease",
  "&:disabled": {
    opacity: 0.5,
    cursor: "not-allowed",
  },
});

export const operacionFormButtonStyles = {
  cancel: css(base, {
    padding: "10px 18px",
    border: `1px solid ${COLOR.BORDER.SUBTLE}`,
    backgroundColor: COLOR.BACKGROUND.SECONDARY,
    color: COLOR.TEXT.SECONDARY,
    "&:hover:not(:disabled)": {
      backgroundColor: COLOR.BACKGROUND.SUBTLE,
      borderColor: COLOR.BORDER.DEFAULT,
    },
  }),
  primary: css(base, {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    padding: "10px 22px",
    border: "none",
    backgroundColor: COLOR.ACCENT.PRIMARY,
    color: COLOR.TEXT.CONTRAST,
    "&:hover:not(:disabled)": {
      backgroundColor: COLOR.ACCENT.HOVER,
    },
  }),
};
