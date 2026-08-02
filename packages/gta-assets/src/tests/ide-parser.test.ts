import { describe, it, expect } from 'vitest';
import { parseIDEContent } from '../ide-parser';
import { parseGtaDatContent, parseGtaDatIplPaths } from '../gta-dat-parser';
import { ModelCatalogManager } from '../catalog-manager';

const sampleIDEFixture = `
# GTA San Andreas IDE Test Fixture
# Comment line should be ignored

objs
1337, trashcan01, trash_txd, 300.0, 0
1400, house_small, houses_txd, 450.0, 16
end

tobj
18631, billboard_ad, billboards, 500.0, 0, 6, 22
end

objs
# Malformed line tests below
invalid_id, bad_model, bad_txd, 300
1400, duplicate_house, houses_txd, 450.0, 16
end
`;

const sampleGtaDatFixture = `
# GTA.DAT Test Fixture
IDE DATA/DEFAULT.IDE
IDE DATA/MAPS/LA/LAE.IDE
# Comment line
IPL DATA/MAPS/LA/LAE.IPL
`;

describe('GTA Config & IDE Parsers', () => {
  it('should parse objs and tobj sections from IDE content', () => {
    const result = parseIDEContent(sampleIDEFixture, 'DATA/MAPS/TEST.IDE');

    expect(result.models.length).toBe(4); // 1337, 1400, 18631, and 1400 duplicate

    const obj1337 = result.models.find((m) => m.modelId === 1337);
    expect(obj1337).toBeDefined();
    expect(obj1337?.modelName).toBe('trashcan01');
    expect(obj1337?.txdName).toBe('trash_txd');
    expect(obj1337?.drawDistance).toBe(300.0);

    const tobj18631 = result.models.find((m) => m.modelId === 18631);
    expect(tobj18631).toBeDefined();
    expect(tobj18631?.modelName).toBe('billboard_ad');
    expect(tobj18631?.txdName).toBe('billboards');
  });

  it('should generate diagnostics with line numbers for malformed lines', () => {
    const result = parseIDEContent(sampleIDEFixture, 'DATA/MAPS/TEST.IDE');

    expect(result.diagnostics.length).toBeGreaterThan(0);
    const errDiag = result.diagnostics.find((d) => d.message.includes('Invalid Model ID'));
    expect(errDiag).toBeDefined();
    expect(errDiag?.lineNumber).toBe(16);
    expect(errDiag?.lineContent).toContain('invalid_id');
  });

  it('should parse IDE path directives from gta.dat content', () => {
    const idePaths = parseGtaDatContent(sampleGtaDatFixture);
    expect(idePaths.length).toBe(2);
    expect(idePaths[0]).toBe('DATA/DEFAULT.IDE');
    expect(idePaths[1]).toBe('DATA/MAPS/LA/LAE.IDE');

    const iplPaths = parseGtaDatIplPaths(sampleGtaDatFixture);
    expect(iplPaths).toEqual(['DATA/MAPS/LA/LAE.IPL']);
  });

  it('should index directory, detect duplicate model IDs, and support search', async () => {
    const catalog = new ModelCatalogManager();

    const mockFiles: Record<string, string> = {
      'data/gta.dat': sampleGtaDatFixture,
      'DATA/DEFAULT.IDE': `
objs
1000, default_tree, trees_txd, 200.0, 0
end
`,
      'DATA/MAPS/LA/LAE.IDE': sampleIDEFixture,
      'DATA/MAPS/LA/LAE.IPL': [
        'inst',
        '1337, trashcan01, 0, 10.0, 20.0, 5.0, 0, 0, 0, 1, -1',
        'end'
      ].join('\n'),
      'SAMP/SAMP.ide': ['objs', '19000, samp_test_object, samp_test_txd, 300.0, 0', 'end'].join(
        '\n'
      ),
      'SAMP/SAMP.ipl': [
        'inst',
        '19000, samp_test_object, 0, 50.0, 60.0, 7.0, 0, 0, 0, 1, -1',
        'end'
      ].join('\n')
    };

    const mockReader = (p: string) => mockFiles[p] || mockFiles[p.toUpperCase()] || null;
    const mockExists = (p: string) => p in mockFiles || p.toUpperCase() in mockFiles;

    const progress: number[] = [];
    const summary = await catalog.indexDirectory(
      'C:\\Games\\GTA',
      mockReader,
      mockExists,
      undefined,
      (update) => progress.push(update.percent)
    );

    expect(progress[0]).toBe(0);
    expect(progress).toContain(50);
    expect(progress[progress.length - 1]).toBe(96);
    expect(summary.totalModels).toBe(5); // Includes supplemental SA-MP object 19000
    expect(summary.duplicatesFound).toBe(1); // 1400 duplicate in sampleIDEFixture
    expect(summary.totalIplInstances).toBe(2);
    expect(catalog.getWorldInstances()[0].modelName).toBe('trashcan01');

    // Search by Model ID
    const searchById = catalog.search('1337');
    expect(searchById.total).toBe(1);
    expect(searchById.models[0].modelName).toBe('trashcan01');

    // Search by Name
    const searchByName = catalog.search('billboard');
    expect(searchByName.total).toBe(1);
    expect(searchByName.models[0].modelId).toBe(18631);

    // Search by TXD
    const searchByTxd = catalog.search('trash_txd');
    expect(searchByTxd.total).toBe(1);

    const sampObject = catalog.search('samp_test_object');
    expect(sampObject.total).toBe(1);
    expect(sampObject.models[0].modelId).toBe(19000);
  });
});
