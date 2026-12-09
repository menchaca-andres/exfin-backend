import type { Response } from 'express';
import type { AuthenticatedRequest, NivelRiesgoFraude } from '@neolend/shared';
import { FraudeService } from '../services/fraude.service';
import type { EstadoAlertaFraude } from '../entities/AlertaFraude.entity';

const fraudeService = new FraudeService();

export async function evaluarFraude(req: AuthenticatedRequest, res: Response): Promise<void> {
  const result = await fraudeService.evaluar(req.body);
  res.json(result);
}

export async function listarAlertas(req: AuthenticatedRequest, res: Response): Promise<void> {
  const estado = req.query.estado as EstadoAlertaFraude | undefined;
  const riesgo = req.query.riesgo as NivelRiesgoFraude | undefined;
  const alertas = await fraudeService.listarAlertas({ estado, riesgo });
  res.json({ total: alertas.length, alertas });
}

export async function obtenerAlerta(req: AuthenticatedRequest, res: Response): Promise<void> {
  const alerta = await fraudeService.obtenerAlerta(req.params.id);
  res.json(alerta);
}

export async function resolverAlerta(req: AuthenticatedRequest, res: Response): Promise<void> {
  const { estado, comentario } = req.body as {
    estado: 'CONFIRMADA' | 'DESCARTADA';
    comentario?: string;
  };
  const analistaId = req.user?.userId || 'sistema';
  const alerta = await fraudeService.resolverAlerta(req.params.id, estado, analistaId, comentario);
  res.json(alerta);
}

export async function listarIdentidadesRobadas(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const identidades = await fraudeService.listarIdentidadesRobadas();
  res.json({
    dataResidency: 'LOCAL_IN_COUNTRY',
    total: identidades.length,
    identidades,
  });
}

export async function registrarIdentidadRobada(req: AuthenticatedRequest, res: Response): Promise<void> {
  const created = await fraudeService.registrarIdentidadRobada(req.body);
  res.status(201).json({
    id: created.id,
    ciHash: created.ciHash,
    motivo: created.motivo,
    fuente: created.fuente,
    creadoEn: created.creadoEn,
  });
}
