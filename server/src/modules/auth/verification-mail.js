export async function deliverVerification(store, id, send) {
  let delivered = false;
  try {
    delivered = Boolean(await send());
    return delivered;
  } finally {
    await store.recordVerificationDelivery?.(id, delivered);
  }
}
