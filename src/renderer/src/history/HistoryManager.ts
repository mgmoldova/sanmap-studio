import { Command } from './Command';

export class HistoryManager {
  private pastStack: Command[] = [];
  private futureStack: Command[] = [];
  private isBatching = false;

  public get canUndo(): boolean {
    return this.pastStack.length > 0;
  }

  public get canRedo(): boolean {
    return this.futureStack.length > 0;
  }

  public get past(): readonly Command[] {
    return this.pastStack;
  }

  public get future(): readonly Command[] {
    return this.futureStack;
  }

  public startBatch(): void {
    this.isBatching = true;
  }

  public endBatch(): void {
    this.isBatching = false;
  }

  public execute(command: Command): void {
    command.execute();

    // Check if command should coalesce with previous command (e.g. continuous dragging)
    if (this.pastStack.length > 0) {
      const lastCmd = this.pastStack[this.pastStack.length - 1];
      if (this.isBatching && lastCmd.mergeWith && lastCmd.mergeWith(command)) {
        // Successfully merged into last command
        return;
      }
    }

    this.pastStack.push(command);
    // CLEAR REDO HISTORY ON NEW ACTION
    this.futureStack = [];
  }

  public undo(): boolean {
    if (!this.canUndo) return false;
    const command = this.pastStack.pop()!;
    command.undo();
    this.futureStack.push(command);
    return true;
  }

  public redo(): boolean {
    if (!this.canRedo) return false;
    const command = this.futureStack.pop()!;
    command.execute();
    this.pastStack.push(command);
    return true;
  }

  public clear(): void {
    this.pastStack = [];
    this.futureStack = [];
    this.isBatching = false;
  }
}
