import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { createRouter } from './routes';
import { dataService } from './services/dataService';

dotenv.config();

const PORT = parseInt(process.env.PORT ?? '4000', 10);
const FRONTEND_URL = process.env.FRONTEND_URL ?? 'http://localhost:3000';
const CSV_PATH  = process.env.VIOLATIONS_CSV_PATH  ?? '../data/processed/violations_clean.csv';
const SUM_PATH  = process.env.SUMMARY_JSON_PATH    ?? '../data/processed/summary.json';
const GEO_PATH  = process.env.HOTSPOTS_GEOJSON_PATH ?? '../data/processed/hotspots.geojson';

const app = express();
app.use(cors({ origin: FRONTEND_URL, credentials: true }));
app.use(express.json());
app.use((req, _res, next) => { console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`); next(); });
app.use('/api', createRouter());

async function main() {
  await dataService.load(
    path.resolve(__dirname, '../../', CSV_PATH),
    path.resolve(__dirname, '../../', SUM_PATH),
    path.resolve(__dirname, '../../', GEO_PATH),
  );
  app.listen(PORT, () => {
    console.log(`\n🚀 BTP ParkSight Backend`);
    console.log(`   REST API: http://localhost:${PORT}/api\n`);
  });
}

main();
