import { Router } from 'express';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { getDb } from '../db/index.js';
import { hasProvider } from '../providers/index.js';
import { syncLiveFreeModels } from '../services/freeModels.js';

export const modelsRouter = Router();

// List all models with availability and capability info
modelsRouter.get('/', (_req: Request, res: Response) => {
  const db = getDb();
  const models = db.prepare(`
    SELECT m.*, fc.priority, fc.enabled as fallback_enabled
    FROM models m
    LEFT JOIN fallback_config fc ON fc.model_db_id = m.id
    ORDER BY COALESCE(fc.priority, m.intelligence_rank) ASC
  `).all() as any[];

  const access = db.prepare("SELECT count(*) AS n, max(access='Verified') AS verified FROM model_access WHERE model_id=? AND access NOT IN ('Denied','Unavailable')");
  const result = models.map(m => {
    const a = access.get(m.id) as { n: number; verified: number };
    return {
      verified: !!a.verified,
      id: m.id,
      platform: m.platform,
      modelId: m.model_id,
      displayName: m.display_name,
      intelligenceRank: m.intelligence_rank,
      speedRank: m.speed_rank,
      sizeLabel: m.size_label,
      rpmLimit: m.rpm_limit,
      rpdLimit: m.rpd_limit,
      tpmLimit: m.tpm_limit,
      tpdLimit: m.tpd_limit,
      monthlyTokenBudget: m.monthly_token_budget,
      contextWindow: m.context_window,
      enabled: m.enabled === 1,
      supportsTools: m.supports_tools !== 0,
      supportsVision: m.supports_vision === 1,
      supportsReasoning: m.supports_reasoning === 1,
      priority: m.priority,
      fallbackEnabled: m.fallback_enabled === 1,
      hasProvider: hasProvider(m.platform),
      keyCount: a.n,
    };
  });

  res.json(result);
});

// Sync newly discovered live free models & retire missing ones
modelsRouter.post('/sync', async (_req: Request, res: Response) => {
  try {
    const summary = await syncLiveFreeModels();
    res.json(summary);
  } catch (err: any) {
    res.status(502).json({ error: { message: err?.message ?? 'Failed to sync live catalogs' } });
  }
});

modelsRouter.patch('/:id/capabilities', (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    res.status(400).json({ error: { message: 'Invalid model ID' } });
    return;
  }
  const schema = z.object({
    supportsTools: z.boolean().optional(),
    supportsVision: z.boolean().optional(),
    supportsReasoning: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: { message: parsed.error.issues.map(e => e.message).join(', ') } });
    return;
  }
  const db = getDb();
  const row = db.prepare('SELECT id, supports_tools, supports_vision, supports_reasoning FROM models WHERE id = ?').get(id) as any;
  if (!row) {
    res.status(404).json({ error: { message: 'Model not found' } });
    return;
  }
  const tools = parsed.data.supportsTools !== undefined ? (parsed.data.supportsTools ? 1 : 0) : row.supports_tools;
  const vision = parsed.data.supportsVision !== undefined ? (parsed.data.supportsVision ? 1 : 0) : row.supports_vision;
  const reasoning = parsed.data.supportsReasoning !== undefined ? (parsed.data.supportsReasoning ? 1 : 0) : row.supports_reasoning;
  db.prepare('UPDATE models SET supports_tools = ?, supports_vision = ?, supports_reasoning = ? WHERE id = ?')
    .run(tools, vision, reasoning, id);
  res.json({ success: true, supportsTools: tools === 1, supportsVision: vision === 1, supportsReasoning: reasoning === 1 });
});
