# ADR 001. Стек первого рабочего контура

Статус принят. Дата 2026-12-17.

## Решение

TypeScript связывает сервер, правила и клиент. React + Vite обслуживают три роли в одном приложении. Node.js 24 и Socket.IO держат комнаты в одном процессе. Zod проверяет входные сообщения. pnpm workspaces связывает пакеты. Vitest проверяет правила и сервер, Playwright — браузерный сценарий. Biome выполняет lint.

Socket.IO предоставляет транспорт и переподключение. Доставка по умолчанию имеет семантику at-most-once, поэтому клиент восстанавливает сессию по токену и получает актуальное состояние комнаты. Потерянные нажатия не воспроизводятся.

## Альтернативы

- Colyseus предлагает синхронизацию состояния и комнаты. Для текущих событийных правил Socket.IO требует меньше дополнительных механизмов. Пересмотреть при появлении непрерывной симуляции.
- Phaser 4 подходит для сложных 2D-сцен. Текущий экран использует CSS и React, поэтому движок пока не установлен. Three.js или React Three Fiber стоит рассмотреть при появлении игры с настоящей 3D-сценой.
- PostgreSQL через Supabase подойдёт для клиентов, событий и результатов после определения модели хранения. Redis понадобится при подтверждённой потребности в межпроцессной координации. Сейчас состояние хранится в памяти.
- pnpm уже связывает пакеты. Turborepo стоит добавить при измеримой потребности в кешировании задач и более сложном графе сборки.
- Нагрузочный скрипт использует настоящие Socket.IO-клиенты и проверяет прикладной протокол. Artillery можно оценить при необходимости распределённой нагрузки.
- Dockerfile фиксирует среду сборки и запуска. GitHub Actions выполняет проверки; автоматическое развёртывание пока не настроено.

## Официальные материалы

- [Node.js releases](https://nodejs.org/en/about/previous-releases)
- [React](https://react.dev/learn) и [Vite](https://vite.dev/guide/)
- [Socket.IO delivery guarantees](https://socket.io/docs/v4/delivery-guarantees/) и [connection recovery](https://socket.io/docs/v4/connection-state-recovery/)
- [Colyseus](https://docs.colyseus.io/) и [Zod](https://zod.dev/)
- [Phaser](https://phaser.io/oss/docs/) и [Three.js](https://threejs.org/docs/)
- [pnpm workspaces](https://pnpm.io/workspaces) и [Turborepo](https://turborepo.dev/docs)
- [PostgreSQL](https://www.postgresql.org/docs/current/), [Supabase](https://supabase.com/docs/guides/database/overview) и [Redis](https://redis.io/docs/latest/)
- [Vitest](https://vitest.dev/guide/) и [Playwright](https://playwright.dev/docs/intro)
- [Docker](https://docs.docker.com/get-started/)
