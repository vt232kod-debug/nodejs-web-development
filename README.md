# Розробка вебсайтів на платформі Node.js

Лабораторні роботи, студент групи ВТ-23-2. Кожна лабораторна робота знаходиться в окремій гілці,
звіт до роботи лежить у файлі `REPORT.md` цієї гілки.

**CI:** кожен пуш у гілки `lab1`–`lab6` автоматично проходить конвеєр GitHub Actions: збірка
(для лаб. 1 також запуск програми), для лаб. 2–6 тести з покриттям, для лаб. 5–6 також збірка
Docker-образу і перевірка стенду. Для лаб. 6 після зелених перевірок конвеєр сам деплоїть
застосунок на Clever Cloud: https://kaminskyi-vt232-api.cleverapps.io/health

Історія запусків: https://github.com/vt232kod-debug/nodejs-web-development/actions

| Лаб. | Тема | Код | Звіт | CI |
|---|---|---|---|---|
| 1 | Асинхронна обробка даних у TypeScript | [lab1](https://github.com/vt232kod-debug/nodejs-web-development/tree/lab1) | [REPORT.md](https://github.com/vt232kod-debug/nodejs-web-development/blob/lab1/REPORT.md) | [![CI](https://github.com/vt232kod-debug/nodejs-web-development/actions/workflows/ci.yml/badge.svg?branch=lab1)](https://github.com/vt232kod-debug/nodejs-web-development/actions/workflows/ci.yml?query=branch%3Alab1) |
| 2 | Unit-тестування асинхронного коду з Jest | [lab2](https://github.com/vt232kod-debug/nodejs-web-development/tree/lab2) | [REPORT.md](https://github.com/vt232kod-debug/nodejs-web-development/blob/lab2/REPORT.md) | [![CI](https://github.com/vt232kod-debug/nodejs-web-development/actions/workflows/ci.yml/badge.svg?branch=lab2)](https://github.com/vt232kod-debug/nodejs-web-development/actions/workflows/ci.yml?query=branch%3Alab2) |
| 3 | REST API з Express.js та інтеграційне тестування | [lab3](https://github.com/vt232kod-debug/nodejs-web-development/tree/lab3) | [REPORT.md](https://github.com/vt232kod-debug/nodejs-web-development/blob/lab3/REPORT.md) | [![CI](https://github.com/vt232kod-debug/nodejs-web-development/actions/workflows/ci.yml/badge.svg?branch=lab3)](https://github.com/vt232kod-debug/nodejs-web-development/actions/workflows/ci.yml?query=branch%3Alab3) |
| 4 | MongoDB та Mongoose: міграція REST API на базу даних | [lab4](https://github.com/vt232kod-debug/nodejs-web-development/tree/lab4) | [REPORT.md](https://github.com/vt232kod-debug/nodejs-web-development/blob/lab4/REPORT.md) | [![CI](https://github.com/vt232kod-debug/nodejs-web-development/actions/workflows/ci.yml/badge.svg?branch=lab4)](https://github.com/vt232kod-debug/nodejs-web-development/actions/workflows/ci.yml?query=branch%3Alab4) |
| 5 | Docker: контейнеризація REST API | [lab5](https://github.com/vt232kod-debug/nodejs-web-development/tree/lab5) | [REPORT.md](https://github.com/vt232kod-debug/nodejs-web-development/blob/lab5/REPORT.md) | [![CI](https://github.com/vt232kod-debug/nodejs-web-development/actions/workflows/ci.yml/badge.svg?branch=lab5)](https://github.com/vt232kod-debug/nodejs-web-development/actions/workflows/ci.yml?query=branch%3Alab5) |
| 6 | CI/CD: GitLab CI та деплой на Clever Cloud | [lab6](https://github.com/vt232kod-debug/nodejs-web-development/tree/lab6) | [REPORT.md](https://github.com/vt232kod-debug/nodejs-web-development/blob/lab6/REPORT.md) | [![CI](https://github.com/vt232kod-debug/nodejs-web-development/actions/workflows/ci.yml/badge.svg?branch=lab6)](https://github.com/vt232kod-debug/nodejs-web-development/actions/workflows/ci.yml?query=branch%3Alab6) |

Гілка `lab7` містить лабораторну роботу №7, виконану наперед за матеріалами курсу минулого
навчального року. Цьогорічне завдання до неї ще не опубліковане, тому до переліку вона поки не входить.
