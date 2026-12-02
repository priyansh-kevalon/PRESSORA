import mongoose from "mongoose";

const isTransactionUnsupportedError = (error) => {
  if (!error) return false;
  const msg = String(error.message || "");
  return (
    error.code === 20 ||
    error.codeName === "IllegalOperation" ||
    msg.includes("Transaction numbers are only allowed on a replica set") ||
    msg.includes("replica set")
  );
};

/**
 * Executes a multi-document callback inside a MongoDB transaction when supported,
 * falling back cleanly on standalone MongoDB instances without throwing transaction errors.
 */
export const runWithOptionalTransaction = async (operation) => {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await operation(session);
    });
    return result;
  } catch (error) {
    if (isTransactionUnsupportedError(error)) {
      return operation(null);
    }
    throw error;
  } finally {
    await session.endSession();
  }
};
