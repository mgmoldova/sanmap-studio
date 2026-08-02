# SanMap Studio — Архитектурная документация

## 1. Введение и цели проекта

**SanMap Studio** — автономный визуальный 3D-редактор карт и ретекстуринга объектов для GTA San Andreas и SA-MP, разрабатываемый для платформы Windows.

### Ключевые требования:
* **Автономность**: программа работает на базе файлов установленной GTA SA (файлы `.img`, `.txd`, `.dff`, `.ide`, `.ipl`) без вызова процессов GTA San Andreas, SA-MP, MTA или Texture Studio.
* **Высокая производительность**: быстрая индексация архивов `gta3.img`, кэширование декодированных 3D-моделей и текстур.
* **Масштабируемая монорепозиторная архитектура**: чёткое разделение бизнес-логики чтения ресурсов, представления карты SA-MP, 3D-рендерера и UI.
* **Безопасность и надежность**: строгая изоляция процессов Electron (Context Isolation, Sandbox), типизированный IPC без прямого доступа к Node.js из рендерера.

---

## 2. Общая архитектура системы

Приложение строится по схеме **Electron Multi-Process Architecture** с разделением на Модули (пакеты):

```mermaid
flowchart TB
    subgraph MainProcess ["Electron Main Process (Node.js Environment)"]
        AppLifecycle["App Lifecycle Manager"]
        WindowMgr["BrowserWindow Manager"]
        AssetService["Asset Service (IMG, DFF, TXD File Stream)"]
        ProjectService["Project I/O Service (JSON / File Dialogs)"]
        AssetProtocol["Custom Protocol Handler (gta-asset://)"]
    end

    subgraph PreloadBridge ["Preload Script (Context Isolated)"]
        IPCBridge["Typed IPC Bridge (contextBridge.exposeInMainWorld)"]
    end

    subgraph RendererProcess ["Renderer Process (Chromium Environment)"]
        subgraph UI ["React Component Tree"]
            AppUI["App Shell / Toolbar / Layout"]
            InspectorUI["Property & Material Inspector"]
            HierarchyUI["Object Tree & Grouping"]
            MaterialTextUI["Material Text Editor"]
        end

        subgraph StateStore ["Zustand Store Layer"]
            ProjectState["Project State Store"]
            SelectionState["Selection & History (Undo/Redo) Store"]
            AssetCatalogState["Asset Index Store"]
        end

        subgraph ThreeScene ["3D Engine Layer (Three.js)"]
            ViewportCanvas["WebGL Canvas"]
            SceneManager["Three.js Scene Manager"]
            GizmoController["TransformControls (Move/Rotate)"]
            MaterialReplacer["Material & Texture Applicator"]
        end
    end

    MainProcess <-->|"Typed IPC / IPC Channels"| PreloadBridge
    PreloadBridge <-->|"window.sanMapApi"| RendererProcess
    AssetProtocol -.->"Binary Texture/Mesh Streams"| ThreeScene
```

---

## 3. Проектирование пакетов (Packages)

Приложение структурировано в виде монорепозитория (`pnpm-workspaces` или модульная структура):

```
packages/
├── shared/           # Общие типы, DTO, IPC контракты, математика
├── gta-assets/       # Парсеры DFF, TXD, IMG, IDE, IPL + менеджер кеша
├── samp-map/         # Доменная модель карты, парсер/генератор Pawn-кода
└── renderer/         # UI на React, Three.js 3D-сцена, Zustand сторы
```

### 3.1. Пакет `@sanmap/shared`
**Ответственность**: Содержит структуры данных, используемые на всех уровнях приложения.
* Идентификация типов объектов, позиций (`Vector3D`, `Euler3D`).
* Описание структуры `SanMapProject`, `MapObject`, `MaterialOverride`, `MaterialTextOverride`.
* IPC сигнатуры (Channel map, payloads, error handling).
* Цветовые утилиты (ARGB uint32 <-> Hex <-> RGB/Alpha).

### 3.2. Пакет `@sanmap/gta-assets`
**Ответственность**: Чтение и обработка ресурсов оригинальной GTA San Andreas.
* **IMG Reader**: Чтение архивов `gta3.img` / `samp.img`, создание глобальной карты оффсетов и размеров файлов по именам.
* **IDE / IPL Parser**: Чтение файлов определений объектов (`.ide`) и их размещений (`.ipl`), построение каталога `modelId -> dffName / txdName / drawDistance / flags`.
* **DFF Parser & Geometry Builder**: Распаковка баундинг-боксов, вершин, нормалей, UV-координат и фейсов RenderWare DFF в `Three.BufferGeometry`.
* **TXD Parser & Texture Extractor**: Декодирование текстур RenderWare TXD (включая сжатия DXT1, DXT3, DXT5, PAL8, RGB565/RGBA8888) в сырые пиксельные буферы/PNG/Canvas ImageBitmap.
* **Asset Cache**: Управление оперативными кешами геометрий и текстур.

### 3.3. Пакет `@sanmap/samp-map`
**Ответственность**: Бизнес-логика объектов SA-MP и интеграция с Pawn.
* **Domain Model**: Хранение дерева объектов карты, их иерархии, свойств генерации (`CreateDynamicObject`, `CreateObject`).
* **Pawn Code Generator**: Трансляция состояния объектов и их материалов в валидный Pawn-скрипт с поддержкой `SetDynamicObjectMaterial` и `SetDynamicObjectMaterialText`.
* **Pawn Code Lexer / Parser**: Разбор Pawn-кода для импорта существующей карты SA-MP в SanMap Studio.

### 3.4. Пакет `@sanmap/renderer`
**Ответственность**: Визуальный интерфейс пользовательского взаимодействия и 3D-сцена.
* UI компоненты (React, TailwindCSS/Vanilla CSS).
* 3D Вьюпорт (Three.js WebGLRenderer, PerspectiveCamera, OrbitControls, TransformControls).
* Zustand сторы для реактивного синхронного обновления UI и 3D сцены.

---

## 4. Разграничение Electron Main, Preload и Renderer

| Функционал / Сфера | Electron Main | Preload Script | Renderer Process |
| :--- | :---: | :---: | :---: |
| **Доступ к файловой системе (GTA SA dir, JSON проекты)** | **Да** | Нет | Нет |
| **Чтение бинарных файлов (DFF, TXD, IMG)** | **Да** | Нет | Нет |
| **Окна приложений, системные диалоги Выбора Файлов** | **Да** | Нет | Нет |
| **Создание моста связи (`contextBridge`)** | Нет | **Да** | Нет |
| **3D Рендеринг (WebGL / Three.js)** | Нет | Нет | **Да** |
| **Пользовательский UI (React, Zustand)** | Нет | Нет | **Да** |
| **Undo / Redo стек действий** | Нет | Нет | **Да** |
| **Генерация и подсветка Pawn-кода** | Допустимо (в shared) | Нет | **Да** |

---

## 5. Безопасный типизированный IPC protocol

Для обеспечения Context Isolation в `webPreferences`:
```ts
// electron/main.ts
webPreferences: {
  preload: path.join(__dirname, 'preload.js'),
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true
}
```

### 5.1. IPC Контракт (`shared/ipc.ts`)

```ts
export interface GTAFolderInfo {
  path: string;
  isValid: boolean;
  hasGta3Img: boolean;
  missingFiles: string[];
}

export interface AssetSearchQuery {
  searchQuery?: string;
  category?: string;
  limit?: number;
  offset?: number;
}

export interface ModelMetadata {
  modelId: number;
  dffName: string;
  txdName: string;
  drawDistance: number;
}

export interface IPCChannelMap {
  'gta:selectFolder': {
    request: void;
    response: GTAFolderInfo | null;
  };
  'gta:validateFolder': {
    request: { folderPath: string };
    response: GTAFolderInfo;
  };
  'gta:indexAssets': {
    request: { folderPath: string };
    response: { totalModels: number; totalTextures: number };
  };
  'gta:getModelMetadata': {
    request: { modelId: number };
    response: ModelMetadata | null;
  };
  'project:save': {
    request: { filePath?: string; projectData: string };
    response: { success: boolean; filePath: string; error?: string };
  };
  'project:open': {
    request: void;
    response: { projectData: string; filePath: string } | null;
  };
}
```

### 5.2. Preload API (`preload.ts`)

```ts
import { contextBridge, ipcRenderer } from 'electron';

const sanMapApi = {
  invoke: <K extends keyof IPCChannelMap>(
    channel: K,
    payload: IPCChannelMap[K]['request']
  ): Promise<IPCChannelMap[K]['response']> => {
    return ipcRenderer.invoke(channel, payload);
  },
  onEvent: (channel: string, listener: (...args: any[]) => void) => {
    const subscription = (_event: any, ...args: any[]) => listener(...args);
    ipcRenderer.on(channel, subscription);
    return () => ipcRenderer.removeListener(channel, subscription);
  }
};

contextBridge.exposeInMainWorld('sanMapApi', sanMapApi);

export type SanMapAPI = typeof sanMapApi;
```

---

## 6. Модель данных проекта (Project Data Model)

Проект сохраняется в формате JSON (совместимым со спецификациями SanMap Studio).

```ts
export interface Vector3D {
  x: number;
  y: number;
  z: number;
}

export interface Euler3D {
  rx: number; // В градусах San Andreas (-180..180)
  ry: number;
  rz: number;
}

export interface MaterialOverride {
  slot: number; // 0 - 15
  modelId?: number; // ИД модели-источника TXD
  txdName: string; // Имя TXD архива
  textureName: string; // Имя текстуры внутри TXD
  color: number; // ARGB Hex (0xFFFFFFFF)
}

export interface MaterialTextOverride {
  slot: number; // 0 - 15
  text: string;
  materialSize: number; // e.g. 32 (256x128), 60 (512x256)
  fontFace: string; // "Arial", "Impact", etc.
  fontSize: number; // 24
  bold: boolean;
  fontColor: number; // ARGB Hex
  backColor: number; // ARGB Hex
  textAlignment: number; // 0: left, 1: center, 2: right
}

export interface MapObject {
  id: string; // UUID v4
  modelId: number;
  name?: string;
  position: Vector3D;
  rotation: Euler3D;
  scale?: Vector3D; // Опционально для не дефолтного масштаба
  comment?: string;

  // Параметры SA-MP Streamer
  streamDistance: number; // По умолчанию 300.0
  drawDistance: number; // По умолчанию 300.0
  areaId?: number;
  priority?: number;

  // Ретекстуринг
  materials: Record<number, MaterialOverride>;
  materialTexts: Record<number, MaterialTextOverride>;
}

export interface ObjectGroup {
  id: string;
  name: string;
  objectIds: string[];
}

export interface ProjectSettings {
  gtaPath: string;
  defaultStreamDistance: number;
  defaultDrawDistance: number;
  pawnExportFormat: 'CreateDynamicObject' | 'CreateObject';
}

export interface SanMapProject {
  meta: {
    formatVersion: '1.0';
    appName: 'SanMap Studio';
    created: string; // ISO date string
    updated: string;
    author?: string;
  };
  settings: ProjectSettings;
  objects: Record<string, MapObject>;
  groups: ObjectGroup[];
  selection: string[];
}
```

---

## 7. Стратегия Undo / Redo (Отмена и Повтор)

Для обеспечения непрерывной и отзывчивой работы 3D-редактора применяется **Command Pattern** с интеграцией в Zustand.

### Принцип работы:
1. Каждое измеряемое изменение состояния карты оборачивается в объект Команды (`Command`).
2. Команда содержит два метода: `execute()` и `undo()`.
3. Для операций манипулирования позицией/вращением в 3D через TransformControls (перетаскивание гизмо) применяется **Coalescing Engine (Объединение непрерывных транзакций)**:
   * При `mouse-down` на гизмо запоминается начальное состояние (`snapshotBefore`).
   * Во время перемещения мыши 3D-объект мгновенно обновляется без заполнения стека отмены.
   * При `mouse-up` фиксируется финальное состояние (`snapshotAfter`), и в стек отмены помещается одна агрегированная команда `BatchTransformCommand`.

### Структура истории:
```ts
export interface HistoryCommand {
  id: string;
  description: string;
  execute: () => void;
  undo: () => void;
}

export interface HistoryState {
  past: HistoryCommand[];
  future: HistoryCommand[];
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;
  pushCommand: (cmd: HistoryCommand) => void;
}
```

---

## 8. Кэширование DFF, TXD и текстур

Процесс парсинга GTA SA ресурсов ресурсоемок. Применяется 3-уровневая стратегия кеширования:

```
[ GTA SA Disk Files (.img / .txd / .dff) ]
                  │
                  ▼
 [ Level 1: Index File Cache (Main Process) ]
  - Модельный каталог: modelId -> dffName, txdName
  - IMG Оффсеты: fileName -> { archivePath, offset, size }
                  │
                  ▼
 [ Level 2: Custom Asset Protocol (gta-asset://) ]
  - Передача сырых декомпрессированных текстур/мешей без сериализации IPC
                  │
                  ▼
 [ Level 3: Three.js In-Memory Cache (Renderer Process) ]
  - GeometryCache: Map<dffName, Three.BufferGeometry>
  - TextureCache: Map<"txdName:textureName", Three.CanvasTexture>
```

### Детали реализации:
1. **Index Cache (Дисковый кэш индексов)**: При выборе папки GTA SA создается файл индексов `.sanmap/cache.json` в пользовательской папке `AppData`. Это избавляет от повторного полного сканирования `.ide`/`.ipl`/`.img` при каждом запуске.
2. **LRU Cache (Ограничение памяти)**: Кеш Three.js текстур и геометрий имеет верхний лимит (например, 500 МБ или 1000 элементов). При превышении лимита неиспользуемые в текущей сцене меши диспозятся (`geometry.dispose()`, `texture.dispose()`).
3. **Custom Protocol (`gta-asset://`)**: Для эффективной передачи запрашиваемых текстур в рендерер Electron Main регистрирует протокол:
   `gta-asset://texture/{txdName}/{textureName}.png`
   Renderer передаёт этот URL прямо в Three.js `TextureLoader`, исключая накладные расходы передачи массивных строк/байт через IPC `invoke`.

---

## 9. Выбранные библиотеки и стек

* **Среда выполнения**: Electron 31+
* **Фронтенд каркас**: React 18 / 19, TypeScript 5.5+
* **Сборка**: Vite, electron-vite (для быстрого HMR в Main и Renderer)
* **3D Графика**: Three.js, `@react-three/fiber` (или чистый Three.js менеджер в canvas для прямого контроля производительности), `@react-three/drei` (TransformControls, Gizmo)
* **Управление состоянием**: Zustand
* **Тестирование**: Vitest
* **Сборка инсталляторов**: electron-builder (Windows NSIS / Portable)

---

## 10. Риски и их минимизация

1. **Нестандартные форматы RenderWare DFF/TXD**:
   * *Риск*: Различия в версиях RenderWare 3.6 (GTA SA), специфические флаги сжатия (DXT1/3/5, 8-bit palette).
   * *Решение*: Модульное написание парсера в `@sanmap/gta-assets` с покрытием юнит-тестами Vitest на бинарных сэмплах.
2. **Производительность при загрузке тяжелых сцен (тысячи объектов)**:
   * *Риск*: Падение FPS при отображении большого количества Three.js объектов.
   * *Решение*: Использование `InstancedMesh` для повторно используемых modelId, frustum culling, оптимизированные LOD.
3. **Неверные координаты вращения Pawn (SA Euler Angles)**:
   * *Риск*: Несовпадение углов вращения в Three.js (Quaternion/Euler Order YXZ) и SA-MP (`CreateDynamicObject(modelid, x, y, z, rx, ry, rz)`).
   * *Решение*: Создание строго протестированной математической библиотеки конвертации углов в `@sanmap/shared`.
