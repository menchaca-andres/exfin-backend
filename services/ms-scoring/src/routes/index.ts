import { Router } from 'express';
import { asyncHandler } from '@neolend/shared';
import { getHealth } from '../controllers/health.controller';

export const router = Router();

router.get('/health', asyncHandler(getHealth));

// Mount your domain routes below for HU-04 / HU-05 (I3)
