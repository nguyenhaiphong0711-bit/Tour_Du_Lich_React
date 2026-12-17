export {};
const Joi = require('joi');

module.exports.registerPost = async (req: TourRequest, res: TourResponse, next: TourNext) => {
  const schema = Joi.object({
    fullName: Joi.string()
      .min(5)
      .max(50)
      .required()
      .messages({
        "string.empty": "Vui lòng nhập họ tên!",
        "string.min": "Họ tên phải có ít nhất 5 ký tự!",
        "string.max": "Họ tên không được vượt quá 50 ký tự!",
      }),
    email: Joi.string()
      .email()
      .required()
      .messages({
        "string.empty": "Vui lòng nhập email!",
        "string.email": "Email không đúng định dạng!",
      }),
    password: Joi.string()
      .min(8)
      .custom((value, helpers) => {
        if(!/[A-Z]/.test(value)) {
          return helpers.error('password.uppercase');
        }
        if(!/[a-z]/.test(value)) {
          return helpers.error('password.lowercase');
        }
        if(!/\d/.test(value)) {
          return helpers.error('password.number');
        }
        if(!/[~!@#$%^&*]/.test(value)) {
          return helpers.error('password.special');
        }
        return value;
      })
      .required()
      .messages({
        "string.empty": "Vui lòng nhập mật khẩu!",
        "string.min": "Mật khẩu phải có ít nhất 8 ký tự!",
        "password.uppercase": "Mật khẩu phải có ít nhất một chữ cái viết hoa!",
        "password.lowercase": "Mật khẩu phải có ít nhất một chữ cái viết thường!",
        "password.number": "Mật khẩu phải có ít nhất một chữ số!",
        "password.special": "Mật khẩu phải có ít nhất một ký tự đặc biệt! (~!@#$%^&*)",
      }),
  })

  const {
    error,
    value
  } = schema.validate(req.body);

  if(error) {
    const errorMessage = error.details[0].message;

    res.json({
      code: "error",
      message: errorMessage
    })
    return;
  }

  req.body = value;
  if(req.body.email) {
    req.body.email = req.body.email.trim()
      .toLowerCase();
  }
  next();
}

module.exports.loginPost = async (req: TourRequest, res: TourResponse, next: TourNext) => {
  const schema = Joi.object({
    email: Joi.string()
      .email()
      .required()
      .messages({
        "string.empty": "Vui lòng nhập email!",
        "string.email": "Email không đúng định dạng!",
      }),
    password: Joi.string()
      .required()
      .messages({
        "string.empty": "Vui lòng nhập mật khẩu!",
      }),
    rememberPassword: Joi.boolean(),
  })

  const {
    error,
    value
  } = schema.validate(req.body);

  if(error) {
    const errorMessage = error.details[0].message;

    res.json({
      code: "error",
      message: errorMessage
    })
    return;
  }

  req.body = value;
  if(req.body.email) {
    req.body.email = req.body.email.trim()
      .toLowerCase();
  }
  next();
}

module.exports.forgotPasswordPost = async (req: TourRequest, res: TourResponse, next: TourNext) => {
  const schema = Joi.object({
    email: Joi.string()
      .email()
      .required()
      .messages({
        "string.empty": "Vui lòng nhập email!",
        "string.email": "Email không đúng định dạng!",
      }),
  })

  const {
    error,
    value
  } = schema.validate(req.body);

  if(error) {
    const errorMessage = error.details[0].message;

    res.json({
      code: "error",
      message: errorMessage
    })
    return;
  }

  req.body = value;
  if(req.body.email) {
    req.body.email = req.body.email.trim()
      .toLowerCase();
  }
  next();
}

module.exports.otpPasswordPost = async (req: TourRequest, res: TourResponse, next: TourNext) => {
  const schema = Joi.object({
    email: Joi.string()
      .email()
      .required()
      .messages({
        "string.empty": "Vui lòng nhập email!",
        "string.email": "Email không đúng định dạng!",
      }),
    otp: Joi.string()
      .required()
      .messages({
        "string.empty": "Vui lòng nhập mã OTP!",
      }),
  })

  const {
    error,
    value
  } = schema.validate(req.body);

  if(error) {
    const errorMessage = error.details[0].message;

    res.json({
      code: "error",
      message: errorMessage
    })
    return;
  }

  req.body = value;
  if(req.body.email) {
    req.body.email = req.body.email.trim()
      .toLowerCase();
  }
  next();
}

module.exports.resetPasswordPost = async (req: TourRequest, res: TourResponse, next: TourNext) => {
  const schema = Joi.object({
    password: Joi.string()
      .min(8)
      .custom((value, helpers) => {
        if(!/[A-Z]/.test(value)) {
          return helpers.error('password.uppercase');
        }
        if(!/[a-z]/.test(value)) {
          return helpers.error('password.lowercase');
        }
        if(!/\d/.test(value)) {
          return helpers.error('password.number');
        }
        if(!/[~!@#$%^&*]/.test(value)) {
          return helpers.error('password.special');
        }
        return value;
      })
      .required()
      .messages({
        "string.empty": "Vui lòng nhập mật khẩu!",
        "string.min": "Mật khẩu phải có ít nhất 8 ký tự!",
        "password.uppercase": "Mật khẩu phải có ít nhất một chữ cái viết hoa!",
        "password.lowercase": "Mật khẩu phải có ít nhất một chữ cái viết thường!",
        "password.number": "Mật khẩu phải có ít nhất một chữ số!",
        "password.special": "Mật khẩu phải có ít nhất một ký tự đặc biệt! (~!@#$%^&*)",
      }),
  })

  const {
    error,
    value
  } = schema.validate(req.body);

  if(error) {
    const errorMessage = error.details[0].message;

    res.json({
      code: "error",
      message: errorMessage
    })
    return;
  }

  req.body = value;
  if(req.body.email) {
    req.body.email = req.body.email.trim()
      .toLowerCase();
  }
  next();
}
