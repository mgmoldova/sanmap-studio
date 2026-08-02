import { GtaModelDefinition, IDEDiagnostic } from '@sanmap/shared';

export interface IDEParseResult {
  models: GtaModelDefinition[];
  diagnostics: IDEDiagnostic[];
}

export function parseIDEContent(content: string, sourceIdePath: string): IDEParseResult {
  const models: GtaModelDefinition[] = [];
  const diagnostics: IDEDiagnostic[] = [];

  const lines = content.split(/\r?\n/);
  let currentSection: string | null = null;

  for (let idx = 0; idx < lines.length; idx++) {
    const lineNumber = idx + 1;
    const rawLine = lines[idx];

    // Strip comments (#) and trim whitespace
    const commentIdx = rawLine.indexOf('#');
    const cleanLine = (commentIdx !== -1 ? rawLine.substring(0, commentIdx) : rawLine).trim();

    if (!cleanLine) {
      continue;
    }

    const lowerLine = cleanLine.toLowerCase();

    // Section delimiter check
    if (lowerLine === 'end') {
      currentSection = null;
      continue;
    }

    if (
      lowerLine === 'objs' ||
      lowerLine === 'tobj' ||
      lowerLine === 'hier' ||
      lowerLine === 'anim' ||
      lowerLine === 'cars' ||
      lowerLine === 'peds' ||
      lowerLine === 'path' ||
      lowerLine === '2dfx'
    ) {
      currentSection = lowerLine;
      continue;
    }

    if (!currentSection) {
      continue;
    }

    // Process 'objs' and 'tobj' sections
    if (currentSection === 'objs' || currentSection === 'tobj') {
      // Tokens can be separated by commas or spaces
      const tokens = cleanLine
        .split(/[\s,]+/)
        .map((t) => t.trim())
        .filter((t) => t.length > 0);

      if (tokens.length < 3) {
        diagnostics.push({
          filePath: sourceIdePath,
          lineNumber,
          lineContent: rawLine,
          message: `Malformed ${currentSection} entry: insufficient parameters (expected at least 3, got ${tokens.length})`,
          severity: 'warning'
        });
        continue;
      }

      const modelId = parseInt(tokens[0], 10);
      if (isNaN(modelId) || modelId < 0) {
        diagnostics.push({
          filePath: sourceIdePath,
          lineNumber,
          lineContent: rawLine,
          message: `Invalid Model ID "${tokens[0]}": expected a non-negative integer`,
          severity: 'error'
        });
        continue;
      }

      const modelName = tokens[1];
      const txdName = tokens[2];

      let drawDistance = 300;
      let flags = 0;

      if (tokens.length >= 4) {
        const parsedDD = parseFloat(tokens[3]);
        if (!isNaN(parsedDD)) {
          drawDistance = parsedDD;
        }
      }

      if (tokens.length >= 5) {
        const parsedFlags = parseInt(tokens[4], 10);
        if (!isNaN(parsedFlags)) {
          flags = parsedFlags;
        }
      }

      models.push({
        modelId,
        modelName,
        txdName,
        drawDistance,
        flags,
        sourceIdePath
      });
    }
  }

  return { models, diagnostics };
}
