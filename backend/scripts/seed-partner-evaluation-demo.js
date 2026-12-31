const mongoose = require("mongoose");
const { buildPartnerEvaluationDemo } = require("../fixtures/partner-evaluation-demo");
const Partner = require("../models/partner.model");
const Assignment = require("../models/partner-assignment.model");
const Evaluation = require("../models/partner-evaluation.model");

const main = async () => {
  const uri = process.env.PARTNER_EVALUATION_DEMO_DB_URI || "";
  if(!uri) throw new Error("Set PARTNER_EVALUATION_DEMO_DB_URI to an isolated demo, development or test database.");
  if(process.env.NODE_ENV === "production") throw new Error("Không chạy seed dữ liệu demo khi NODE_ENV=production.");
  const databaseName = new URL(uri).pathname.replace(/^\//, "");
  if(!/(demo|development|dev|test)/i.test(databaseName) || /prod/i.test(databaseName)) {
    throw new Error("Seed chỉ chấp nhận database có tên demo, development, dev hoặc test.");
  }
  await mongoose.connect(uri);
  try {
    const demo = buildPartnerEvaluationDemo();
    await Promise.all([
      Evaluation.deleteMany({ isDemo: true }),
      Assignment.deleteMany({ isDemo: true }),
      Partner.deleteMany({ isDemo: true })
    ]);
    const partners = await Partner.insertMany(demo.partners);
    const assignments = await Assignment.insertMany(demo.assignments.map(({ partnerIndex, ...item }) => ({
      ...item,
      partnerId: String(partners[partnerIndex]._id),
      status: "completed",
      isDemo: true
    })));
    const evaluations = demo.evaluations.map((item, index) => ({
      ...item,
      assignmentId: assignments[index]._id,
      partnerId: String(partners[demo.assignments[index].partnerIndex]._id),
      partnerNameSnapshot: partners[demo.assignments[index].partnerIndex].name,
      partnerTypeSnapshot: partners[demo.assignments[index].partnerIndex].type,
      tourId: demo.assignments[index].tourId,
      tourNameSnapshot: demo.assignments[index].tourName,
      departureId: demo.assignments[index].departureId,
      serviceSnapshot: demo.assignments[index].service,
      serviceDateSnapshot: demo.assignments[index].serviceDate,
      evaluatedBy: "partner-evaluation-demo-seed",
      isDemo: true
    }));
    await Evaluation.insertMany(evaluations);
    console.log(`Seeded ${partners.length} demo providers, ${assignments.length} completed assignments and ${evaluations.length} evaluations into an isolated demo database.`);
  } finally {
    await mongoose.disconnect();
  }
};

main().catch(error => {
  console.error("Partner evaluation demo seed failed:", error.message);
  process.exitCode = 1;
  void mongoose.disconnect();
});
