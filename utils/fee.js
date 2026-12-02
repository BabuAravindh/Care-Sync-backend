const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

function calcFee(doctorFee, commissionType, commissionValue) {
  const fee = Number(doctorFee);
  const value = Number(commissionValue);
  const commissionAmount = commissionType === 'fixed' ? round2(value) : round2((fee * value) / 100);
  return {
    doctorFee: round2(fee),
    commissionType,
    commissionValue: value,
    commissionAmount,
    totalFee: round2(fee + commissionAmount),
  };
}

module.exports = { calcFee, round2 };
