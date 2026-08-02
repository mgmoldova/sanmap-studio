# SanMap Studio User Guide

This guide covers SanMap Studio v0.1.0 on Windows 10 and 11.

## Install and launch

Choose one file from the [latest release](https://github.com/mgmoldova/sanmap-studio/releases/latest):

- `SanMap.Studio.Setup.0.1.0.exe` installs the application and Start menu shortcuts.
- `SanMap.Studio.0.1.0.exe` runs as a portable application.

The v0.1.0 executables are not code-signed. If Windows SmartScreen appears, verify the file against `SHA256SUMS.txt`, choose **More info**, and run it only when the checksum matches.

## Connect GTA San Andreas

1. Open **Settings** or use the welcome screen.
2. Select the root GTA San Andreas directory.
3. SanMap Studio validates `data/gta.dat` and IMG archives, then builds a local catalog.
4. Wait for indexing to complete before searching models or textures.

The selected path and generated index are stored in the application's Windows user-data directory. SanMap Studio reads the GTA installation but does not modify it.

## Projects

- **New Project** creates an empty `.sanmap` scene.
- **Open Project** loads an existing `.sanmap` file.
- **Save** and **Save As** write the current versioned project format.
- Autosave writes a separate recovery file while a dirty project is open.
- **Import Pawn** creates editable objects from supported Pawn calls.
- **Export Pawn** generates native `CreateObject` or streamer `CreateDynamicObject` code.

## Workspace

- **Scene** lists project objects and groups. Ctrl-click toggles multi-selection.
- **Viewport** displays editable objects and the optional streamed GTA world.
- **Inspector** edits transforms, materials, and material text for the selection.
- **Object Catalog** searches indexed GTA models and supports drag-and-drop placement.
- **Texture Browser** searches real TXD texture names and applies them to material slots.
- **Console** exposes `help`, camera, scene, and project commands.

Clicking an object selects it but never moves the camera. Press `F` when you want to focus the current selection.

## Camera and editing controls

| Shortcut                     | Action                                  |
| ---------------------------- | --------------------------------------- |
| `WASD` or arrows             | Move camera horizontally                |
| `Q` / `E`                    | Move camera down / up                   |
| `Shift`                      | Faster camera movement                  |
| `Alt`                        | Precise camera movement                 |
| `F`                          | Focus the selected object               |
| `Home`                       | Reset camera                            |
| Numpad `1` / `3` / `7` / `0` | Front / right / top / isometric view    |
| `1`                          | Translate gizmo                         |
| `2`                          | Rotate gizmo                            |
| `3`                          | Transform-duplicate gizmo               |
| `L`                          | Toggle local/world gizmo space          |
| `Ctrl+D`                     | Duplicate all selected objects in place |
| `Delete`                     | Delete the current selection            |
| `Ctrl+G`                     | Create a group from the selection       |
| `Ctrl+Shift+G`               | Ungroup                                 |
| `Ctrl+Z`                     | Undo                                    |
| `Ctrl+Y` or `Ctrl+Shift+Z`   | Redo                                    |
| `Ctrl+S` / `Ctrl+Shift+S`    | Save / Save As                          |
| `Ctrl+O` / `Ctrl+N`          | Open / New project                      |

Viewport movement shortcuts are ignored while typing in an input.

## Materials and text

1. Select an editable object.
2. Choose a material slot in the Inspector.
3. Drag a texture from Texture Browser to the slot, or use the eyedropper to sample a viewport material and apply it with a second click.
4. Adjust the ARGB color when needed.
5. Add material text and configure font, size, alignment, text color, background, and SA-MP material size.

Material edits participate in undo/redo and export to `SetDynamicObjectMaterial` or `SetDynamicObjectMaterialText`.

## GTA world preview

World Map is opt-in. It streams indexed IPL instances for visual placement and does not add them to the editable project. Right-click a streamed building and choose **Remove GTA building** to create a persistent `RemoveBuildingForPlayer` record. This action is separate from deleting a project object.

Weak-PC settings can limit world rendering by radius and active-object budget.

## Pawn compatibility

The importer and exporter support native and dynamic object creation, material overrides, material text, and `RemoveBuildingForPlayer`. Coordinates and rotations remain in GTA's native Z-up space in project and Pawn data; conversion occurs only at the Three.js rendering boundary.

Always review generated Pawn code before deploying it to a server.

## Troubleshooting

- **No models or textures:** verify the GTA directory and rebuild the catalog from Settings.
- **A wall looks invisible from one side:** the source DFF likely has reversed one-sided geometry; SanMap Studio deliberately renders normal materials like GTA.
- **Poor world-map performance:** enable the weak-PC limit and lower the radius or active-object budget.
- **Recovery banner appears:** review the autosave recovery project before discarding it.
- **SmartScreen warning:** compare the downloaded EXE with `SHA256SUMS.txt`; v0.1.0 is unsigned.

For reproducible bugs, use the [GitHub bug report form](https://github.com/mgmoldova/sanmap-studio/issues/new/choose).
