// Подменяет src/data/*.json в сборке сервера: данные кладёт server/entry.js до загрузки приложения
export const casesData = globalThis.__CS2_DATA.cases;
export const itemsData = globalThis.__CS2_DATA.items;
