const prisma = require('../config/prisma');
const { HttpError } = require('../utils/errors');

const RESOURCE_INCLUDE = {
  owner: {
    select: {
      id: true,
      name: true,
      email: true,
      community: true,
      phone: true,
      isCommunityVerified: true,
    },
  },
  category: {
    select: { id: true, name: true },
  },
};

async function listCategories() {
  return prisma.category.findMany({ orderBy: { name: 'asc' } });
}

async function listResources(query = {}, viewerUser = null) {
  const { search, categoryId, condition, location, community, myCommunity, status } = query;
  const where = { status: { not: 'DELETED' } };

  if (status && ['AVAILABLE', 'UNAVAILABLE'].includes(status)) {
    where.status = status;
  }
  if (categoryId) {
    where.categoryId = categoryId;
  }
  if (condition && ['NEW', 'LIKE_NEW', 'GOOD', 'FAIR'].includes(condition)) {
    where.condition = condition;
  }
  if (location && location.trim()) {
    where.location = { contains: location.trim(), mode: 'insensitive' };
  }
  if (myCommunity === 'true' && viewerUser?.community) {
    where.owner = { community: { equals: viewerUser.community, mode: 'insensitive' } };
  } else if (community && community.trim()) {
    where.owner = { community: { contains: community.trim(), mode: 'insensitive' } };
  }
  if (search && search.trim()) {
    const q = search.trim();
    where.OR = [
      { title: { contains: q, mode: 'insensitive' } },
      { description: { contains: q, mode: 'insensitive' } },
    ];
  }

  const rows = await prisma.resource.findMany({
    where,
    include: {
      ...RESOURCE_INCLUDE,
      borrowRequests: {
        where: { status: 'BORROWED' },
        select: { id: true },
        take: 1,
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  const mapped = rows.map(({ borrowRequests, ...rest }) => ({
    ...rest,
    isCurrentlyBorrowed: borrowRequests.length > 0,
  }));

  if (viewerUser?.community) {
    const target = viewerUser.community.toLowerCase();
    mapped.sort((a, b) => {
      const aMatch = (a.owner?.community || '').toLowerCase() === target ? 0 : 1;
      const bMatch = (b.owner?.community || '').toLowerCase() === target ? 0 : 1;
      return aMatch - bMatch;
    });
  }

  return mapped;
}

async function listMyResources(ownerId) {
  return prisma.resource.findMany({
    where: { ownerId, status: { not: 'DELETED' } },
    include: {
      ...RESOURCE_INCLUDE,
      borrowRequests: {
        where: { status: { in: ['APPROVED', 'BORROWED', 'RETURN_REQUESTED'] } },
        select: { id: true, status: true },
      },
    },
    orderBy: { createdAt: 'desc' },
  });
}

async function getResourceById(id) {
  const resource = await prisma.resource.findFirst({
    where: { id, status: { not: 'DELETED' } },
    include: {
      ...RESOURCE_INCLUDE,
      borrowRequests: {
        where: { status: { in: ['APPROVED', 'CONFIRMED', 'BORROWED'] } },
        select: { id: true, startDate: true, endDate: true, status: true },
        orderBy: { startDate: 'asc' },
      },
    },
  });

  if (!resource) {
    throw new HttpError(404, 'Resource not found');
  }
  return resource;
}

async function createResource(ownerId, data) {
  const category = await prisma.category.findUnique({ where: { id: data.categoryId } });
  if (!category) {
    throw new HttpError(400, 'Invalid categoryId');
  }

  return prisma.resource.create({
    data: {
      ownerId,
      categoryId: data.categoryId,
      title: data.title,
      description: data.description,
      condition: data.condition,
      location: data.location,
      imageUrl: data.imageUrl || null,
      sharingInstructions: data.sharingInstructions || null,
      dailyRate: data.dailyRate ?? 0,
      status: data.status || 'AVAILABLE',
    },
    include: RESOURCE_INCLUDE,
  });
}

async function updateResource(id, userId, data) {
  const existing = await prisma.resource.findFirst({
    where: { id, status: { not: 'DELETED' } },
  });
  if (!existing) {
    throw new HttpError(404, 'Resource not found');
  }
  if (existing.ownerId !== userId) {
    throw new HttpError(403, 'Only the resource owner can modify this listing');
  }
  if (data.categoryId) {
    const category = await prisma.category.findUnique({ where: { id: data.categoryId } });
    if (!category) {
      throw new HttpError(400, 'Invalid categoryId');
    }
  }

  return prisma.resource.update({
    where: { id },
    data: {
      ...(data.title !== undefined && { title: data.title }),
      ...(data.description !== undefined && { description: data.description }),
      ...(data.categoryId !== undefined && { categoryId: data.categoryId }),
      ...(data.condition !== undefined && { condition: data.condition }),
      ...(data.location !== undefined && { location: data.location }),
      ...(data.imageUrl !== undefined && { imageUrl: data.imageUrl || null }),
      ...(data.sharingInstructions !== undefined && {
        sharingInstructions: data.sharingInstructions || null,
      }),
      ...(data.dailyRate !== undefined && { dailyRate: data.dailyRate }),
      ...(data.status !== undefined && { status: data.status }),
    },
    include: RESOURCE_INCLUDE,
  });
}

async function deleteResource(id, userId) {
  const existing = await prisma.resource.findFirst({
    where: { id, status: { not: 'DELETED' } },
  });
  if (!existing) {
    throw new HttpError(404, 'Resource not found');
  }
  if (existing.ownerId !== userId) {
    throw new HttpError(403, 'Only the resource owner can delete this listing');
  }

  const activeBooking = await prisma.borrowRequest.findFirst({
    where: {
      resourceId: id,
      status: { in: ['APPROVED', 'CONFIRMED', 'BORROWED', 'RETURN_REQUESTED'] },
    },
  });
  if (activeBooking) {
    throw new HttpError(409, 'Cannot delete resource with active or approved borrowings');
  }

  await prisma.resource.update({
    where: { id },
    data: { status: 'DELETED' },
  });

  return { message: 'Resource deleted successfully', id };
}

module.exports = {
  listCategories,
  listResources,
  listMyResources,
  getResourceById,
  createResource,
  updateResource,
  deleteResource,
};
