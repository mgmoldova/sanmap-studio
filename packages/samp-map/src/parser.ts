import {
  createMapObjectData,
  hexToArgb,
  MapObjectData,
  ObjectMaterialOverride,
  RemovedBuildingData
} from '@sanmap/shared';
import { Token, tokenizePawnCode } from './lexer';

export interface PawnImportDiagnostic {
  lineNumber: number;
  message: string;
  severity: 'warning' | 'error' | 'info';
  lineSnippet?: string;
}

export interface PawnImportResult {
  objects: MapObjectData[];
  removedBuildings: RemovedBuildingData[];
  diagnostics: PawnImportDiagnostic[];
  importedObjectCount: number;
  importedMaterialCount: number;
  skippedLineCount: number;
}

/**
 * Parses Pawn source code to extract MapObjectData and ObjectMaterialOverride objects.
 */
export function parsePawnCode(input: string): PawnImportResult {
  const tokens = tokenizePawnCode(input);
  const removedBuildings: RemovedBuildingData[] = [];
  const objects: MapObjectData[] = [];
  const diagnostics: PawnImportDiagnostic[] = [];
  const variableObjectMap = new Map<string, MapObjectData>();

  let ptr = 0;
  let lastCreatedObject: MapObjectData | null = null;
  let importedMaterialCount = 0;

  const peek = (): Token => tokens[ptr] || { type: 'EOF', value: '', line: 0, column: 0 };
  const advance = (): Token => tokens[ptr++];

  const skipUntilSemicolonOrEOF = () => {
    while (ptr < tokens.length) {
      const tok = advance();
      if (tok.value === ';' || tok.type === 'EOF') break;
    }
  };

  while (ptr < tokens.length && peek().type !== 'EOF') {
    const startTok = peek();

    try {
      let targetVarName: string | null = null;

      // Check for 'new' declaration: new varName = ...
      if (startTok.type === 'IDENTIFIER' && startTok.value === 'new') {
        advance(); // consume 'new'
      }

      // Check for variable assignment: varName = ... or arrayName[index] = ...
      if (peek().type === 'IDENTIFIER') {
        const idToken = advance();
        let varName = idToken.value;

        // Check for array indexing: varName[5]
        if (peek().value === '[') {
          advance(); // consume '['
          let idxVal = '';
          while (ptr < tokens.length && peek().value !== ']') {
            idxVal += advance().value;
          }
          if (peek().value === ']') advance(); // consume ']'
          varName = `${varName}[${idxVal}]`;
        }

        if (peek().value === '=') {
          advance(); // consume '='
          targetVarName = varName;
        } else {
          // It was not an assignment, backtrack to identifier start
          ptr--;
          if (varName.includes('[')) {
            // Adjust backtrack for array index tokens
            while (ptr > 0 && tokens[ptr].value !== idToken.value) {
              ptr--;
            }
          }
        }
      }

      // Check for Function Call: CreateDynamicObject / CreateObject / SetDynamicObjectMaterial / SetObjectMaterial
      const callTok = peek();
      if (callTok.type === 'IDENTIFIER') {
        const fnName = callTok.value;

        if (fnName === 'RemoveBuildingForPlayer') {
          advance();
          if (peek().value !== '(') {
            diagnostics.push({
              lineNumber: callTok.line,
              message: 'Expected "(" after "RemoveBuildingForPlayer".',
              severity: 'error'
            });
            skipUntilSemicolonOrEOF();
            continue;
          }
          advance();
          const args = parseFunctionArguments(
            tokens,
            () => ptr,
            (next) => (ptr = next)
          );
          if (args.length >= 6) {
            const modelId = Number.parseInt(args[1], 10);
            const radius = Number.parseFloat(args[5]);
            if (Number.isInteger(modelId) && Number.isFinite(radius) && radius > 0) {
              removedBuildings.push({
                uuid: `removed_${Math.random().toString(36).substring(2, 9)}`,
                modelId,
                position: {
                  x: Number.parseFloat(args[2]) || 0,
                  y: Number.parseFloat(args[3]) || 0,
                  z: Number.parseFloat(args[4]) || 0
                },
                radius
              });
            }
          }
          if (peek().value === ';') advance();
          continue;
        }

        if (fnName === 'CreateDynamicObject' || fnName === 'CreateObject') {
          advance(); // consume function name
          if (peek().value !== '(') {
            diagnostics.push({
              lineNumber: callTok.line,
              message: `Expected "(" after "${fnName}".`,
              severity: 'error'
            });
            skipUntilSemicolonOrEOF();
            continue;
          }
          advance(); // consume '('

          const args = parseFunctionArguments(
            tokens,
            () => ptr,
            (n) => (ptr = n)
          );
          const modelId = args.length > 0 ? parseInt(args[0], 10) || 1337 : 1337;
          const posX = args.length > 1 ? parseFloat(args[1]) || 0 : 0;
          const posY = args.length > 2 ? parseFloat(args[2]) || 0 : 0;
          const posZ = args.length > 3 ? parseFloat(args[3]) || 0 : 0;
          const rotX = args.length > 4 ? parseFloat(args[4]) || 0 : 0;
          const rotY = args.length > 5 ? parseFloat(args[5]) || 0 : 0;
          const rotZ = args.length > 6 ? parseFloat(args[6]) || 0 : 0;

          const streamDist =
            fnName === 'CreateDynamicObject' && args.length > 10
              ? parseFloat(args[10]) || 3000
              : 3000;
          const drawDist =
            fnName === 'CreateDynamicObject' && args.length > 11
              ? parseFloat(args[11]) || 300
              : fnName === 'CreateObject' && args.length > 7
                ? parseFloat(args[7]) || 300
                : 300;

          const obj = createMapObjectData('gta_model', modelId);
          obj.name = `Imported_${fnName}_${modelId}`;
          obj.position = { x: posX, y: posY, z: posZ };
          obj.rotation = { x: rotX, y: rotY, z: rotZ };
          obj.streamDistance = streamDist;
          obj.drawDistance = drawDist;

          objects.push(obj);
          lastCreatedObject = obj;

          if (targetVarName) {
            variableObjectMap.set(targetVarName, obj);
          } else {
            diagnostics.push({
              lineNumber: callTok.line,
              message: `Object #${objects.length} (ID: ${modelId}) imported without a target variable assignment. Subsequent material calls may not link automatically.`,
              severity: 'warning'
            });
          }

          if (peek().value === ';') advance();
          continue;
        }

        if (fnName === 'SetDynamicObjectMaterialText' || fnName === 'SetObjectMaterialText') {
          advance(); // consume function name
          if (peek().value !== '(') {
            diagnostics.push({
              lineNumber: callTok.line,
              message: `Expected "(" after "${fnName}".`,
              severity: 'error'
            });
            skipUntilSemicolonOrEOF();
            continue;
          }
          advance(); // consume '('

          const args = parseFunctionArguments(
            tokens,
            () => ptr,
            (n) => (ptr = n)
          );
          if (args.length >= 10) {
            const targetRef = args[0].trim();
            const slot = parseInt(args[1], 10) || 0;
            const text = args[2].replace(/^["']|["']$/g, '');
            const materialSize = parseInt(args[3], 10) || 90;
            const fontFace = args[4].replace(/^["']|["']$/g, '') || 'Arial';
            const fontSize = parseInt(args[5], 10) || 24;
            const bold = (parseInt(args[6], 10) || 0) !== 0;
            const fontColor = hexToArgb(args[7]);
            const backgroundColor = hexToArgb(args[8]);
            const alignmentVal = parseInt(args[9], 10) || 0;
            const alignment = (alignmentVal === 1 ? 1 : alignmentVal === 2 ? 2 : 0) as 0 | 1 | 2;

            let targetObj = variableObjectMap.get(targetRef);
            if (!targetObj) {
              targetObj = lastCreatedObject || undefined;
            }

            if (targetObj) {
              targetObj.materialTexts[slot] = {
                slot,
                text,
                materialSize,
                fontFace,
                fontSize,
                bold,
                fontColor,
                backgroundColor,
                alignment
              };
              importedMaterialCount++;
            }
          }

          if (peek().value === ';') advance();
          continue;
        }

        if (fnName === 'SetDynamicObjectMaterial' || fnName === 'SetObjectMaterial') {
          advance(); // consume function name
          if (peek().value !== '(') {
            diagnostics.push({
              lineNumber: callTok.line,
              message: `Expected "(" after "${fnName}".`,
              severity: 'error'
            });
            skipUntilSemicolonOrEOF();
            continue;
          }
          advance(); // consume '('

          const args = parseFunctionArguments(
            tokens,
            () => ptr,
            (n) => (ptr = n)
          );
          if (args.length >= 6) {
            const targetRef = args[0].trim();
            const slot = parseInt(args[1], 10) || 0;
            const sourceModelId = parseInt(args[2], 10) || 1337;
            const txdName = args[3].replace(/^["']|["']$/g, '');
            const textureName = args[4].replace(/^["']|["']$/g, '');
            const colorArgb = hexToArgb(args[5]);

            let targetObj = variableObjectMap.get(targetRef);
            if (!targetObj) {
              targetObj = lastCreatedObject || undefined;
              if (targetObj) {
                diagnostics.push({
                  lineNumber: callTok.line,
                  message: `Material call target "${targetRef}" not explicitly found in variable map. Linked to recent object "${targetObj.name}".`,
                  severity: 'info'
                });
              }
            }

            if (targetObj) {
              const override: ObjectMaterialOverride = {
                slot,
                sourceModelId,
                txdName,
                textureName,
                color: colorArgb
              };
              targetObj.materials[slot] = override;
              importedMaterialCount++;
            } else {
              diagnostics.push({
                lineNumber: callTok.line,
                message: `Could not link material call to target object "${targetRef}".`,
                severity: 'warning'
              });
            }
          }

          if (peek().value === ';') advance();
          continue;
        }
      }

      // If token is unknown statement, skip token
      advance();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      diagnostics.push({
        lineNumber: startTok.line,
        message: `Parse error at line ${startTok.line}: ${msg}`,
        severity: 'error'
      });
      skipUntilSemicolonOrEOF();
    }
  }

  return {
    objects,
    removedBuildings,
    diagnostics,
    importedObjectCount: objects.length,
    importedMaterialCount,
    skippedLineCount: 0
  };
}

/**
 * Parses comma-separated arguments inside parenthesis (...)
 */
function parseFunctionArguments(
  tokens: Token[],
  getPtr: () => number,
  setPtr: (n: number) => void
): string[] {
  const args: string[] = [];
  let currentArg = '';
  let depth = 1;

  while (getPtr() < tokens.length) {
    const tok = tokens[getPtr()];
    setPtr(getPtr() + 1);

    if (tok.value === '(') {
      depth++;
      currentArg += '(';
    } else if (tok.value === ')') {
      depth--;
      if (depth === 0) {
        if (currentArg.trim()) args.push(currentArg.trim());
        break;
      }
      currentArg += ')';
    } else if (tok.value === ',' && depth === 1) {
      args.push(currentArg.trim());
      currentArg = '';
    } else {
      currentArg += tok.type === 'STRING' ? `"${tok.value}"` : tok.value;
    }
  }

  return args;
}
