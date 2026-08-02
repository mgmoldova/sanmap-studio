import { describe, it, expect } from 'vitest';
import { isSafePath, validateGTAFolder } from '../utils/path-validator';

describe('Path Validator & Security', () => {
  it('should detect valid Windows absolute paths', () => {
    expect(isSafePath('C:\\Games\\GTA SA')).toBe(true);
    expect(isSafePath('D:/Games/GTA San Andreas')).toBe(true);
  });

  it('should reject path traversal attempts and null bytes', () => {
    expect(isSafePath('C:\\Games\\..\\Windows')).toBe(false);
    expect(isSafePath('../../etc/passwd')).toBe(false);
    expect(isSafePath('C:\\Games\\GTA\0_SA')).toBe(false);
    expect(isSafePath('')).toBe(false);
  });

  it('should validate GTA folder file presence', () => {
    const mockFiles = new Set(['C:\\GTA\\models\\gta3.img']);
    const mockCheck = (p: string) => mockFiles.has(p);

    const validResult = validateGTAFolder('C:\\GTA', mockCheck);
    expect(validResult.isValid).toBe(true);
    expect(validResult.hasGta3Img).toBe(true);
    expect(validResult.missingFiles.length).toBe(0);

    const invalidResult = validateGTAFolder('C:\\EmptyFolder', mockCheck);
    expect(invalidResult.isValid).toBe(false);
    expect(invalidResult.missingFiles).toContain('models/gta3.img');
  });
});
