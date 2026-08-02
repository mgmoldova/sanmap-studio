import { useEditorStore } from '../store/useEditorStore';
import { useProjectStore } from '../store/useProjectStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { viewportCameraController } from './viewport-camera-controller';

export type ConsoleResultType = 'info' | 'warn' | 'error' | 'success';

export interface ConsoleCommandResult {
  message: string;
  type?: ConsoleResultType;
  clear?: boolean;
}

const HELP_TEXT = [
  'Camera: tp <x> <y> <z> [lookX lookY lookZ], lookat <x> <y> <z>, where, camreset',
  'Scene: spawn <modelId> [x y z], move <x> <y> <z>, select <uuid|modelId>, objects [limit]',
  'Viewport: focus, world <on|off|toggle>, shadows <on|off|toggle|status>, radius <meters>, gizmo <move|rotate|transform>, slots <on|off|toggle>',
  'Project: undo, redo, save, model <id>, clear, help'
].join('\n');

function tokenize(input: string): string[] {
  return (
    input.match(/"[^"]*"|'[^']*'|\S+/g)?.map((token) => {
      const quoted =
        (token.startsWith('"') && token.endsWith('"')) ||
        (token.startsWith("'") && token.endsWith("'"));
      return quoted ? token.slice(1, -1) : token;
    }) ?? []
  );
}

function readNumber(value: string | undefined, label: string): number {
  const parsed = Number(value);
  if (value === undefined || !Number.isFinite(parsed)) {
    throw new Error(label + ' must be a finite number');
  }
  return parsed;
}

function readVector(args: string[], offset = 0): { x: number; y: number; z: number } {
  return {
    x: readNumber(args[offset], 'X'),
    y: readNumber(args[offset + 1], 'Y'),
    z: readNumber(args[offset + 2], 'Z')
  };
}

function vectorText(vector: { x: number; y: number; z: number }): string {
  return vector.x + ', ' + vector.y + ', ' + vector.z;
}

function stateToggle(
  requested: string | undefined,
  current: boolean,
  toggle: () => void,
  label: string
): ConsoleCommandResult {
  const mode = (requested ?? 'toggle').toLowerCase();
  if (!['on', 'off', 'toggle'].includes(mode)) {
    throw new Error('Usage: ' + label.toLowerCase() + ' <on|off|toggle>');
  }

  const desired = mode === 'toggle' ? !current : mode === 'on';
  if (desired !== current) toggle();
  return { message: label + ' ' + (desired ? 'enabled' : 'disabled'), type: 'success' };
}

export async function executeConsoleCommand(input: string): Promise<ConsoleCommandResult[]> {
  const tokens = tokenize(input.trim());
  if (tokens.length === 0) return [];

  const command = tokens[0].toLowerCase();
  const args = tokens.slice(1);
  const projectStore = useProjectStore.getState();
  const editorStore = useEditorStore.getState();

  try {
    switch (command) {
      case 'help':
      case '?':
        return [{ message: HELP_TEXT }];

      case 'clear':
      case 'cls':
        return [{ message: '', clear: true }];

      case 'tp':
      case 'teleport': {
        if (args.length !== 3 && args.length !== 6) {
          throw new Error('Usage: tp <x> <y> <z> [lookX lookY lookZ]');
        }
        const position = readVector(args);
        const target = args.length === 6 ? readVector(args, 3) : undefined;
        const pose = viewportCameraController.teleport(position.x, position.y, position.z, target);
        return [
          {
            message:
              'Camera teleported to ' +
              vectorText(pose.position) +
              '; looking at ' +
              vectorText(pose.target),
            type: 'success'
          }
        ];
      }

      case 'lookat': {
        if (args.length !== 3) throw new Error('Usage: lookat <x> <y> <z>');
        const target = readVector(args);
        const pose = viewportCameraController.lookAt(target.x, target.y, target.z);
        return [{ message: 'Camera target: ' + vectorText(pose.target), type: 'success' }];
      }

      case 'where':
      case 'campos': {
        const pose = viewportCameraController.getPose();
        return [
          {
            message:
              'Camera: ' +
              vectorText(pose.position) +
              '\nTarget: ' +
              vectorText(pose.target) +
              ' (GTA X, Y, Z)'
          }
        ];
      }

      case 'camreset': {
        const pose = viewportCameraController.reset();
        return [{ message: 'Camera reset to ' + vectorText(pose.position), type: 'success' }];
      }

      case 'focus':
        if (!projectStore.selectedObjectId) {
          throw new Error('No object is selected');
        }
        editorStore.triggerFocus();
        return [{ message: 'Focused selected object', type: 'success' }];

      case 'spawn': {
        if (args.length !== 1 && args.length !== 4) {
          throw new Error('Usage: spawn <modelId> [x y z]');
        }
        const modelId = Math.trunc(readNumber(args[0], 'Model ID'));
        if (modelId <= 0) throw new Error('Model ID must be greater than zero');

        projectStore.addObject('gta_model', modelId);
        const selectedId = useProjectStore.getState().selectedObjectId;
        if (selectedId && args.length === 4) {
          const position = readVector(args, 1);
          useProjectStore.getState().updateObjectTransform(selectedId, position);
        }

        return [
          {
            message:
              'Spawned model ' +
              modelId +
              (args.length === 4 ? ' at ' + args.slice(1).join(', ') : ''),
            type: 'success'
          }
        ];
      }

      case 'move': {
        if (args.length !== 3) throw new Error('Usage: move <x> <y> <z>');
        if (!projectStore.selectedObjectId) throw new Error('No object is selected');
        const position = readVector(args);
        projectStore.updateObjectTransform(projectStore.selectedObjectId, position);
        return [
          {
            message: 'Moved selected object to ' + vectorText(position),
            type: 'success'
          }
        ];
      }

      case 'select': {
        const selector = args[0];
        if (!selector) throw new Error('Usage: select <uuid|modelId>');

        const numericId = Number(selector);
        const object = projectStore.project.objects.find(
          (candidate) =>
            candidate.uuid === selector ||
            candidate.uuid.startsWith(selector) ||
            (Number.isFinite(numericId) && candidate.modelId === numericId)
        );
        if (!object) throw new Error('Object not found: ' + selector);

        projectStore.setSelectedObject(object.uuid);
        return [
          {
            message: 'Selected ' + object.name + ' (' + object.uuid + ')',
            type: 'success'
          }
        ];
      }

      case 'objects': {
        const limit = args[0]
          ? Math.max(1, Math.min(50, Math.trunc(readNumber(args[0], 'Limit'))))
          : 10;
        const objects = projectStore.project.objects.slice(0, limit);
        const lines = objects.map(
          (object) =>
            object.uuid +
            '  model=' +
            object.modelId +
            '  pos=' +
            vectorText(object.position) +
            '  ' +
            object.name
        );
        return [
          {
            message:
              (lines.length > 0 ? lines.join('\n') : 'Scene has no objects') +
              (projectStore.project.objects.length > limit
                ? '\nShowing ' + limit + ' of ' + projectStore.project.objects.length
                : '')
          }
        ];
      }

      case 'world':
        return [
          stateToggle(
            args[0],
            editorStore.showWorldBackground,
            editorStore.toggleWorldBackground,
            'World map'
          )
        ];

      case 'shadow':
      case 'shadows': {
        const mode = (args[0] ?? 'status').toLowerCase();
        if (!['on', 'off', 'toggle', 'status'].includes(mode)) {
          throw new Error('Usage: shadows <on|off|toggle|status>');
        }

        const current = useSettingsStore.getState().settings.viewportShadowsEnabled ?? true;
        if (mode === 'status') {
          return [
            {
              message: 'Viewport shadows are ' + (current ? 'enabled' : 'disabled')
            }
          ];
        }

        const desired = mode === 'toggle' ? !current : mode === 'on';
        useSettingsStore.setState((state) => ({
          settings: {
            ...state.settings,
            viewportShadowsEnabled: desired
          }
        }));
        if (typeof window !== 'undefined' && window.sanMapApi) {
          void useSettingsStore.getState().updateSettings({ viewportShadowsEnabled: desired });
        }

        return [
          {
            message: 'Viewport shadows ' + (desired ? 'enabled' : 'disabled'),
            type: 'success'
          }
        ];
      }

      case 'slots':
        return [
          stateToggle(
            args[0],
            editorStore.debugMaterialSlots,
            editorStore.toggleDebugMaterialSlots,
            'Material slot debug'
          )
        ];

      case 'radius': {
        if (args.length !== 1) throw new Error('Usage: radius <meters>');
        const radius = Math.max(50, Math.min(10000, readNumber(args[0], 'Radius')));
        editorStore.setWorldStreamRadius(radius);
        return [{ message: 'World stream radius set to ' + radius + 'm', type: 'success' }];
      }

      case 'gizmo': {
        const mode = args[0]?.toLowerCase();
        const normalized =
          mode === 'move' ? 'translate' : mode === 'transform' ? 'duplicate' : mode;
        if (!normalized || !['translate', 'rotate', 'duplicate'].includes(normalized)) {
          throw new Error('Usage: gizmo <move|rotate|transform>');
        }
        editorStore.setGizmoMode(normalized as 'translate' | 'rotate' | 'duplicate');
        return [{ message: 'Gizmo mode: ' + normalized, type: 'success' }];
      }

      case 'undo':
        projectStore.undo();
        return [{ message: 'Undo complete', type: 'success' }];

      case 'redo':
        projectStore.redo();
        return [{ message: 'Redo complete', type: 'success' }];

      case 'save': {
        const result = await projectStore.saveProject(false);
        return [
          {
            message: result.success ? 'Project saved' : 'Project save failed',
            type: result.success ? 'success' : 'error'
          }
        ];
      }

      case 'model': {
        if (args.length !== 1) throw new Error('Usage: model <id>');
        const modelId = Math.trunc(readNumber(args[0], 'Model ID'));
        const model = await window.sanMapApi.invoke('gta:getModel', { modelId });
        if (!model) throw new Error('Model ID ' + modelId + ' was not found');
        return [
          {
            message:
              model.modelId +
              '  ' +
              model.modelName +
              '  TXD=' +
              model.txdName +
              '  DFF=' +
              (model.resources?.dffFound ? 'yes' : 'no') +
              '  TXD=' +
              (model.resources?.txdFound ? 'yes' : 'no')
          }
        ];
      }

      default:
        return [
          {
            message: 'Unknown command "' + command + '". Type help for available commands.',
            type: 'error'
          }
        ];
    }
  } catch (error) {
    return [
      {
        message: error instanceof Error ? error.message : String(error),
        type: 'error'
      }
    ];
  }
}
