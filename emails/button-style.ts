import type { CSSProperties } from "react";

/**
 * Call-to-action button shared by every transactional email: the board's
 * light-theme primary pill (ink on white), so no template carries an accent
 * colour.
 */
export const emailPrimaryButton: CSSProperties = {
  backgroundColor: "#121826",
  color: "#ffffff",
  fontSize: 14,
  fontWeight: 500,
  padding: "12px 20px",
  borderRadius: 9999,
  textDecoration: "none",
  display: "inline-block",
};
