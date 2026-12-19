import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

const aiMatchRequestSchema = z.object({
  query: z.string().trim().min(2).max(500),
  categoryHint: z.string().trim().max(40).optional(),
  catalog: z
    .array(
      z.object({
        id: z.string().min(1).max(128),
        partNumber: z.string().min(1).max(80),
        name: z.string().min(1).max(160),
        category: z.string().min(1).max(40),
        manufacturer: z.string().max(80).default(''),
        supplierName: z.string().max(120).default(''),
        unitPrice: z.number().finite().nonnegative(),
        currency: z.string().max(8).default('EUR'),
        stockQty: z.number().finite().nonnegative(),
        leadTimeHours: z.number().finite().nonnegative().default(0),
        city: z.string().max(80).default(''),
        description: z.string().max(600).default(''),
        specs: z.record(z.string(), z.union([z.string(), z.number()])).default({}),
      })
    )
    .max(60),
});

const aiMatchResponseJsonSchema = {
  type: 'object',
  properties: {
    identifiedPart: {
      type: 'object',
      properties: {
        querySummary: { type: 'string' },
        likelyPartType: { type: 'string' },
        inferredPartNumber: { type: 'string' },
        category: { type: 'string' },
        extractedSpecs: {
          type: 'object',
          additionalProperties: { type: 'string' },
        },
        missingKeySpecs: {
          type: 'array',
          items: { type: 'string' },
        },
      },
      required: [
        'querySummary',
        'likelyPartType',
        'inferredPartNumber',
        'category',
        'extractedSpecs',
        'missingKeySpecs',
      ],
    },
    exactMatches: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          partId: { type: 'string' },
          partNumber: { type: 'string' },
          name: { type: 'string' },
          supplierName: { type: 'string' },
          reason: { type: 'string' },
        },
        required: ['partId', 'partNumber', 'name', 'supplierName', 'reason'],
      },
    },
    alternatives: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          partId: { type: 'string' },
          partNumber: { type: 'string' },
          name: { type: 'string' },
          supplierName: { type: 'string' },
          compatibilityStatus: {
            type: 'string',
            enum: ['compatible_verified_specs', 'conditional_check_required', 'insufficient_specs'],
          },
          whyCompatible: { type: 'string' },
          missingOrCriticalSpecs: {
            type: 'array',
            items: { type: 'string' },
          },
          caveats: { type: 'string' },
        },
        required: [
          'partId',
          'partNumber',
          'name',
          'supplierName',
          'compatibilityStatus',
          'whyCompatible',
          'missingOrCriticalSpecs',
          'caveats',
        ],
      },
    },
    safetyNotice: { type: 'string' },
  },
  required: ['identifiedPart', 'exactMatches', 'alternatives', 'safetyNotice'],
};

const MATCH_SYSTEM_INSTRUCTION = `You are a conservative industrial maintenance & spare-part matching engineer for SpareLink.
Your task is to analyze a factory's spare-part query against the provided inventory catalog JSON and return strictly grounded structured JSON.

Strict engineering safety rules:
1. Only reference partId, partNumber, name, and supplierName values that appear verbatim in the provided catalog. Never invent catalog items.
2. Identify the requested part type, inferred part number (or "Not specified"), category, extracted specifications from the query, and any missing key specifications required for safe drop-in replacement (e.g., bore/OD/width, seal type, clearance, voltage, coil rating, PNP/NPN output, thread/sensing distance, port size, pressure range, flow rate, belt profile/pitch/length/width, DIN mounting footprint).
3. Place items in exactMatches ONLY when part number/family and all stated specifications match directly.
4. Place plausible substitutes in alternatives. For EVERY alternative, explain concretely why it might fit based on matching catalog specs.
5. NEVER claim full compatibility ("compatible_verified_specs") unless BOTH the query and the catalog entry provide sufficient matching critical specifications. If any critical specification is omitted from the query or differs (such as C3 clearance vs CN, metal shield ZZ vs rubber seal 2RS, mounting base footprint, current rating 17A vs 18A, pressure rating, or missing voltage/dimensions), you MUST use "conditional_check_required" or "insufficient_specs" and list the exact missing or differing specs in missingOrCriticalSpecs and caveats.
6. Write concise, practical engineering prose suitable for a plant maintenance technician. Keep safetyNotice focused on verifying OEM datasheet tolerances before installation.`;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function classifyGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|invalid api key|PERMISSION_DENIED|403/i.test(raw)) {
    return {
      status: 403,
      message: 'Gemini API authentication failed. Please check GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(raw)) {
    return {
      status: 429,
      message: 'Gemini API quota or rate limit exceeded. Please wait a moment or check your API plan.',
    };
  }
  if (/NOT_FOUND|404/i.test(raw)) {
    return {
      status: 502,
      message: 'Configured Gemini model was not found. Please try again later.',
    };
  }
  return {
    status: 502,
    message: `Gemini matching service failed: ${raw.slice(0, 200)}`,
  };
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, geminiConfigured: Boolean(getGeminiClient()) });
  });

  app.post('/api/ai/match', async (req, res) => {
    const parsed = aiMatchRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid matching request. Please enter a spare-part name, number, or specification.',
        details: parsed.error.issues.map((i) => i.message),
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to enable AI spare-part matching.',
      });
      return;
    }

    const { query, categoryHint, catalog } = parsed.data;

    const compactCatalog = catalog.map((p) => ({
      id: p.id,
      partNumber: p.partNumber,
      name: p.name,
      category: p.category,
      manufacturer: p.manufacturer,
      supplierName: p.supplierName,
      unitPrice: p.unitPrice,
      currency: p.currency,
      stockQty: p.stockQty,
      leadTimeHours: p.leadTimeHours,
      city: p.city,
      specs: p.specs,
    }));

    const prompt = `Factory spare-part search query:
"${query}"
${categoryHint && categoryHint !== 'all' ? `Selected category filter: ${categoryHint}` : 'Selected category filter: All'}

Available inventory catalog (${compactCatalog.length} items):
${JSON.stringify(compactCatalog)}

Analyze the requested part, match exact inventory items, propose conservative alternatives with compatibility status, and explain any missing or differing technical specifications.`;

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction: MATCH_SYSTEM_INSTRUCTION,
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: aiMatchResponseJsonSchema,
        },
        store: false,
      });

      const outputText = interaction.output_text?.trim();
      if (!outputText) {
        res.status(502).json({ error: 'Gemini returned an empty response. Please try refining your search query.' });
        return;
      }

      const result = JSON.parse(outputText);
      res.json({ result });
    } catch (err) {
      const classified = classifyGeminiError(err);
      console.error('Error in /api/ai/match:', err);
      res.status(classified.status).json({ error: classified.message });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SpareLink server listening on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start SpareLink server:', err);
  process.exit(1);
});
