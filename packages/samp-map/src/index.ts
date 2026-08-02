import {
  MapObjectData,
  normalizeMaterialOverrideForPawn,
  ObjectGroupData,
  ObjectMaterialOverride,
  RemovedBuildingData
} from '@sanmap/shared';
import { parsePawnCode, PawnImportResult } from './parser';

export * from './lexer';
export * from './parser';

export interface PawnExportOptions {
  mode: 'streamer' | 'native'; // CreateDynamicObject vs CreateObject
  variableMode: 'array' | 'individual' | 'single' | 'none'; // gMapObjects[0] vs new obj_123 vs new obj vs inline
  singleVariableName?: string; // e.g. "obj"
  arrayName: string; // e.g. "gMapObjects"
  floatPrecision: number; // e.g. 5
  worldId: number; // default -1
  interiorId: number; // default -1
  playerId: number; // default -1
  streamDistance: number; // default 300.0
  drawDistance: number; // default 0.0 or 300.0
  includeComments: boolean;
  indentSpaces: number;
  lineEnding: 'CRLF' | 'LF';
}

export const defaultPawnExportOptions: PawnExportOptions = {
  mode: 'streamer',
  variableMode: 'single',
  singleVariableName: 'obj',
  arrayName: 'gMapObjects',
  floatPrecision: 5,
  worldId: -1,
  interiorId: -1,
  playerId: -1,
  streamDistance: 3000.0,
  drawDistance: 300.0,
  includeComments: true,
  indentSpaces: 4,
  lineEnding: 'CRLF'
};

export interface PawnExportResult {
  code: string;
  warnings: string[];
  totalObjects: number;
  totalMaterials: number;
  totalRemovedBuildings: number;
}

/**
 * Safely escapes strings for Pawn syntax.
 */
export function escapePawnString(str: string): string {
  if (!str) return '';
  return str
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n')
    .replace(/\t/g, '\\t');
}

/**
 * Formats a floating point number to fixed decimal precision.
 */
export function formatFloat(val: number, precision: number): string {
  const num = Number(val) || 0;
  return num.toFixed(Math.max(0, Math.min(10, precision)));
}

/**
 * Convenience alias for parsePawnCode.
 */
export function importPawnCode(input: string): PawnImportResult {
  return parsePawnCode(input);
}

/**
 * Generates deterministic Pawn code for GTA SA / SA-MP maps.
 */
export function generatePawnCode(
  objects: MapObjectData[],
  optionsPartial: Partial<PawnExportOptions> = {},
  removedBuildings: RemovedBuildingData[] = [],
  groups: ObjectGroupData[] = []
): PawnExportResult {
  const options: PawnExportOptions = { ...defaultPawnExportOptions, ...optionsPartial };
  const warnings: string[] = [];
  const lines: string[] = [];
  const eol = options.lineEnding === 'CRLF' ? '\r\n' : '\n';

  // 1. Deterministically sort objects by UUID
  const sortedObjects = [...objects].sort((a, b) => a.uuid.localeCompare(b.uuid));
  // Visibility is an editor-only preview state and must not affect Pawn output.
  const validObjects = sortedObjects;

  if (validObjects.length === 0 && removedBuildings.length === 0) {
    return {
      code: `// SanMap Studio Map Export${eol}// No objects to export.${eol}`,
      warnings: ['No objects found in project to export.'],
      totalObjects: 0,
      totalMaterials: 0,
      totalRemovedBuildings: 0
    };
  }

  // Pre-export validation
  validObjects.forEach((obj, idx) => {
    if (obj.modelId < 0 || obj.modelId > 20000) {
      warnings.push(`Object #${idx + 1} "${obj.name}" has an unusual model ID (${obj.modelId}).`);
    }

    if (
      Math.abs(obj.position.x) > 20000 ||
      Math.abs(obj.position.y) > 20000 ||
      Math.abs(obj.position.z) > 5000
    ) {
      warnings.push(
        `Object #${idx + 1} "${obj.name}" is placed outside standard GTA SA map bounds.`
      );
    }

    if (obj.materials) {
      Object.entries(obj.materials).forEach(([slot, mat]) => {
        if (!mat.txdName.trim() || !mat.textureName.trim()) {
          warnings.push(
            `Object #${idx + 1} "${obj.name}" Slot ${slot} has an empty TXD or texture name.`
          );
        }
      });
    }
  });

  // Header Comments
  if (options.includeComments) {
    lines.push(`// =================================================`);
    lines.push(`// Map Exported with SanMap Studio`);
    lines.push(
      `// Mode: ${options.mode === 'streamer' ? 'SA-MP Streamer Plugin' : 'Native SA-MP Objects'}`
    );
    lines.push(`// Total Objects: ${validObjects.length}`);
    lines.push(`// =================================================`);
    lines.push(``);
  }

  const sortedRemovals = [...removedBuildings].sort((a, b) => a.uuid.localeCompare(b.uuid));
  if (sortedRemovals.length > 0) {
    if (options.includeComments) {
      lines.push('// Standard GTA world removals (place inside OnPlayerConnect)');
    }
    sortedRemovals.forEach((removal) => {
      lines.push(
        `RemoveBuildingForPlayer(playerid, ${removal.modelId}, ${formatFloat(removal.position.x, options.floatPrecision)}, ${formatFloat(removal.position.y, options.floatPrecision)}, ${formatFloat(removal.position.z, options.floatPrecision)}, ${formatFloat(removal.radius, options.floatPrecision)});`
      );
    });
    lines.push(``);
  }

  const singleVarName = options.singleVariableName || 'obj';
  const hasMaterialChanges = validObjects.some(
    (o) =>
      (o.materials && Object.keys(o.materials).length > 0) ||
      (o.materialTexts && Object.keys(o.materialTexts).length > 0)
  );

  // 2. Variable Declaration
  if (options.variableMode === 'array' && validObjects.length > 0) {
    lines.push(`new ${options.arrayName}[${validObjects.length}];`);
    lines.push(``);
  } else if (
    (options.variableMode === 'single' && validObjects.length > 0) ||
    (options.variableMode === 'none' && hasMaterialChanges)
  ) {
    lines.push(`new ${singleVarName};`);
    lines.push(``);
  }

  let totalMaterialsCount = 0;
  const groupMap = new Map<string, ObjectGroupData>();
  groups.forEach((g) => groupMap.set(g.uuid, g));
  let currentGroupId: string | null | undefined = undefined;

  // 3. Object Generation Loop
  validObjects.forEach((obj, idx) => {
    if (options.includeComments && obj.groupId !== currentGroupId) {
      currentGroupId = obj.groupId;
      if (currentGroupId && groupMap.has(currentGroupId)) {
        const grp = groupMap.get(currentGroupId)!;
        lines.push(`// =================================================`);
        lines.push(`// Group: ${escapePawnString(grp.name)}`);
        lines.push(`// =================================================`);
      }
    }

    const px = formatFloat(obj.position.x, options.floatPrecision);
    const py = formatFloat(obj.position.y, options.floatPrecision);
    const pz = formatFloat(obj.position.z, options.floatPrecision);

    const rx = formatFloat(obj.rotation.x, options.floatPrecision);
    const ry = formatFloat(obj.rotation.y, options.floatPrecision);
    const rz = formatFloat(obj.rotation.z, options.floatPrecision);

    const drawDist = formatFloat(obj.drawDistance || options.drawDistance, options.floatPrecision);
    const streamDist = formatFloat(
      obj.streamDistance || options.streamDistance,
      options.floatPrecision
    );

    let targetVar = '';
    if (options.variableMode === 'array') {
      targetVar = `${options.arrayName}[${idx}]`;
    } else if (options.variableMode === 'individual') {
      const sanitizedName = obj.name.replace(/[^a-zA-Z0-9_]/g, '_');
      targetVar = `gObj_${sanitizedName}_${idx}`;
      lines.push(`new ${targetVar};`);
    } else if (options.variableMode === 'single') {
      targetVar = singleVarName;
    } else if (options.variableMode === 'none') {
      const objHasMaterials =
        (obj.materials && Object.keys(obj.materials).length > 0) ||
        (obj.materialTexts && Object.keys(obj.materialTexts).length > 0);
      if (objHasMaterials) {
        targetVar = singleVarName;
      }
    }

    const varPrefix = targetVar ? `${targetVar} = ` : '';

    if (options.includeComments) {
      lines.push(`// Object: ${escapePawnString(obj.name)} (ID: ${obj.modelId})`);
    }

    if (options.mode === 'streamer') {
      lines.push(
        `${varPrefix}CreateDynamicObject(${obj.modelId}, ${px}, ${py}, ${pz}, ${rx}, ${ry}, ${rz}, ${options.worldId}, ${options.interiorId}, ${options.playerId}, ${streamDist}, ${drawDist});`
      );
    } else {
      // Native CreateObject
      lines.push(
        `${varPrefix}CreateObject(${obj.modelId}, ${px}, ${py}, ${pz}, ${rx}, ${ry}, ${rz}, ${drawDist});`
      );
    }

    // Material Overrides (Sorted by numeric slot index 0..15)
    if (obj.materials) {
      const sortedSlots = Object.keys(obj.materials)
        .map(Number)
        .sort((a, b) => a - b);

      sortedSlots.forEach((slot) => {
        const storedMaterial: ObjectMaterialOverride = obj.materials[slot];
        const mat = storedMaterial && normalizeMaterialOverrideForPawn(storedMaterial, slot);
        if (!mat) return;
        totalMaterialsCount++;

        const colorHex = `0x${(mat.color >>> 0).toString(16).toUpperCase().padStart(8, '0')}`;
        const escapedTxd = escapePawnString(mat.txdName);
        const escapedTex = escapePawnString(mat.textureName);
        const targetRef = targetVar || `/* objectid */`;

        if (options.mode === 'streamer') {
          lines.push(
            `SetDynamicObjectMaterial(${targetRef}, ${slot}, ${mat.sourceModelId}, "${escapedTxd}", "${escapedTex}", ${colorHex});`
          );
        } else {
          lines.push(
            `SetObjectMaterial(${targetRef}, ${slot}, ${mat.sourceModelId}, "${escapedTxd}", "${escapedTex}", ${colorHex});`
          );
        }
      });
    }

    // Material Text Overrides (Sorted by numeric slot index 0..15)
    if (obj.materialTexts) {
      const sortedTextSlots = Object.keys(obj.materialTexts)
        .map(Number)
        .sort((a, b) => a - b);

      sortedTextSlots.forEach((slot) => {
        const matText = obj.materialTexts[slot];
        if (!matText) return;
        totalMaterialsCount++;

        const fontColorHex = `0x${(matText.fontColor >>> 0).toString(16).toUpperCase().padStart(8, '0')}`;
        const backColorHex = `0x${(matText.backgroundColor >>> 0).toString(16).toUpperCase().padStart(8, '0')}`;
        const escapedText = escapePawnString(matText.text);
        const escapedFont = escapePawnString(matText.fontFace);
        const boldVal = matText.bold ? 1 : 0;
        const targetRef = targetVar || `/* objectid */`;

        if (options.mode === 'streamer') {
          lines.push(
            `SetDynamicObjectMaterialText(${targetRef}, ${slot}, "${escapedText}", ${matText.materialSize}, "${escapedFont}", ${matText.fontSize}, ${boldVal}, ${fontColorHex}, ${backColorHex}, ${matText.alignment});`
          );
        } else {
          lines.push(
            `SetObjectMaterialText(${targetRef}, ${slot}, "${escapedText}", ${matText.materialSize}, "${escapedFont}", ${matText.fontSize}, ${boldVal}, ${fontColorHex}, ${backColorHex}, ${matText.alignment});`
          );
        }
      });
    }

    lines.push(``);
  });

  return {
    code: lines.join(eol),
    warnings,
    totalObjects: validObjects.length,
    totalMaterials: totalMaterialsCount,
    totalRemovedBuildings: sortedRemovals.length
  };
}
