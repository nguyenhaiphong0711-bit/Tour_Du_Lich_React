const mongoose = require("mongoose");
const { buildSupplierDemo } = require("../fixtures/supplier-demo");
const Partner = require("../models/partner.model");
const PartnerService = require("../models/partner-service.model");
const PartnerContract = require("../models/partner-contract.model");
const Tour = require("../models/tour.model");
const Expense = require("../models/tour-expense.model");
const Payable = require("../models/partner-payable.model");

const main = async () => {
  const uri = process.env.SUPPLIER_DEMO_DB_URI || "";
  if(!uri) throw new Error("Set SUPPLIER_DEMO_DB_URI to an isolated demo or development database.");
  const databaseName = new URL(uri).pathname.replace(/^\//, "");
  if(!/(demo|development|dev|test)/i.test(databaseName) || /prod/i.test(databaseName)) {
    throw new Error("Demo seed chỉ chấp nhận database có tên demo, development, dev hoặc test.");
  }
  await mongoose.connect(uri);
  try {
    const demo = buildSupplierDemo();
    const tours = await Tour.find({ deleted: false }).select("_id").sort({ createdAt: 1 }).limit(4).lean();
    await Promise.all([
      Partner.deleteMany({ isDemo: true }),
      PartnerService.deleteMany({ isDemo: true }),
      PartnerContract.deleteMany({ isDemo: true }),
      Expense.deleteMany({ isDemo: true }),
      Payable.deleteMany({ isDemo: true })
    ]);
    const partners = await Partner.insertMany(demo.partners);
    const services = demo.services.map(({ partnerIndex, ...service }) => ({
      ...service,
      partnerId: partners[partnerIndex].id
    }));
    const contracts = demo.contracts.map(({ partnerIndex, ...contract }) => ({
      ...contract,
      partnerId: partners[partnerIndex].id,
      createdBy: "supplier-demo-seed"
    }));
    await Promise.all([
      PartnerService.insertMany(services),
      PartnerContract.insertMany(contracts)
    ]);
    let expenseCount = 0;
    let payableCount = 0;
    if(tours.length) {
      const { buildExpensePayableDemo } = require("../fixtures/expense-payable-demo");
      const expensePayableDemo = buildExpensePayableDemo({
        partnerIds: partners.map(partner => partner.id),
        tourIds: tours.map(tour => String(tour._id))
      });
      const expenses = await Expense.insertMany(expensePayableDemo.expenses);
      const payables = expensePayableDemo.payables.map(spec => {
        const expense = expenses[spec.expenseIndex];
        return {
          partnerId: expense.partnerId,
          tourId: expense.tourId,
          sourceExpenseId: expense._id,
          sourceExpenseTitle: expense.title,
          reference: spec.reference,
          amount: expense.actual,
          paid: spec.paid,
          dueAt: spec.dueAt,
          payments: spec.payments,
          paymentRequests: spec.paymentRequests,
          createdBy: "supplier-demo-seed",
          isDemo: true
        };
      });
      const createdPayables = await Payable.insertMany(payables);
      await Promise.all(createdPayables.map(payable =>
        Expense.updateOne(
          { _id: payable.sourceExpenseId },
          { $set: { payableId: String(payable._id) } }
        )
      ));
      expenseCount = expenses.length;
      payableCount = createdPayables.length;
    }
    console.log(`Seeded ${partners.length} suppliers, ${services.length} service rates, ${contracts.length} contracts, ${expenseCount} expenses and ${payableCount} payables. The seed only accepts an isolated demo/development/test database.`);
  } finally {
    await mongoose.disconnect();
  }
};

main().catch(error => {
  console.error("Supplier demo seed failed:", error.message);
  process.exitCode = 1;
  void mongoose.disconnect();
});
