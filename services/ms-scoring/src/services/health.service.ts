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
      service: 'ms-scoring',
      hu: 'HU-04 / HU-05',
      owner: 'I3',
      database: 'scoring',
      dbConnected,
      status: dbConnected ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
    };
  }
}
