const { HttpError } = require('./errors');

function getTodayUtcDate() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function parseIsoDate(dateStr) {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw new HttpError(400, 'Dates must be in YYYY-MM-DD format');
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() + 1 !== m ||
    dt.getUTCDate() !== d
  ) {
    throw new HttpError(400, `Invalid calendar date: ${dateStr}`);
  }
  return dt;
}

function validateBorrowDates(startStr, endStr, maxDays = 30) {
  const startDate = parseIsoDate(startStr);
  const endDate = parseIsoDate(endStr);
  const today = getTodayUtcDate();

  if (startDate < today) {
    throw new HttpError(400, 'Start date cannot be in the past');
  }
  if (endDate <= startDate) {
    throw new HttpError(400, 'End date must be after start date');
  }

  const diffDays = (endDate.getTime() - startDate.getTime()) / 86400000;
  if (diffDays > maxDays) {
    throw new HttpError(400, `Borrow duration cannot exceed ${maxDays} days`);
  }

  return { startDate, endDate };
}

function formatDateOnly(date) {
  return date instanceof Date ? date.toISOString().slice(0, 10) : String(date).slice(0, 10);
}

module.exports = {
  getTodayUtcDate,
  parseIsoDate,
  validateBorrowDates,
  formatDateOnly,
};
