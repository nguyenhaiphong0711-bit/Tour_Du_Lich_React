export {};
const City = require("../../models/city.model");

module.exports.list = async (req: TourRequest, res: TourResponse, next: TourNext) => {
  const cityList = await City
    .find({})
    .sort({
      name: "asc"
    })

  res.locals.cityList = cityList;

  next();
}
