import { Router, Request, Response } from 'express';
import { dataService } from '../services/dataService';

export function createRouter(): Router {
  const router = Router();

  // Health
  router.get('/health', (_req, res) => res.json({ status: 'ok', timestamp: new Date().toISOString() }));

  // Summary JSON (pre-aggregated by pipeline)
  router.get('/summary', (_req, res) => res.json({ success: true, data: dataService.getSummary() }));

  // Hotspot GeoJSON
  router.get('/hotspots', (_req, res) => res.json({ success: true, data: dataService.getHotspots() }));

  // Violations list with filtering + pagination
  router.get('/violations', (req: Request, res: Response) => {
    const { severity, station, hour, limit, offset } = req.query;
    const result = dataService.getAll({
      severity: severity as string,
      station: station as string,
      hour: hour !== undefined ? parseInt(hour as string) : undefined,
      limit: limit ? parseInt(limit as string) : 50,
      offset: offset ? parseInt(offset as string) : 0,
    });
    res.json({ success: true, ...result });
  });

  // Analytics endpoints
  router.get('/analytics/stations', (_req, res) => {
    res.json({ success: true, data: dataService.getStationRanking() });
  });

  router.get('/analytics/hourly', (_req, res) => {
    res.json({ success: true, data: dataService.getHourlyBreakdown() });
  });

  router.get('/analytics/vehicles', (_req, res) => {
    res.json({ success: true, data: dataService.getVehicleBreakdown() });
  });

  router.get('/analytics/validation', (_req, res) => {
    res.json({ success: true, data: dataService.getValidationStats() });
  });

  return router;
}
