// Shared stock-urgency helper used by both the order pipeline (auto-decrement)
// and seller inventory management, so "low"/"out" is defined in exactly one
// place. Levels double as the low-stock alert debounce state stored on each
// product (see ProductSchema.stockAlertLevel):
//   0 = ok / unlimited   (untracked, or stock above threshold)
//   1 = low              (0 < stock <= lowStockThreshold)
//   2 = out of stock     (stock <= 0)
// Untracked items (trackStock=false) are always treated as unlimited (0).
function stockLevel({ trackStock, stock, lowStockThreshold } = {}) {
  if (!trackStock) return 0;
  const s = Number(stock) || 0;
  if (s <= 0) return 2;
  if (s <= (Number(lowStockThreshold) || 0)) return 1;
  return 0;
}

module.exports = { stockLevel };
