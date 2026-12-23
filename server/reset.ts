import { openDb, resetDatabase } from './db.js';

const demo = process.argv.includes('--demo');

async function main(): Promise<void> {
  const db = await openDb({ uri: process.env.MONGODB_URI, dbName: process.env.MONGODB_DB });
  try {
    await resetDatabase(db, demo);
    const [products, orders, stock] = await Promise.all([
      db.db.collection('products').countDocuments(),
      db.db.collection('orders').countDocuments(),
      db.db.collection('stock_items').countDocuments(),
    ]);
    console.log(
      `Reset MongoDB ${db.db.databaseName}: ${demo ? 'demo seed' : 'empty database'} — ${products} products, ${orders} orders, ${stock} stock items`,
    );
  } finally {
    await db.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
