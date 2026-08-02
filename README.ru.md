<div align="center">
  <img src="resources/icon.png" width="128" alt="Иконка SanMap Studio">
  <h1>SanMap Studio</h1>
  <p>Визуальный 3D-редактор карт и ретекстуринга для GTA San Andreas и SA-MP.</p>

[![CI](https://github.com/mgmoldova/sanmap-studio/actions/workflows/ci.yml/badge.svg)](https://github.com/mgmoldova/sanmap-studio/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/mgmoldova/sanmap-studio)](https://github.com/mgmoldova/sanmap-studio/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

[Скачать](https://github.com/mgmoldova/sanmap-studio/releases/latest) · [Руководство](USER_GUIDE.md) · [English](README.md)
</div>

SanMap Studio — автономный Windows-редактор для создания карт SA-MP без запуска GTA, SA-MP, MTA или Texture Studio. Приложение читает ресурсы из выбранной пользователем установки GTA San Andreas; игровые файлы не входят ни в репозиторий, ни в дистрибутив.

## Возможности

- Индексация и предпросмотр DFF-моделей и TXD-текстур из GTA IMG-архивов.
- Размещение, выбор, группировка, дублирование и трансформация объектов в Three.js viewport.
- Редактирование слотов материалов, цвета, текстур и параметров `SetDynamicObjectMaterialText`.
- Импорт и экспорт Pawn-кода для native SA-MP и streamer.
- Опциональный просмотр мира GTA через IPL и экспорт `RemoveBuildingForPlayer`.
- Версионированные `.sanmap`-проекты, undo/redo, автосохранение и восстановление после сбоя.

## Скриншоты

![Рабочее пространство SanMap Studio](docs/images/workspace.png)

![Импорт и экспорт Pawn](docs/images/pawn-workflow.png)

## Скачать

Установщик и portable-сборка доступны в [последнем GitHub Release](https://github.com/mgmoldova/sanmap-studio/releases/latest):

- `SanMap.Studio.Setup.0.1.0.exe` — установщик Windows.
- `SanMap.Studio.0.1.0.exe` — portable-приложение.
- `SHA256SUMS.txt` — контрольные суммы обоих файлов.

Бинарники v0.1.0 не подписаны сертификатом. Windows SmartScreen может показать предупреждение «Неизвестный издатель»; перед запуском сверяйте SHA-256.

## Системные требования

- Windows 10 или 11, 64-bit.
- Видеокарта с поддержкой WebGL 2.0 / Direct3D 11.
- Легально приобретённая GTA San Andreas для загрузки моделей, текстур и мира.

SanMap Studio не изменяет выбранную установку GTA.

## Быстрый старт

1. Запустите SanMap Studio и выберите каталог GTA San Andreas с `models/gta3.img` и `data/gta.dat`.
2. Создайте новый проект или импортируйте существующий Pawn-код.
3. Перетащите модели из Object Catalog в viewport.
4. Настройте трансформации и материалы в Inspector.
5. Сохраните `.sanmap`-проект или экспортируйте Pawn-код.

## Основные клавиши

| Клавиши                      | Действие                                         |
| ---------------------------- | ------------------------------------------------ |
| `WASD` / стрелки             | Перемещение камеры                               |
| `Q` / `E`                    | Камера вниз / вверх                              |
| `Shift` / `Alt`              | Быстрое / точное перемещение                     |
| `F`                          | Фокус на выбранном объекте                       |
| `Home`                       | Сброс камеры                                     |
| `1` / `2` / `3`              | Перемещение / вращение / дублирование по размеру |
| `L`                          | Локальная/мировая система gizmo                  |
| `Ctrl+D`                     | Дублировать выбор                                |
| `Delete`                     | Удалить выбор                                    |
| `Ctrl+Z` / `Ctrl+Y`          | Отменить / повторить                             |
| Numpad `1` / `3` / `7` / `0` | Спереди / справа / сверху / изометрия            |

## Разработка

Нужны Node.js 22.13+ и pnpm 11.8.0.

```powershell
git clone https://github.com/mgmoldova/sanmap-studio.git
cd sanmap-studio
corepack enable
pnpm install --frozen-lockfile
pnpm dev
```

Проверки и Windows-сборка:

```powershell
pnpm run agent:check
pnpm test
pnpm run lint
pnpm run typecheck
pnpm run build
pnpm run build:win
```

## Архитектура

- `src/main/` — Electron main process, файловые операции, настройки и typed IPC.
- `src/preload/` — изолированный мост `window.sanMapApi`.
- `src/renderer/` — React-интерфейс и Three.js viewport.
- `packages/shared/` — типы, миграции, схемы и общие утилиты.
- `packages/gta-assets/` — парсеры IMG/DFF/TXD/IDE/IPL и каталоги ресурсов.
- `packages/samp-map/` — lexer, importer и exporter Pawn.

Подробнее: [архитектура](docs/architecture.md), [архитектура для агентов](docs/agent-architecture.md), [roadmap](docs/roadmap.md).

## Участие и безопасность

Перед pull request прочитайте [CONTRIBUTING.md](CONTRIBUTING.md). Уязвимости сообщайте приватно по инструкции из [SECURITY.md](SECURITY.md).

## Правовая информация

SanMap Studio — независимый проект сообщества, не связанный с Rockstar Games, Take-Two Interactive или командой SA-MP. Репозиторий и релизы не содержат моделей, текстур, архивов или других проприетарных материалов GTA San Andreas.

Сторонние лицензии перечислены в [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Исходный код распространяется по [MIT License](LICENSE).
