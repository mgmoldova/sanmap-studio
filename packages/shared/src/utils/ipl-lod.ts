import { IplInstanceData } from '../types/gta-assets';

interface IplSourceInfo {
  family: string;
  isStream: boolean;
}

function getIplSourceInfo(sourceIplPath = ''): IplSourceInfo {
  const fileName = sourceIplPath.split(/[\\/]/).pop()?.toLowerCase() ?? '';
  const stem = fileName.replace(/\.ipl$/i, '');
  const streamMatch = stem.match(/^(.*)_stream\d+$/i);
  return {
    family: streamMatch?.[1] ?? stem,
    isStream: Boolean(streamMatch)
  };
}

export function isExplicitLodModelName(modelName: string): boolean {
  return modelName.toLowerCase().includes('lod');
}

/**
 * Resolves GTA SA LOD references across IPL families. Binary *_streamN.ipl
 * lodIndex values address the INST array in the matching base text IPL, while
 * text IPL lodIndex values address their own INST array.
 */
export function markWorldLodInstances(instances: IplInstanceData[]): IplInstanceData[] {
  const instancesBySource = new Map<string, IplInstanceData[]>();
  const baseInstancesByFamily = new Map<string, IplInstanceData[]>();

  for (const instance of instances) {
    const source = instance.sourceIplPath ?? '';
    const sourceKey = source.toLowerCase();
    const sourceGroup = instancesBySource.get(sourceKey) ?? [];
    sourceGroup.push(instance);
    instancesBySource.set(sourceKey, sourceGroup);
  }

  instancesBySource.forEach((sourceGroup) => {
    const sourceInfo = getIplSourceInfo(sourceGroup[0]?.sourceIplPath);
    if (!sourceInfo.isStream && sourceInfo.family) {
      baseInstancesByFamily.set(sourceInfo.family, sourceGroup);
    }
  });

  const lodTargets = new Set<IplInstanceData>();
  instancesBySource.forEach((sourceGroup) => {
    const sourceInfo = getIplSourceInfo(sourceGroup[0]?.sourceIplPath);
    const targetGroup = sourceInfo.isStream
      ? baseInstancesByFamily.get(sourceInfo.family)
      : sourceGroup;
    if (!targetGroup) return;

    sourceGroup.forEach((instance) => {
      if (instance.lodIndex >= 0 && instance.lodIndex < targetGroup.length) {
        lodTargets.add(targetGroup[instance.lodIndex]);
      }
    });
  });

  return instances.map((instance) => {
    const sourceInfo = getIplSourceInfo(instance.sourceIplPath);
    return {
      ...instance,
      isLod:
        (!sourceInfo.isStream && Boolean(instance.isLod)) ||
        lodTargets.has(instance) ||
        isExplicitLodModelName(instance.modelName)
    };
  });
}
