const prisma = require('../config/prisma');
const { HttpError } = require('../utils/errors');

async function createReport(reporterId, { resourceId, reason, description }) {
  const resource = await prisma.resource.findFirst({
    where: { id: resourceId, status: { not: 'DELETED' } },
  });
  if (!resource) {
    throw new HttpError(404, 'Resource not found');
  }
  if (resource.ownerId === reporterId) {
    throw new HttpError(400, 'Cannot report your own listing');
  }

  return prisma.report.create({
    data: {
      reporterId,
      resourceId,
      reason,
      description: description || null,
    },
  });
}

module.exports = { createReport };
