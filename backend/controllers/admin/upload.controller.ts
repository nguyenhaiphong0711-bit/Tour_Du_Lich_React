export {};
module.exports.imagePost = async (req: TourRequest, res: TourResponse) => {
  res.json({
    location: (req.file && req.file.path) ? req.file.path : ""
  });
}
