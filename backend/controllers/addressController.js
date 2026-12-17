const User = require("../models/User");
const AppError = require("../utils/AppError");
const { toUserDto } = require("../utils/userDto");

// GET /api/auth/me/addresses
async function listAddresses(req, res) {
  const user = await User.findById(req.user.sub).select("addresses");
  res.json({ ok: true, addresses: user?.addresses ?? [] });
}

// POST /api/auth/me/addresses
async function addAddress(req, res) {
  const { label, line, type, isDefault } = req.body;
  if (!label?.trim() || !line?.trim()) {
    throw new AppError(400, "label and line are required");
  }
  const user = await User.findById(req.user.sub);
  if (!user) throw new AppError(404, "User not found");

  // If this address is being marked default, unset the previous default.
  if (isDefault) {
    user.addresses.forEach((a) => (a.isDefault = false));
  }
  // Also default the very first address automatically.
  const makeDefault = !!isDefault || user.addresses.length === 0;

  user.addresses.push({
    label: label.trim(),
    line: line.trim(),
    type: type ?? "home",
    isDefault: makeDefault,
  });
  await user.save();

  res.status(201).json({ ok: true, user: toUserDto(user) });
}

// DELETE /api/auth/me/addresses/:id
async function removeAddress(req, res) {
  const user = await User.findById(req.user.sub);
  if (!user) throw new AppError(404, "User not found");

  const before = user.addresses.length;
  user.addresses = user.addresses.filter(
    (a) => a._id.toString() !== req.params.id
  );
  if (user.addresses.length === before) {
    throw new AppError(404, "Address not found");
  }

  // Ensure at least one address remains default.
  if (user.addresses.length > 0 && !user.addresses.some((a) => a.isDefault)) {
    user.addresses[0].isDefault = true;
  }

  await user.save();
  res.json({ ok: true, user: toUserDto(user) });
}

// PATCH /api/auth/me/addresses/:id/default
async function setDefaultAddress(req, res) {
  const user = await User.findById(req.user.sub);
  if (!user) throw new AppError(404, "User not found");

  const target = user.addresses.find(
    (a) => a._id.toString() === req.params.id
  );
  if (!target) {
    throw new AppError(404, "Address not found");
  }

  user.addresses.forEach((a) => (a.isDefault = false));
  target.isDefault = true;
  await user.save();

  res.json({ ok: true, user: toUserDto(user) });
}

module.exports = {
  listAddresses,
  addAddress,
  removeAddress,
  setDefaultAddress,
};
