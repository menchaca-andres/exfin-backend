import { AppDataSource } from '../config/dataSource';

export class HealthRepository {
  async checkDatabase(): Promise<boolean> {
    if (!AppDataSource.isInitialized) return false;
    await AppDataSource.query('SELECT 1');
    return true;
  }
}
