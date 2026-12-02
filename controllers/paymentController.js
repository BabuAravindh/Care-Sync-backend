const asyncHandler = require('../utils/asyncHandler');
const { getPaymentOrder, verifyPayment } = require('../services/paymentService');

exports.paymentOrder = asyncHandler(async (req, res) => {
  const payment = await getPaymentOrder(req.user.id, req.params.id);
  res.json({ success: true, data: payment });
});

exports.verify = asyncHandler(async (req, res) => {
  const { appointmentId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
  const appointment = await verifyPayment(req.user.id, {
    appointmentId,
    orderId: razorpay_order_id,
    paymentId: razorpay_payment_id,
    signature: razorpay_signature,
  });
  res.json({ success: true, data: appointment });
});
