import { setPanel } from "./ui.js";
export class GameView {
  constructor(elements) { this.elements = elements; }
  reset() {
    setPanel(this.elements.panels, "play");
    this.showControls({ select: true, quit: true, returnLink: false });
    this.elements.timer.textContent = "60";
    this.elements.gameInfo.textContent = "";
    this.elements.dirEnd.textContent = "";
    this.setCounterActive(null);
    this.elements.points.style.borderBottom = "none";
    for (const direction of this.directions()) direction.classList.remove("is-visible");
  }
  updateMeters({ playerMoves, computerMoves, points, maxPoints }) {
    this.elements.playerMoves.textContent = String(playerMoves);
    this.elements.computerMoves.textContent = String(computerMoves);
    this.elements.points.textContent = String(points);
    this.elements.maxPoints.textContent = String(maxPoints);
  }
  showControls({ select, quit, returnLink }) {
    this.elements.submitButton.classList.toggle("hidden", !select);
    this.elements.quitButton.classList.toggle("hidden", !quit);
    this.elements.playDemoLink?.classList.toggle("hidden", !returnLink);
  }
  setCounterActive(player) {
    this.elements.playerMoves.style.borderBottom = player === "a" ? "3px solid #880000" : "none";
    this.elements.computerMoves.style.borderBottom = player === "b" ? "3px solid #000088" : "none";
  }
  showDirection(name, text = "") {
    const directions = { start: this.elements.dirStart, move: this.elements.dirMove, comp: this.elements.dirComp, end: this.elements.dirEnd };
    if (text) directions[name].textContent = text;
    for (const [key, element] of Object.entries(directions)) element.classList.toggle("is-visible", key === name);
  }
  showPanel(name) { setPanel(this.elements.panels, name); }
  markFinalScore() { this.elements.points.style.borderBottom = "3px solid #880000"; }
  directions() { return [this.elements.dirStart, this.elements.dirMove, this.elements.dirComp, this.elements.dirEnd]; }
}
