import type { Board, Cell, RobotColor } from "../solver/boardState";
import { ROBOT_COLORS_CSS } from "./boardPreview";
import { PLAYER_ICONS } from "./playerIcons";

export interface MoveStep {
  robot: number;
  direction: string;
  robots: Array<Cell | null>;
  path?: Cell[];
}

export interface Solution {
  moves: number;
  steps?: MoveStep[];
}

export interface RobotSurface {
  setTrailFade(ms: number): void;
  setRobotsOnly(robots: Board["robots"], syncPlacks?: boolean): void;
  setPlacks(placks: Board["robots"]): void;
  setMoving(moving: { colour: RobotColor; from: Cell; to: Cell; t: number } | null): void;
  attention(from: Cell | null, to: Cell): Promise<void>;
  endCue(): void;
}

const ROBOT_ORDER: RobotColor[] = ["black", "red", "green", "yellow", "blue"];
const FADE_MOVES = 3;

function moveDuration(step: MoveStep): number {
  const segments = Math.max(1, (step.path?.length ?? 2) - 1);
  return Math.max(220, 90 * segments);
}

const ARROWS: Record<string, string> = { N: "↑", E: "→", S: "↓", W: "←" };

function element<T extends Element>(root: ParentNode, selector: string): T {
  const found = root.querySelector<T>(selector);
  if (!found) throw new Error(`${selector} is missing`);
  return found;
}

function emptyRobots(): Board["robots"] {
  return { red: null, yellow: null, green: null, blue: null, black: null };
}

/**
 * Drives the move list and the animation for one board. It only needs the
 * positions the solver reports after each move, so no search happens here.
 */
export class SolutionPlayer {
  private readonly buttons: {
    play: HTMLButtonElement;
    prev: HTMLButtonElement;
    next: HTMLButtonElement;
    reset: HTMLButtonElement;
  };
  private readonly label: HTMLSpanElement;
  private readonly list: HTMLOListElement;
  private steps: MoveStep[] = [];
  private index = 0;
  private playing = false;
  private animation = 0;
  private token = 0;
  private lastColour: RobotColor | null = null;

  constructor(
    root: HTMLElement,
    private readonly surface: RobotSurface,
    private readonly start: () => Board["robots"],
  ) {
    this.buttons = {
      play: element(root, ".player-play"),
      prev: element(root, ".player-prev"),
      next: element(root, ".player-next"),
      reset: element(root, ".player-reset"),
    };
    this.buttons.reset.innerHTML = PLAYER_ICONS.reset;
    this.buttons.prev.innerHTML = PLAYER_ICONS.prev;
    this.buttons.play.innerHTML = PLAYER_ICONS.play;
    this.buttons.next.innerHTML = PLAYER_ICONS.next;
    this.label = element(root, ".player-count");
    this.list = element(root, ".player-steps");
    this.bind();
  }

  get visible(): boolean {
    return this.steps.length > 0;
  }

  setSolution(solution: Solution | null): void {
    this.stop();
    this.lastColour = null;
    this.steps = solution?.steps ?? [];
    this.surface.setTrailFade(this.trailFade());
    this.list.replaceChildren();
    this.steps.forEach((step, index) => {
      const colour = ROBOT_ORDER[step.robot];
      const item = document.createElement("li");
      const swatch = document.createElement("span");
      swatch.className = "move-swatch";
      swatch.style.background = ROBOT_COLORS_CSS[colour];
      const name = document.createElement("span");
      name.className = "move-colour";
      if (colour !== "black") name.style.color = ROBOT_COLORS_CSS[colour];
      name.textContent = colour;
      const arrow = document.createElement("span");
      arrow.className = "move-arrow";
      if (colour !== "black") arrow.style.color = ROBOT_COLORS_CSS[colour];
      arrow.textContent = ARROWS[step.direction] ?? step.direction;
      item.append(`${index + 1}. `, swatch, name, " ", arrow);
      item.addEventListener("click", () => {
        this.stop();
        void this.goTo(index, false);
      });
      this.list.append(item);
    });
    this.render(0);
    this.surface.setPlacks(this.positions(0));
  }

  /** One finished stroke lives as long as three moves take, on average. */
  private trailFade(): number {
    if (!this.steps.length) return 0;
    const total = this.steps.reduce((sum, step) => sum + moveDuration(step), 0);
    return Math.round((total / this.steps.length) * FADE_MOVES);
  }

  private bind(): void {
    this.buttons.play.addEventListener("click", () => {
      if (this.playing) this.stop();
      else void this.play();
    });
    this.buttons.prev.addEventListener("click", () => {
      this.stop();
      void this.goTo(this.index - 1, false);
    });
    this.buttons.next.addEventListener("click", () => {
      this.stop();
      void this.goTo(this.index + 1, true);
    });
    this.buttons.reset.addEventListener("click", () => {
      this.stop();
      this.render(0);
    });
  }

  private positions(index: number): Board["robots"] {
    const source = index === 0 ? ROBOT_ORDER.map((colour) => this.start()[colour]) : this.steps[index - 1]?.robots;
    const out = emptyRobots();
    if (!source) return out;
    ROBOT_ORDER.forEach((colour, i) => {
      const cell = source[i];
      out[colour] = cell ? { x: cell.x, y: cell.y } : null;
    });
    return out;
  }

  private commit(index: number): void {
    this.index = Math.min(Math.max(index, 0), this.steps.length);
    this.label.textContent = `${this.index} / ${this.steps.length}`;
    Array.from(this.list.children).forEach((item, i) => item.classList.toggle("active", i === this.index));
    const active = this.list.children[this.index] as HTMLElement | undefined;
    active?.scrollIntoView({ block: "nearest" });
  }

  private render(index: number): void {
    this.commit(index);
    this.surface.setMoving(null);
    this.surface.endCue();
    this.surface.setRobotsOnly(this.positions(this.index), false);
  }

  private cancel(): void {
    this.token++;
    if (this.animation) cancelAnimationFrame(this.animation);
    this.animation = 0;
    this.surface.setMoving(null);
    this.surface.setRobotsOnly(this.positions(this.index), false);
  }

  stop(): void {
    this.playing = false;
    this.buttons.play.innerHTML = PLAYER_ICONS.play;
    this.cancel();
  }

  private async goTo(index: number, animate: boolean): Promise<void> {
    this.cancel();
    const to = Math.min(Math.max(index, 0), this.steps.length);
    if (to === this.index) return;
    const from = this.index;
    if (!animate || Math.abs(to - from) !== 1) {
      this.commit(to);
      this.surface.setRobotsOnly(this.positions(to), false);
      return;
    }
    await this.animateStep(Math.max(to, from), this.token);
    this.commit(to);
  }

  private async animateStep(index: number, token: number): Promise<void> {
    const step = this.steps[index - 1];
    const colour = ROBOT_ORDER[step.robot];
    const before = this.positions(index - 1);
    const after = this.positions(index);
    if (colour !== this.lastColour) {
      // The cue flies to the new piece, and the move waits for it to land.
      const from = this.lastColour ? before[this.lastColour] : null;
      // The cue lands on the piece where it stands now, not where its move ends.
      const target = before[colour] ?? after[colour];
      this.lastColour = colour;
      if (target && !(await this.cue(from, target, token))) return;
    }
    const start = before[colour];
    const reported = Array.isArray(step.path) ? step.path.filter((cell) => cell && typeof cell.x === "number") : [];
    const path = reported.length > 1 ? reported : start && after[colour] ? [start, after[colour] as Cell] : null;

    if (!start || !path) {
      this.surface.setRobotsOnly(after, false);
      return;
    }

    const segments = path.length - 1;
    const duration = Math.max(220, 90 * segments);
    return new Promise<void>((done) => {
      const started = performance.now();
      const frame = (now: number): void => {
        if (token !== this.token) return done();
        // A frame timestamp can predate the start, so the low end needs clamping too.
        const progress = Math.min(1, Math.max(0, (now - started) / duration));
        const position = progress * segments;
        const segment = Math.min(segments - 1, Math.floor(position));
        this.surface.setRobotsOnly(before, false);
        this.surface.setMoving({ colour, from: path[segment], to: path[segment + 1], t: position - segment });
        if (progress < 1) {
          this.animation = requestAnimationFrame(frame);
          return;
        }
        this.surface.setMoving(null);
        this.surface.setRobotsOnly(after, false);
        done();
      };
      this.animation = requestAnimationFrame(frame);
    });
  }

  private async cue(from: Cell | null, to: Cell, token: number): Promise<boolean> {
    await this.surface.attention(from, to);
    return token === this.token;
  }

  private async play(): Promise<void> {
    if (!this.steps.length) return;
    if (this.index >= this.steps.length) this.render(0);
    this.playing = true;
    this.buttons.play.innerHTML = PLAYER_ICONS.pause;
    while (this.playing && this.index < this.steps.length) {
      const step = this.index + 1;
      // Each move waits for the previous animation.
      // oxlint-disable-next-line no-await-in-loop
      await this.animateStep(step, this.token);
      this.commit(step);
    }
    this.stop();
  }
}
