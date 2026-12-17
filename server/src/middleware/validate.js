const { HttpError } = require('../utils/errors');

function validate(schema) {
  return (req, _res, next) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      const msg = firstIssue
        ? `${firstIssue.path.join('.') || 'input'}: ${firstIssue.message}`
        : 'Validation failed';
      return next(new HttpError(400, msg, parsed.error.issues));
    }
    req.body = parsed.data;
    next();
  };
}

function validateUuidParam(paramName = 'id') {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  return (req, _res, next) => {
    const val = req.params[paramName];
    if (!uuidRegex.test(val)) {
      return next(new HttpError(400, `Invalid ${paramName} format`));
    }
    next();
  };
}

module.exports = { validate, validateUuidParam };
