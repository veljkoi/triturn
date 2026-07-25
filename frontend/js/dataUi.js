export function renderStandings(container, players) {
  container.textContent = "";
  const table = createTable(["", "player", "rating"], [2]);
  container.append(table);
  if (!players.length) return appendTableMessage(table, "No standings yet.", 3);
  for (const player of players) {
    const row = table.tBodies[0].insertRow();
    row.classList.toggle("current", player.currentPlayer);
    addCell(row, player.rank, "numeric");
addCell(row, player.username);
addCell(row, player.rating.toFixed(2), "numeric");

}
}
export function renderHistory(container, games, onReplay) {
  container.textContent = "";
  const table = createTable(["time", "level", "score", " "], [1, 2]);
  container.append(table);
  if (!games.length) return appendTableMessage(table, "No played games yet.", 4);
  for (const game of games) {
    const row = table.tBodies[0].insertRow();
    addCell(row, game.startTime);
addCell(row, game.level, "numeric");
addCell(row, `${game.points} / ${game.maxPoints}`, "numeric");
    const action = row.insertCell();
action.className = "td-right td-button";
    const link = document.createElement("a");
link.href = "#table";
link.textContent = "replay";
    link.addEventListener("click", () => onReplay(game.id));
action.append(link);

}
}
function createTable(headers, numericHeaders = []) {
  const table = document.createElement("table");
table.className = "u-full-width data-table";
  const row = table.createTHead().insertRow();
  for (const [index, header] of headers.entries()) {
  const cell = document.createElement("th");
cell.textContent = header;
if (numericHeaders.includes(index)) cell.className = "numeric";
row.append(cell);
}
  table.createTBody();
return table;
}
function addCell(row, value, className = "") {
  const cell = row.insertCell();
cell.textContent = String(value ?? "");
if (className) cell.className = className;
return cell;
}
function appendTableMessage(table, message, colspan) {
  const cell = table.tBodies[0].insertRow().insertCell();
cell.colSpan = colspan;
cell.textContent = message;
}
