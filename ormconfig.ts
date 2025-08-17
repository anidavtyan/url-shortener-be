import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { Url } from './src/urls/entities/url.entity';
import { UrlHitDaily } from './src/urls/entities/url-hit-daily.entity';
import * as dotenv from 'dotenv';
dotenv.config({ path: process.env.ENV_PATH || '.env' });

const ssl = (process.env.DB_SSL || 'false').toLowerCase() === 'true';

export default new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 5432),
  username: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
  database: process.env.DB_NAME || 'urlshort',
  ssl: ssl ? { rejectUnauthorized: false } : false,
  entities: [Url, UrlHitDaily],
  migrations: ['src/database/migrations/*.ts'],
  synchronize: false,
});
