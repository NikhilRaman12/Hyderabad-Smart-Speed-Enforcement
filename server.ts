import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '12mb' }));

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const ADJUDICATION_SCHEMA = {
  type: 'object',
  properties: {
    recommendedAction: {
      type: 'string',
      enum: ['Issue e-Challan', 'Hold for Officer Review', 'Dismiss — Insufficient Evidence'],
    },
    confidencePercent: { type: 'integer' },
    fineAmountInr: { type: 'integer' },
    mvActSection: { type: 'string' },
    calibratedSpeedKmh: { type: 'number' },
    postedLimitKmh: { type: 'number' },
    excessSpeedKmh: { type: 'number' },
    repeatOffenderEscalation: { type: 'boolean' },
    executiveSummary: { type: 'string' },
    citationDraft: { type: 'string' },
    dueProcessChecks: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          check: { type: 'string' },
          passed: { type: 'boolean' },
          note: { type: 'string' },
        },
        required: ['check', 'passed', 'note'],
      },
    },
    agentSteps: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          agentId: { type: 'string' },
          agentName: { type: 'string' },
          role: { type: 'string' },
          status: { type: 'string', enum: ['completed', 'flagged', 'skipped'] },
          durationMs: { type: 'integer' },
          summary: { type: 'string' },
          findings: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                label: { type: 'string' },
                value: { type: 'string' },
              },
              required: ['label', 'value'],
            },
          },
          verdict: { type: 'string' },
        },
        required: [
          'agentId',
          'agentName',
          'role',
          'status',
          'durationMs',
          'summary',
          'findings',
          'verdict',
        ],
      },
    },
  },
  required: [
    'recommendedAction',
    'confidencePercent',
    'fineAmountInr',
    'mvActSection',
    'calibratedSpeedKmh',
    'postedLimitKmh',
    'excessSpeedKmh',
    'repeatOffenderEscalation',
    'executiveSummary',
    'citationDraft',
    'dueProcessChecks',
    'agentSteps',
  ],
};

const FRAME_INSPECTION_SCHEMA = {
  type: 'object',
  properties: {
    detectedPlateText: { type: 'string' },
    plateReadable: { type: 'boolean' },
    vehicleClass: { type: 'string' },
    vehicleDescription: { type: 'string' },
    visibilityCondition: { type: 'string' },
    evidenceSuitability: {
      type: 'string',
      enum: ['Strong Evidence', 'Needs Human Review', 'Insufficient Clarity'],
    },
    observations: {
      type: 'array',
      items: { type: 'string' },
    },
  },
  required: [
    'detectedPlateText',
    'plateReadable',
    'vehicleClass',
    'vehicleDescription',
    'visibilityCondition',
    'evidenceSuitability',
    'observations',
  ],
};

function handleGeminiError(error: unknown, res: express.Response) {
  const errObj = error as { status?: number; message?: string };
  const message = errObj?.message || 'Unable to reach Gemini orchestration service.';
  if (message.includes('API_KEY') || errObj?.status === 400 || errObj?.status === 403) {
    return res.status(503).json({
      error:
        'Gemini API key is missing or invalid. Verify GEMINI_API_KEY in Settings > Secrets.',
    });
  }
  if (errObj?.status === 429) {
    return res.status(429).json({
      error: 'Gemini API quota exceeded. Please retry shortly or check quota in Settings > Secrets.',
    });
  }
  return res.status(500).json({ error: message });
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'vegatrace-hyderabad' });
});

app.post('/api/agents/adjudicate', async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to run live multi-agent adjudication.',
      });
    }

    const { violation, graceMarginKmh = 4 } = req.body ?? {};
    if (!violation || !violation.id || typeof violation.rawSpeedKmh !== 'number') {
      return res.status(400).json({ error: 'Valid violation telemetry payload is required.' });
    }

    const prompt = `
Analyze this Hyderabad road-corridor speed capture through a 4-specialist + 1-supervisor multi-agent pipeline (ADK 2.0 orchestration style) using India's Motor Vehicles (Amendment) Act, 2019 penalty rates as a reference framework.

Case Telemetry:
- Case ID: ${violation.id}
- Plate Number: ${violation.plateNumber} (${violation.plateState}, RTO: ${violation.districtRto})
- Vehicle Class: ${violation.vehicleClass} — ${violation.vehicleDescription}
- Owner Category: ${violation.ownerCategory}
- Corridor: ${violation.corridorName} (${violation.zone})
- Gantry: ${violation.gantryCode}, Lane ${violation.laneNumber}
- Detected At: ${violation.detectedAt}
- Raw Doppler Speed: ${violation.rawSpeedKmh} km/h
- Sensor Tolerance: ±${violation.sensorToleranceKmh} km/h
- Corridor Grace Margin: +${graceMarginKmh} km/h
- Posted Speed Limit: ${violation.speedLimitKmh} km/h
- Point-to-Point Average Speed: ${violation.pointToPointAvgKmh ?? 'Unavailable'} km/h over ${violation.distanceMeters}m
- ANPR Plate Clarity: ${violation.plateClarityPercent}%
- Environment: ${violation.weatherCondition}, ${violation.lightingCondition}
- Prior Over-speeding Offenses (12 months): ${violation.priorOffenses12m}
- Emergency / Exempt Flag: ${violation.isExemptCandidate ? 'YES' : 'NO'}

Reference MV Act 2019 Penalty Rules:
1. Calibrated Speed = Raw Doppler Speed minus Sensor Tolerance (favor the driver in doubt). Also cross-check against Point-to-Point Average Speed if available.
2. Violation threshold = Posted Speed Limit + Corridor Grace Margin.
3. Fines:
   - LMV / Private Car / Two-Wheeler: ₹1,000 first offense, ₹2,000 repeat offense (Sec 183(1)(i)).
   - Commercial / Heavy Goods Vehicle: ₹2,000 first offense, ₹4,000 repeat offense (Sec 183(1)(ii)).
   - Extreme over-speeding (+30 km/h above limit after tolerance): add Sec 184 dangerous driving note and set repeatOffenderEscalation true if prior >= 2 or excess >= 30.
   - Emergency / Exempt verified vehicle: fine ₹0 and recommend "Dismiss — Insufficient Evidence" with exemption explanation.
4. If ANPR Plate Clarity < 85%: recommend "Hold for Officer Review" so a human reviewer visually validates the plate before drafting a notice.
5. Produce exactly 5 ordered entries in agentSteps:
   - agent-vision: Vision & ANPR Agent (assesses plate clarity, occlusion, lighting, vehicle class)
   - agent-physics: Speed Calibration Agent (computes conservative calibrated speed, Doppler vs point-to-point delta, excess above grace band)
   - agent-registry: Registry & History Agent (checks RTO/state format TS/TG/AP, repeat offense count, exemption status)
   - agent-legal: Statutory Rules Agent (applies exact INR penalty, MV Act section, drafts formal draft notice — mark clearly as a draft for review, never claiming official government dispatch)
   - agent-supervisor: Supervisor Orchestrator (reconciles all 4 agents into final recommendation & due-process sign-off)

Keep text crisp, objective, cautious, and ready for a human pilot reviewer.
    `.trim();

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction:
        'You are an enterprise multi-agent review orchestrator for an independent road-safety pilot prototype in Hyderabad. Return strictly factual, legally cautious JSON adhering to the schema. Never fabricate plate numbers, never claim government endorsement, and never contradict the input telemetry.',
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: ADJUDICATION_SCHEMA,
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      return res.status(502).json({ error: 'Empty response received from Gemini orchestrator.' });
    }

    const parsed = JSON.parse(rawText);
    res.json({
      caseId: violation.id,
      ...parsed,
      orchestratorModel: 'gemini-helium · ADK 2.0 Pipeline',
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleGeminiError(error, res);
  }
});

app.post('/api/agents/inspect-frame', async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to inspect uploaded frames.',
      });
    }

    const { imageBase64, mimeType, corridorName = 'Hyderabad Corridor', speedLimitKmh = 60 } =
      req.body ?? {};
    if (!imageBase64 || !mimeType) {
      return res.status(400).json({ error: 'Image data and MIME type are required.' });
    }

    const cleanBase64 = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: [
        {
          type: 'image',
          mime_type: mimeType,
          data: cleanBase64,
        },
        {
          type: 'text',
          text: `Inspect this road traffic enforcement frame captured near ${corridorName} (speed limit ${speedLimitKmh} km/h). Identify the primary vehicle class, description, visibility conditions, whether an Indian registration plate is clearly readable (if unreadable write "Unreadable — Manual Check"), evidence suitability for e-Challan issuance, and 3 concise officer-facing observations.`,
        },
      ],
      system_instruction:
        'You are the Vision & ANPR inspection agent for an independent road-safety review prototype. Never guess blurred license plate characters. If a plate cannot be clearly read, mark plateReadable false.',
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: FRAME_INSPECTION_SCHEMA,
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      return res.status(502).json({ error: 'Empty response received from vision inspection agent.' });
    }

    res.json(JSON.parse(rawText));
  } catch (error) {
    handleGeminiError(error, res);
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const distPath = path.resolve(__dirname, 'dist');

  if (!isProd || !fs.existsSync(distPath)) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VegaTrace Hyderabad server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
