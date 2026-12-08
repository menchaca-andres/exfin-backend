import { HealthRepository } from '../repositories/health.repository';

export class HealthService {
  constructor(private readonly repo = new HealthRepository()) {}

  async getStatus() {
    let dbConnected = false;
    try {
      dbConnected = await this.repo.checkDatabase();
    } catch {
      dbConnected = false;
    }

    return {
      service: 'ms-solicitudes',
      hu: 'HU-03',
      owner: 'I2',
      database: 'solicitudes',
      dbConnected,
      status: dbConnected ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
    };
  }
}
