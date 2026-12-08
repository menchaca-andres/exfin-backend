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
      service: 'ms-desembolsos',
      hu: 'HU-07',
      owner: 'I4',
      database: 'desembolsos',
      dbConnected,
      status: dbConnected ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
    };
  }
}
