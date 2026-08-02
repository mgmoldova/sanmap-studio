import {
  MapObjectData,
  ObjectGroupData,
  ObjectMaterialOverride,
  ObjectMaterialText,
  RemovedBuildingData,
  Vector3Data
} from '@sanmap/shared';

export interface Command {
  description: string;
  execute(): void;
  undo(): void;
  mergeWith?(nextCommand: Command): boolean;
}

export interface ObjectTransformSnapshot {
  position: Vector3Data;
  rotation: Vector3Data;
  scale: Vector3Data;
}

export class CreateObjectCommand implements Command {
  public description: string;
  constructor(
    private objectData: MapObjectData,
    private addObjectFn: (obj: MapObjectData) => void,
    private removeObjectFn: (uuid: string) => void
  ) {
    this.description = `Create Object "${objectData.name}"`;
  }

  execute(): void {
    this.addObjectFn(this.objectData);
  }

  undo(): void {
    this.removeObjectFn(this.objectData.uuid);
  }
}

export class DeleteObjectCommand implements Command {
  public description: string;
  constructor(
    private objectData: MapObjectData,
    private addObjectFn: (obj: MapObjectData) => void,
    private removeObjectFn: (uuid: string) => void
  ) {
    this.description = `Delete Object "${objectData.name}"`;
  }

  execute(): void {
    this.removeObjectFn(this.objectData.uuid);
  }

  undo(): void {
    this.addObjectFn(this.objectData);
  }
}

export class CreateRemovedBuildingCommand implements Command {
  public description: string;
  constructor(
    private removal: RemovedBuildingData,
    private addFn: (removal: RemovedBuildingData) => void,
    private removeFn: (uuid: string) => void
  ) {
    this.description = `Remove GTA building ${removal.modelId}`;
  }

  execute(): void {
    this.addFn(this.removal);
  }

  undo(): void {
    this.removeFn(this.removal.uuid);
  }
}

export class DeleteRemovedBuildingCommand implements Command {
  public description: string;
  constructor(
    private removal: RemovedBuildingData,
    private addFn: (removal: RemovedBuildingData) => void,
    private removeFn: (uuid: string) => void
  ) {
    this.description = `Restore GTA building ${removal.modelId}`;
  }

  execute(): void {
    this.removeFn(this.removal.uuid);
  }

  undo(): void {
    this.addFn(this.removal);
  }
}

export class DuplicateObjectCommand implements Command {
  public description: string;
  constructor(
    private originalObjectData: MapObjectData,
    private duplicatedObjectData: MapObjectData,
    private addObjectFn: (obj: MapObjectData) => void,
    private removeObjectFn: (uuid: string) => void
  ) {
    this.description = `Duplicate Object "${originalObjectData.name}"`;
  }

  execute(): void {
    this.addObjectFn(this.duplicatedObjectData);
  }

  undo(): void {
    this.removeObjectFn(this.duplicatedObjectData.uuid);
  }
}

export class DuplicateObjectsCommand implements Command {
  public description: string;

  constructor(
    private originalObjectData: MapObjectData[],
    private duplicatedObjectData: MapObjectData[],
    private addObjectsFn: (objects: MapObjectData[]) => void,
    private removeObjectsFn: (uuids: string[]) => void
  ) {
    this.description = `Duplicate ${duplicatedObjectData.length} Objects`;
  }

  execute(): void {
    this.addObjectsFn(this.duplicatedObjectData);
  }

  undo(): void {
    this.removeObjectsFn(this.duplicatedObjectData.map((object) => object.uuid));
  }
}

export class RenameObjectCommand implements Command {
  public description: string;
  constructor(
    private uuid: string,
    private oldName: string,
    private newName: string,
    private updateNameFn: (uuid: string, name: string) => void
  ) {
    this.description = `Rename Object "${oldName}" to "${newName}"`;
  }

  execute(): void {
    this.updateNameFn(this.uuid, this.newName);
  }

  undo(): void {
    this.updateNameFn(this.uuid, this.oldName);
  }
}

export class TransformObjectCommand implements Command {
  public description: string;
  constructor(
    private uuid: string,
    private oldPos: Vector3Data,
    private newPos: Vector3Data,
    private oldRot: Vector3Data,
    private newRot: Vector3Data,
    private oldScale: Vector3Data,
    private newScale: Vector3Data,
    private applyTransformFn: (
      uuid: string,
      pos: Vector3Data,
      rot: Vector3Data,
      scale: Vector3Data
    ) => void
  ) {
    this.description = `Transform Object ${uuid}`;
  }

  execute(): void {
    this.applyTransformFn(this.uuid, this.newPos, this.newRot, this.newScale);
  }

  undo(): void {
    this.applyTransformFn(this.uuid, this.oldPos, this.oldRot, this.oldScale);
  }

  mergeWith(nextCommand: Command): boolean {
    if (nextCommand instanceof TransformObjectCommand && nextCommand.uuid === this.uuid) {
      this.newPos = nextCommand.newPos;
      this.newRot = nextCommand.newRot;
      this.newScale = nextCommand.newScale;
      return true;
    }
    return false;
  }
}

export class TransformObjectsCommand implements Command {
  public description: string;
  private readonly objectIds: string[];

  constructor(
    private oldTransforms: Record<string, ObjectTransformSnapshot>,
    private newTransforms: Record<string, ObjectTransformSnapshot>,
    private applyTransformsFn: (transforms: Record<string, ObjectTransformSnapshot>) => void
  ) {
    this.objectIds = Object.keys(oldTransforms).sort();
    this.description = `Transform ${this.objectIds.length} Objects`;
  }

  execute(): void {
    this.applyTransformsFn(this.newTransforms);
  }

  undo(): void {
    this.applyTransformsFn(this.oldTransforms);
  }

  mergeWith(nextCommand: Command): boolean {
    if (!(nextCommand instanceof TransformObjectsCommand)) return false;
    if (
      nextCommand.objectIds.length !== this.objectIds.length ||
      nextCommand.objectIds.some((id, index) => id !== this.objectIds[index])
    ) {
      return false;
    }

    this.newTransforms = nextCommand.newTransforms;
    return true;
  }
}

export class ToggleVisibilityCommand implements Command {
  public description: string;
  constructor(
    private uuid: string,
    private oldVisible: boolean,
    private newVisible: boolean,
    private setVisibilityFn: (uuid: string, visible: boolean) => void
  ) {
    this.description = `Toggle Visibility of Object ${uuid}`;
  }

  execute(): void {
    this.setVisibilityFn(this.uuid, this.newVisible);
  }

  undo(): void {
    this.setVisibilityFn(this.uuid, this.oldVisible);
  }
}

export class ToggleLockCommand implements Command {
  public description: string;
  constructor(
    private uuid: string,
    private oldLocked: boolean,
    private newLocked: boolean,
    private setLockFn: (uuid: string, locked: boolean) => void
  ) {
    this.description = `Toggle Lock of Object ${uuid}`;
  }

  execute(): void {
    this.setLockFn(this.uuid, this.newLocked);
  }

  undo(): void {
    this.setLockFn(this.uuid, this.oldLocked);
  }
}

export class ApplyMaterialOverrideCommand implements Command {
  public description: string;
  constructor(
    private uuid: string,
    private slot: number,
    private oldOverride: ObjectMaterialOverride | undefined,
    private newOverride: ObjectMaterialOverride,
    private setMaterialFn: (
      uuid: string,
      slot: number,
      override: ObjectMaterialOverride | undefined
    ) => void
  ) {
    this.description = `Apply Material Override on Slot ${slot}`;
  }

  execute(): void {
    this.setMaterialFn(this.uuid, this.slot, this.newOverride);
  }

  undo(): void {
    this.setMaterialFn(this.uuid, this.slot, this.oldOverride);
  }
}

export class RemoveMaterialOverrideCommand implements Command {
  public description: string;
  constructor(
    private uuid: string,
    private slot: number,
    private oldOverride: ObjectMaterialOverride,
    private setMaterialFn: (
      uuid: string,
      slot: number,
      override: ObjectMaterialOverride | undefined
    ) => void
  ) {
    this.description = `Remove Material Override on Slot ${slot}`;
  }

  execute(): void {
    this.setMaterialFn(this.uuid, this.slot, undefined);
  }

  undo(): void {
    this.setMaterialFn(this.uuid, this.slot, this.oldOverride);
  }
}

export class CopyMaterialOverrideCommand implements Command {
  public description: string;
  constructor(
    private uuid: string,
    private sourceSlot: number,
    private targetSlot: number,
    private oldTargetOverride: ObjectMaterialOverride | undefined,
    private sourceOverride: ObjectMaterialOverride,
    private setMaterialFn: (
      uuid: string,
      slot: number,
      override: ObjectMaterialOverride | undefined
    ) => void
  ) {
    this.description = `Copy Material from Slot ${sourceSlot} to Slot ${targetSlot}`;
  }

  execute(): void {
    const targetCopy: ObjectMaterialOverride = {
      ...this.sourceOverride,
      slot: this.targetSlot
    };
    this.setMaterialFn(this.uuid, this.targetSlot, targetCopy);
  }

  undo(): void {
    this.setMaterialFn(this.uuid, this.targetSlot, this.oldTargetOverride);
  }
}

export class ApplyMaterialTextCommand implements Command {
  public description: string;
  constructor(
    private uuid: string,
    private slot: number,
    private oldText: ObjectMaterialText | undefined,
    private newText: ObjectMaterialText,
    private setMaterialTextFn: (
      uuid: string,
      slot: number,
      textObj: ObjectMaterialText | undefined
    ) => void
  ) {
    this.description = `Apply Material Text on Slot ${slot}`;
  }

  execute(): void {
    this.setMaterialTextFn(this.uuid, this.slot, this.newText);
  }

  undo(): void {
    this.setMaterialTextFn(this.uuid, this.slot, this.oldText);
  }
}

export class RemoveMaterialTextCommand implements Command {
  public description: string;
  constructor(
    private uuid: string,
    private slot: number,
    private oldText: ObjectMaterialText,
    private setMaterialTextFn: (
      uuid: string,
      slot: number,
      textObj: ObjectMaterialText | undefined
    ) => void
  ) {
    this.description = `Remove Material Text on Slot ${slot}`;
  }

  execute(): void {
    this.setMaterialTextFn(this.uuid, this.slot, undefined);
  }

  undo(): void {
    this.setMaterialTextFn(this.uuid, this.slot, this.oldText);
  }
}

export class CreateGroupCommand implements Command {
  public description: string;
  constructor(
    private group: ObjectGroupData,
    private previousGroupIds: Record<string, string | null | undefined>,
    private addGroupFn: (group: ObjectGroupData) => void,
    private removeGroupFn: (uuid: string) => void,
    private setGroupIdsFn: (mapping: Record<string, string | null | undefined>) => void
  ) {
    this.description = `Create Group "${group.name}"`;
  }

  execute(): void {
    this.addGroupFn(this.group);
    const newMapping: Record<string, string | null | undefined> = {};
    Object.keys(this.previousGroupIds).forEach((objUuid) => {
      newMapping[objUuid] = this.group.uuid;
    });
    this.setGroupIdsFn(newMapping);
  }

  undo(): void {
    this.setGroupIdsFn(this.previousGroupIds);
    this.removeGroupFn(this.group.uuid);
  }
}

export class DeleteGroupCommand implements Command {
  public description: string;
  constructor(
    private group: ObjectGroupData,
    private previousGroupIds: Record<string, string | null | undefined>,
    private addGroupFn: (group: ObjectGroupData) => void,
    private removeGroupFn: (uuid: string) => void,
    private setGroupIdsFn: (mapping: Record<string, string | null | undefined>) => void
  ) {
    this.description = `Delete Group "${group.name}"`;
  }

  execute(): void {
    const newMapping: Record<string, string | null | undefined> = {};
    Object.keys(this.previousGroupIds).forEach((objUuid) => {
      newMapping[objUuid] = null;
    });
    this.setGroupIdsFn(newMapping);
    this.removeGroupFn(this.group.uuid);
  }

  undo(): void {
    this.addGroupFn(this.group);
    this.setGroupIdsFn(this.previousGroupIds);
  }
}

export class MoveObjectsToGroupCommand implements Command {
  public description: string;
  constructor(
    private previousGroupIds: Record<string, string | null | undefined>,
    private targetGroupId: string | null,
    private setGroupIdsFn: (mapping: Record<string, string | null | undefined>) => void
  ) {
    this.description = targetGroupId ? `Move objects to group` : `Remove objects from group`;
  }

  execute(): void {
    const newMapping: Record<string, string | null | undefined> = {};
    Object.keys(this.previousGroupIds).forEach((objUuid) => {
      newMapping[objUuid] = this.targetGroupId;
    });
    this.setGroupIdsFn(newMapping);
  }

  undo(): void {
    this.setGroupIdsFn(this.previousGroupIds);
  }
}

export class TransformGroupCommand implements Command {
  public description: string;
  constructor(
    private groupId: string,
    private groupName: string,
    private oldPos: Vector3Data,
    private oldRot: Vector3Data,
    private newPos: Vector3Data,
    private newRot: Vector3Data,
    private updateFn: (groupId: string, pos: Vector3Data, rot: Vector3Data) => void
  ) {
    this.description = `Transform Group "${groupName}"`;
  }

  execute(): void {
    this.updateFn(this.groupId, this.newPos, this.newRot);
  }

  undo(): void {
    this.updateFn(this.groupId, this.oldPos, this.oldRot);
  }

  mergeWith(nextCommand: Command): boolean {
    if (nextCommand instanceof TransformGroupCommand && nextCommand.groupId === this.groupId) {
      this.newPos = nextCommand.newPos;
      this.newRot = nextCommand.newRot;
      return true;
    }
    return false;
  }
}
