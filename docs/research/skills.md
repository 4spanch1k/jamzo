# Agent Skills

Проверка проведена 17 декабря 2026 года. Проектные навыки находятся в `.agents/skills`. Исходные глобальные установки не изменялись. В `SOURCE.txt` указаны источник и ревизия новых сторонних навыков. В ссылках Phaser и Game Studio, ведущих к неустановленным соседним материалам, используются закреплённые ссылки на исходный репозиторий.

## Установлено

- [Phaser Skills](https://github.com/phaserjs/skills/tree/85bc9b89dbc6d879ec93c51bfcfe10bb20121b8d), MIT. `phaser4-core`, `scenes`, `tweens`, `particles`, `cameras`, `audio-and-sound` описывают API Phaser 4.3.0. В выбранных папках нет исполняемых скриптов. Версия опубликована как релиз на [сайте Phaser](https://phaser.io/download/release/v4.3.0).
- [OpenAI Game Studio](https://github.com/openai/plugins/tree/b81fd9eb0c96f5cfa06cab4479560bdec4c52592/plugins/game-studio), MIT по манифесту плагина. `phaser-2d-game` и `game-playtest` дают рекомендации по разделению правил и сцены и проверке игрового интерфейса. В выбранных навыках нет скриптов. Плагин целиком и его инструменты не устанавливались.
- [Superpowers](https://github.com/obra/superpowers/tree/522986dabe61efd8bee711a6ffe30df679cf6195), MIT. `test-driven-development` и `verification-before-completion` дополняют правила проекта проверкой поведения и подтверждением результатов. В выбранных папках нет скриптов.

## Решения по остальным источникам

| Источник | Решение |
| --- | --- |
| [OpenAI Skills](https://github.com/openai/skills/tree/49f948faa9258a0c61caceaf225e179651397431) | Лицензии указаны в папках навыков. `security-best-practices` уже есть в глобальной установке. Для `playwright-interactive` требуется отсутствующий `js_repl`; для проекта предусмотрены обычные тесты Playwright. Повторно не устанавливался. |
| [Vercel Skills](https://github.com/vercel-labs/skills/tree/97dc068369c333513f644050f39315cb745d73d4) | MIT. Репозиторий содержит CLI и автоматизации Vercel, не набор игровых навыков. Дополнительная установка не нужна. |
| [Phaser Game Agent](https://github.com/phaserjs/phaser-game-agent/tree/134b23b89397ea4cf156052e224ca11158e2cfc5) | MIT. Требует отдельного облачного MCP и учётной записи Phaser. Локальный Phaser Skills подходит без этого сервиса. |
| [Awesome Gamedev Agent Skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/tree/70affc740b0922045f13f673e582c9605b3e7069) | Apache-2.0 с NOTICE. Phaser и игровые эффекты пересекаются с официальными навыками и навыками PartyVerse. Другие движки сейчас не используются. |
| [Impeccable](https://github.com/pbakaus/impeccable) | Проектная версия уже установлена из предоставленного пакета с лицензией Apache-2.0. Не заменялась. |
| [Vercel Agent Skills](https://github.com/vercel-labs/agent-skills/tree/18e8440f8e9eebe072fe1617bf19af957e942a97) | MIT по README. React Native, Next.js и развёртывание на Vercel сейчас не входят в стек. Дизайн уже покрыт установленными навыками. |
| [Supabase Agent Skills](https://github.com/supabase/agent-skills/tree/c9be0e931b7930f7d02126d04774d904c381e7d7) | MIT. `supabase-postgres-best-practices` полезен при добавлении схемы БД. На текущем этапе постоянное хранение не реализуется. |
| [Trail of Bits Skills](https://github.com/trailofbits/skills/tree/c8b882174a4a67ef0ff56ea9eb1f02fd62e764e5) | Apache-2.0 в корне. Значительная часть навыков рассчитана на аудит смарт-контрактов и специальные инструменты. Общий обзор безопасности покрыт проектным навыком и имеющимися средствами проверки. |
