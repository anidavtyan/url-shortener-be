import 'dotenv/config';
import { Client } from 'pg';

const client = new Client({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  password: process.env.DB_PASSWORD,
  port: Number(process.env.DB_PORT) || 5432,
});

const databaseName = process.env.DB_NAME || 'urlshort';

async function ensureDatabaseExists() {
  await client.connect();
  const res = await client.query(
    `SELECT 1 FROM pg_database WHERE datname = $1`,
    [databaseName],
  );

  if (res.rowCount === 0) {
    await client.query(`CREATE DATABASE "${databaseName}";`);
    console.log(`Database "${databaseName}" created.`);
  } else {
    console.log(`Database "${databaseName}" already exists.`);
  }
  await client.end();
}

ensureDatabaseExists().then(() => process.exit());
