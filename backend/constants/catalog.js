/**
 * Single source of truth for water jar pricing/catalog.
 * All sellers sell from this catalog in v1. Per-seller pricing
 * can be layered on top later by overriding via User.items.
 */
const CATALOG = {
  20: {
    jarSize: 20,
    title: "20L Water Jar",
    desc: "Standard purified drinking water",
    price: 30,
  },
  10: {
    jarSize: 10,
    title: "10L Water Jar",
    desc: "Compact for small families",
    price: 18,
  },
  5: {
    jarSize: 5,
    title: "5L Bottle",
    desc: "Easy to carry",
    price: 10,
  },
};

const CATALOG_LIST = Object.values(CATALOG);

// No delivery fee — customers pay only for the water; the seller keeps it all.
const DELIVERY_FEE = 0;

module.exports = { CATALOG, CATALOG_LIST, DELIVERY_FEE };
