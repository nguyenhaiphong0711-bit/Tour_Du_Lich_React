const buildExpensePayableDemo = ({ partnerIds, tourIds }) => {
  if(!Array.isArray(partnerIds) || partnerIds.length < 8 || !Array.isArray(tourIds) || !tourIds.length) {
    throw new Error("Cần tối thiểu tám nhà cung cấp và một tour để tạo dữ liệu demo.");
  }

  const expenses = Array.from({ length: 12 }, (_, index) => {
    const planned = 900000 + index * 175000;
    return {
      tourId: String(tourIds[index % tourIds.length]),
      departureId: "",
      partnerId: String(partnerIds[index % partnerIds.length]),
      sourceServiceId: "",
      sourceServiceSnapshot: null,
      quantity: 0,
      title: [
        "Lưu trú đoàn mẫu",
        "Thuê xe phục vụ đoàn",
        "Bữa ăn ngày khởi hành",
        "Vé tham quan theo đoàn",
        "Hướng dẫn viên địa phương",
        "Bảo hiểm khách du lịch",
        "Xe trung chuyển",
        "Dịch vụ nhà hàng",
        "Phòng nghỉ bổ sung",
        "Vé điểm tham quan",
        "Dịch vụ hỗ trợ hành lý",
        "Chi phí phát sinh đoàn"
      ][index],
      planned,
      actual: planned - (index + 1) * 15000,
      incurredAt: new Date(Date.UTC(2027, index, 12)),
      notes: "Bản ghi minh họa, không phải chứng từ thật.",
      deleted: false,
      isDemo: true
    };
  });

  const payables = expenses.slice(0, 8).map((expense, index) => {
    const dueAt = new Date(Date.UTC(2027, index + 1, 20));
    const paid = index < 2
      ? 0
      : index < 5
        ? Math.floor(expense.actual * (index === 4 ? 0.8 : 0.5))
        : expense.actual;
    return {
      expenseIndex: index,
      reference: `DEMO-CP-2027-${String(index + 1).padStart(3, "0")}`,
      dueAt,
      paid,
      payments: paid > 0
        ? [{
            reference: `DEMO-UNC-2027-${String(index + 1).padStart(3, "0")}`,
            amount: paid,
            actor: "supplier-demo-seed",
            at: new Date(Date.UTC(2027, index + 1, 10))
          }]
        : [],
      isDemo: true
    };
  });

  return { expenses, payables };
};

module.exports = { buildExpensePayableDemo };
