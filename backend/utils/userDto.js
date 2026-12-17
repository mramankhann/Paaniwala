// Single source of truth for serializing a full User document into the "self"
// shape returned to the authenticated owner (login, /me, profile updates and
// address changes). Previously authController.safeUser() and
// addressController.publicUser() each built this independently and had drifted:
// publicUser was missing reviewCount / upiId / availability, so an address
// change silently wiped those fields from the client's stored user. One
// function guarantees every owner-facing endpoint returns the same shape,
// matching the frontend AuthUser interface.
//
// NOTE: this is the OWNER view — it may include private-ish fields like upiId.
// It is NOT the public storefront view of a seller (see
// sellerController.publicSeller()), which exposes a different, buyer-safe shape.
function toUserDto(user) {
  if (!user) return null;
  return {
    _id: user._id,
    email: user.email,
    role: user.role,
    name: user.name,
    phone: user.phone,
    avatar: user.avatar || null,
    status: user.status,
    addresses: user.addresses ?? [],
    location: user.location,
    // Seller fields (undefined and thus omitted from JSON for buyers)
    businessName: user.businessName,
    businessAddress: user.businessAddress,
    isOnline: user.isOnline !== false,
    serviceRadiusKm: user.serviceRadiusKm ?? 5,
    rating: user.rating ?? 5.0,
    reviewCount: user.reviewCount ?? 0,
    deliveryCount: user.deliveryCount ?? 0,
    upiId: user.upiId,
    availability: user.availability ?? undefined,
  };
}

module.exports = { toUserDto };
