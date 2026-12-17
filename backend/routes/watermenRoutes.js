const express = require("express");
const router = express.Router();
const { requireAuth } = require("../middleware/auth");
const {
  listWatermen,
  getWaterman,
  setOnline,
  getMyStats,
  updateMyPayment,
  listMyProducts,
  addProducts,
  updateProduct,
  deleteProduct,
} = require("../controllers/watermenController");

router.use(requireAuth);

router.get("/", listWatermen);
router.patch("/me/online", setOnline);
router.patch("/me/payment", updateMyPayment);
router.get("/me/stats", getMyStats);

// Per-waterman product catalog (the real bottles/jars they sell)
router.get("/me/products", listMyProducts);
router.post("/me/products", addProducts);
router.patch("/me/products/:jarSize", updateProduct);
router.delete("/me/products/:jarSize", deleteProduct);

router.get("/:id", getWaterman);

module.exports = router;
