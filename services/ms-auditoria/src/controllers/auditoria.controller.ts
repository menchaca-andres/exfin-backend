import crypto from 'node:crypto';
import type { Response } from 'express';
import type { AuthenticatedRequest } from '@neolend/shared';
import { AuditoriaService } from '../services/auditoria.service';

const auditoriaService = new AuditoriaService();

export async function obtenerClavePublica(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const data = await auditoriaService.obtenerClavePublica();
  res.json(data);
}

export async function listarRegistros(req: AuthenticatedRequest, res: Response): Promise<void> {
  const mes = typeof req.query.mes === 'string' ? req.query.mes : undefined;
  const registros = await auditoriaService.listarRegistros(mes);
  res.json({
    mes: mes || 'TODOS',
    total: registros.length,
    registros,
  });
}

export async function obtenerRegistro(req: AuthenticatedRequest, res: Response): Promise<void> {
  const registro = await auditoriaService.obtenerRegistro(req.params.id);
  res.json(registro);
}

export async function verificarCadena(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const result = await auditoriaService.verificarCadena();
  res.json(result);
}

export async function registrarManual(req: AuthenticatedRequest, res: Response): Promise<void> {
  const body = req.body;
  const result = await auditoriaService.registrarDecision({
    eventId: body.eventId || crypto.randomUUID(),
    eventType: body.eventType || 'scoring.decision',
    solicitudId: body.solicitudId,
    creditoId: body.creditoId ?? null,
    solicitanteId: body.solicitanteId,
    documentoHash: body.documentoHash ?? null,
    modeloVersion: body.modeloVersion ?? 'v1.0-blue',
    modeloSlot: body.modeloSlot ?? 'BLUE',
    variablesEntrada: body.variablesEntrada || {},
    pesosModelo: body.pesosModelo || {},
    shapValues: body.shapValues || [],
    puntaje: body.puntaje ?? null,
    probabilidadIncumplimiento: body.probabilidadIncumplimiento ?? null,
    decisionFinal: body.decisionFinal,
    ocurridoEn: body.ocurridoEn,
  });

  res.status(result.duplicado ? 200 : 201).json(result);
}

export async function exportarReporteMensual(
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> {
  const now = new Date();
  const defaultMes = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const mes = typeof req.query.mes === 'string' && req.query.mes ? req.query.mes : defaultMes;
  const formato = req.query.formato === 'csv' ? 'csv' : 'json';

  const reporte = await auditoriaService.exportarReporteMensual(mes);

  if (formato === 'csv') {
    const header = [
      'secuencia',
      'event_id',
      'event_type',
      'solicitud_id',
      'modelo_version',
      'puntaje',
      'decision_final',
      'prev_hash',
      'record_hash',
      'firma_ed25519',
      'ocurrido_en',
    ].join(',');
    const rows = reporte.registros.map((r) =>
      [
        r.secuencia,
        r.eventId,
        r.eventType,
        r.solicitudId,
        r.modeloVersion ?? '',
        r.puntaje ?? '',
        r.decisionFinal,
        r.prevHash,
        r.recordHash,
        r.firmaEd25519,
        r.ocurridoEn,
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(','),
    );
    const csv = [header, ...rows].join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="neolend-auditoria-${mes}.csv"`,
    );
    res.send(csv);
    return;
  }

  res.setHeader(
    'Content-Disposition',
    `attachment; filename="neolend-auditoria-${mes}.json"`,
  );
  res.json(reporte);
}
