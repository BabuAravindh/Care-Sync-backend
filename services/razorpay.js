const crypto = require('crypto');
const AppError = require('../utils/AppError');

const BASE = 'https://api.razorpay.com/v1';
const authHeader = () =>
  'Basic ' + Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString('base64');

async function rzpPost(path, body) {
  const res = await fetch(BASE + path, {
    method: 'POST',
    headers: { Authorization: authHeader(), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new AppError(json.error?.description || 'Payment provider error', 502);
  return json;
}

const toPaise = (rupees) => Math.round(Number(rupees) * 100);

const createOrder = (appointmentId, totalFee) =>
  rzpPost('/orders', { amount: toPaise(totalFee), currency: 'INR', receipt: `appt_${appointmentId}` });

const refundPayment = (paymentId, totalFee) =>
  rzpPost(`/payments/${paymentId}/refund`, { amount: toPaise(totalFee) });

function verifySignature(orderId, paymentId, signature) {
  const expected = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(String(signature || ''));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

module.exports = { createOrder, refundPayment, verifySignature, toPaise };
