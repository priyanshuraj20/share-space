require('../src/config/loadEnv');
const bcrypt = require('bcrypt');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const CATEGORIES = [
  { name: 'Books', description: 'Textbooks, reference guides, and study material' },
  { name: 'Electronics', description: 'Calculators, laptops, cameras, and gadgets' },
  { name: 'Sports Equipment', description: 'Rackets, balls, fitness, and outdoor gear' },
  { name: 'Tools', description: 'Hand tools, power tools, and repair kits' },
  { name: 'Stationery', description: 'Drafting kits, boards, and office supplies' },
  { name: 'Accessories', description: 'Cables, adapters, tripods, and peripherals' },
  { name: 'Other', description: 'Miscellaneous community-shared items' },
];

async function main() {
  for (const cat of CATEGORIES) {
    await prisma.category.upsert({
      where: { name: cat.name },
      update: { description: cat.description },
      create: cat,
    });
  }

  const passwordHash = await bcrypt.hash('password123', 10);

  const alice = await prisma.user.upsert({
    where: { email: 'alice@sharespace.local' },
    update: {},
    create: {
      name: 'Alice Chen',
      email: 'alice@sharespace.local',
      passwordHash,
      role: 'USER',
      phone: '9876543210',
      community: 'North Campus Hostel',
      accountStatus: 'ACTIVE',
    },
  });

  const bob = await prisma.user.upsert({
    where: { email: 'bob@sharespace.local' },
    update: {},
    create: {
      name: 'Bob Patel',
      email: 'bob@sharespace.local',
      passwordHash,
      role: 'USER',
      phone: '9876543211',
      community: 'South Block Apartments',
      accountStatus: 'ACTIVE',
    },
  });

  const existingCount = await prisma.resource.count();
  if (existingCount === 0) {
    const cats = await prisma.category.findMany();
    const catByName = Object.fromEntries(cats.map((c) => [c.name, c.id]));

    await prisma.resource.createMany({
      data: [
        {
          ownerId: alice.id,
          categoryId: catByName['Electronics'],
          title: 'Casio fx-991EX Scientific Calculator',
          description: 'Non-programmable scientific calculator allowed in university exams.',
          condition: 'LIKE_NEW',
          location: 'North Campus Hostel, Room 204',
          sharingInstructions: 'Pick up after 5 PM on weekdays. Please return with cover.',
          status: 'AVAILABLE',
        },
        {
          ownerId: alice.id,
          categoryId: catByName['Books'],
          title: 'Introduction to Algorithms (CLRS 4th Ed)',
          description: 'Hardcover algorithms textbook with clean pages, no markings.',
          condition: 'GOOD',
          location: 'North Campus Library Lounge',
          sharingInstructions: 'Handle gently, no highlighting.',
          status: 'AVAILABLE',
        },
        {
          ownerId: alice.id,
          categoryId: catByName['Accessories'],
          title: 'Anker 7-in-1 USB-C Hub',
          description: 'HDMI 4K, 2x USB-A, SD/microSD, 100W PD pass-through.',
          condition: 'NEW',
          location: 'North Campus Hostel, Room 204',
          sharingInstructions: 'Compatible with MacBook and Windows USB-C laptops.',
          status: 'AVAILABLE',
        },
        {
          ownerId: alice.id,
          categoryId: catByName['Tools'],
          title: 'Bosch Cordless Drill Kit',
          description: '12V drill with 15-piece screwdriver and masonry bit set.',
          condition: 'GOOD',
          location: 'North Campus Maker Space',
          sharingInstructions: 'Recharge battery before returning.',
          status: 'AVAILABLE',
        },
        {
          ownerId: bob.id,
          categoryId: catByName['Sports Equipment'],
          title: 'Yonex Badminton Racket Pair + Shuttlecocks',
          description: 'Two graphite rackets with carry bag and 3 nylon shuttles.',
          condition: 'LIKE_NEW',
          location: 'South Block Sports Court',
          sharingInstructions: 'Return in zip cover after court session.',
          status: 'AVAILABLE',
        },
        {
          ownerId: bob.id,
          categoryId: catByName['Electronics'],
          title: 'Epson Portable 1080p Projector',
          description: 'Compact mini projector with HDMI cable and remote for movie nights or demos.',
          condition: 'LIKE_NEW',
          location: 'South Block Apartments, Flat 3B',
          sharingInstructions: 'Allow 5 minutes cool-down before packing into bag.',
          status: 'AVAILABLE',
        },
        {
          ownerId: bob.id,
          categoryId: catByName['Stationery'],
          title: 'Engineering Drawing & Drafting Kit',
          description: 'Mini drafter, compass set, French curves, and A2 drawing board.',
          condition: 'FAIR',
          location: 'South Block Apartments, Flat 3B',
          sharingInstructions: 'Check all compass needles before returning.',
          status: 'AVAILABLE',
        },
        {
          ownerId: bob.id,
          categoryId: catByName['Accessories'],
          title: 'Aluminum Camera & Phone Tripod',
          description: 'Lightweight 150cm tripod with Bluetooth shutter remote.',
          condition: 'GOOD',
          location: 'South Block Apartments, Flat 3B',
          sharingInstructions: 'Includes phone mount and standard 1/4-inch plate.',
          status: 'AVAILABLE',
        },
      ],
    });
  }

  console.log('Seeded categories, demo users (alice, bob), and resources.');
  console.log(`Alice: ${alice.email} | Bob: ${bob.email} (password: password123)`);
}

main()
  .catch((err) => {
    console.error('Seed error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
