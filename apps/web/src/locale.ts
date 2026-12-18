export type Language = "ru" | "kk" | "en";

const messages = {
  ru: {
    practice: "одиночный заезд", create: "Создать комнату", join: "Подключиться", name: "Ваше имя", host: "Экран игры",
    admin: "Панель ведущего", start: "Начать раунд", reset: "В лобби", players: "Участники",
    lobby: "Ожидание игроков", playing: "Раунд идёт", finished: "Раунд завершён",
    tap: "ДАВИ!", wait: "Ждите начала раунда", blue: "Синие", red: "Красные",
    scan: "Сканируйте QR-код", connected: "На связи", offline: "Нет соединения",
    need: "Для старта нужны игроки в обеих командах.", openAdmin: "Открыть панель ведущего",
    spectator: "Вы в следующем раунде", error: "Не удалось выполнить действие", code: "Код комнаты",
    winner: "Победители", draw: "Ничья",
  },
  kk: {
    practice: "жеке жарыс", create: "Бөлме құру", join: "Қосылу", name: "Атыңыз", host: "Ойын экраны",
    admin: "Жүргізуші панелі", start: "Раундты бастау", reset: "Күту бөлмесіне", players: "Қатысушылар",
    lobby: "Ойыншыларды күту", playing: "Раунд жүріп жатыр", finished: "Раунд аяқталды",
    tap: "БАС!", wait: "Раундтың басталуын күтіңіз", blue: "Көктер", red: "Қызылдар",
    scan: "QR-кодты сканерлеңіз", connected: "Байланыста", offline: "Байланыс жоқ",
    need: "Бастау үшін екі командада да ойыншы болуы керек.", openAdmin: "Жүргізуші панелін ашу",
    spectator: "Келесі раундқа қатысасыз", error: "Әрекет орындалмады", code: "Бөлме коды",
    winner: "Жеңімпаздар", draw: "Тең",
  },
  en: {
    practice: "solo time trial", create: "Create room", join: "Join", name: "Your name", host: "Game screen",
    admin: "Host dashboard", start: "Start round", reset: "Back to lobby", players: "Players",
    lobby: "Waiting for players", playing: "Round in progress", finished: "Round finished",
    tap: "PUSH!", wait: "Wait for the round to start", blue: "Blue", red: "Red",
    scan: "Scan the QR code", connected: "Connected", offline: "Disconnected",
    need: "Both teams need players to start.", openAdmin: "Open host dashboard",
    spectator: "You will play in the next round", error: "Action failed", code: "Room code",
    winner: "Winners", draw: "Draw",
  },
};

export function translate(language: Language) {
  return messages[language];
}
