const firstFilled = (...values) => values.find((value) => value !== undefined && value !== null && value !== "");

export const extractRocketpayRequestId = (result) =>
  firstFilled(
    result?.rocketpay_id,
    result?.payment_request?.id,
    result?.payment_request_id,
    result?.id
  ) || null;

export const normalizePaymentDetails = (source) => {
  const result = source || {};
  const paymentRequest = result.payment_request || {};

  const cardNumber = firstFilled(
    result.card_number,
    result.address,
    result.accountNumber,
    result.account_number,
    paymentRequest.card_number,
    paymentRequest.address,
    paymentRequest.account_number
  );

  const receiverName = firstFilled(
    result.receiver_name,
    result.recipient,
    result.account_holder_name,
    result.full_name,
    paymentRequest.receiver_name,
    paymentRequest.recipient,
    paymentRequest.account_holder_name,
    paymentRequest.full_name
  );

  const bankName = firstFilled(
    result.bank_name,
    result.bankCode,
    result.bank,
    paymentRequest.bank_name,
    paymentRequest.bankCode,
    paymentRequest.bank
  );

  const phoneNumber = firstFilled(
    result.phone_number,
    result.phone,
    result.phone_sbp,
    paymentRequest.phone_number,
    paymentRequest.phone,
    paymentRequest.phone_sbp
  );

  const amountToPay = firstFilled(
    result.amount_to_pay,
    result.amount,
    paymentRequest.amount_to_pay,
    paymentRequest.amount
  );

  return {
    localRequestId: extractRocketpayRequestId(result),
    cardNumber: cardNumber || "",
    receiverName: receiverName || "",
    bankName: bankName || "",
    phoneNumber: phoneNumber || "",
    amountToPay: amountToPay || "",
    displayIdentifier: cardNumber || phoneNumber || "",
    raw: result,
  };
};
