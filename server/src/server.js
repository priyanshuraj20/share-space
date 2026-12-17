const { PORT } = require('./config/env');
const prisma = require('./config/prisma');
const app = require('./app');

const server = app.listen(PORT, () => {
  console.log(`ShareSpace API listening on port ${PORT}`);
});

async function shutdown() {
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
