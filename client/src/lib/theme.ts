// Central color tokens for everything that can't use Tailwind classes:
// Ionicons colors, ActivityIndicator, inline styles, gradients, tab bars.
// Tailwind classes use the matching `aqua` palette from tailwind.config.js.

// Buyer + auth primary (aqua / cyan family)
export const AQUA = "#06b6d4"; // aqua-500
export const AQUA_DARK = "#0891b2"; // aqua-600
export const AQUA_DEEP = "#0e7490"; // aqua-700
export const AQUA_LIGHT = "#67e8f9"; // aqua-300
export const AQUA_BG = "#ecfeff"; // aqua-50
export const AQUA_TINT = "#cffafe"; // aqua-100

// Seller uses the same aqua primary as buyer (kept as aliases so any leftover
// TEAL imports still resolve to the shared brand color).
export const TEAL = AQUA;
export const TEAL_DARK = AQUA_DARK;
export const TEAL_LIGHT = AQUA_LIGHT;
export const TEAL_BG = AQUA_BG;
export const TEAL_TINT = AQUA_TINT;

// Auth hero surfaces (cyan-tinted sky)
export const NAVY = "#0f3d4a"; // deep aqua-navy headings
export const SKY = "#e0f7fa"; // hero background tint
export const SKY_DEEP = "#c4ecf2"; // deeper hero tint
export const BORDER = "#b2ebf2"; // soft cyan border
export const WAVE_LIGHT = "#b2ebf2"; // decorative bubbles light
export const WAVE_DARK = "#7fd6e8"; // decorative bubbles dark

// Shared neutrals (unchanged from before)
export const GRAY_TEXT = "#7c8794";
export const GRAY_LIGHT = "#a8b4bf";
export const GRAY_ICON = "#9ca3af"; // inactive icons, placeholders
export const GRAY_DARK = "#374151"; // back/close icons

// Semantic (unchanged)
export const GREEN = "#10b981";
export const GREEN_DARK = "#059669";
export const RED = "#ef4444";
export const AMBER = "#f59e0b";
export const AMBER_DARK = "#d97706";
export const VIOLET = "#8b5cf6";

// Gradient pairs for hero cards / banners.
export const GRADIENT_AQUA: [string, string] = ["#06b6d4", "#0e7490"];
export const GRADIENT_TEAL = GRADIENT_AQUA;
