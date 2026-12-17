const express = require("express");
const router = express.Router();
const { requireAuth } = require("../middleware/auth");
const asyncHandler = require("../middleware/asyncHandler");
const {
  listSellers,
  getSeller,
  setOnline,
  getMyStats,
  getStatements,
  getStatement,
  updateMyPayment,
  updateMyAvailability,
  listMyProducts,
  addProducts,
  updateProduct,
  deleteProduct,
} = require("../controllers/sellerController");

router.use(requireAuth);

router.get("/", asyncHandler(listSellers));
router.patch("/me/online", asyncHandler(setOnline));
router.patch("/me/payment", asyncHandler(updateMyPayment));
router.patch("/me/availability", asyncHandler(updateMyAvailability));
router.get("/me/stats", asyncHandler(getMyStats));
router.get("/me/statements", asyncHandler(getStatements));
router.get("/me/statements/:period", asyncHandler(getStatement));

// Per-seller product catalog (the real bottles/jars they sell)
router.get("/me/products", asyncHandler(listMyProducts));
router.post("/me/products", asyncHandler(addProducts));
router.patch("/me/products/:jarSize", asyncHandler(updateProduct));
router.delete("/me/products/:jarSize", asyncHandler(deleteProduct));

router.get("/:id", asyncHandler(getSeller));

module.exports = router;
