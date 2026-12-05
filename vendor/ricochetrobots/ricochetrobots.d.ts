/* tslint:disable */
/* eslint-disable */

export interface Requests {
    Solve: string,
    Other: number,
}

type _Request<K=keyof Requests> = K extends keyof Requests
    ? { [k in K]: Requests[K] }
    : never;
export type Request = _Request;

export interface Responses {
    Solve: SolutionSerialized,
    Other: number,
}

/// Perform a seraializable request.
///
/// The main purpose of this is to allow sending long-running tasks to a background process to allow parallelism.
export function execute<K extends keyof Requests>(req: Pick<Requests, K>): Responses[K];



type Position = {
    x: number,
    y: number,
}

interface SolutionSerialized {
    readonly SolutionSerializedTag: unique symbol,
}

interface Target {
    /// The robot that needs to reach the target.
    ///
    /// `null` means any robot.
    ///
    readonly robot: number | null,
    readonly position: Position,
}



export class Game {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    clear_mirror(pos: Position): void;
    clone(): Game;
    /**
     * A default board.
     *
     * This isn't anything special, just a vaguely interesting game that doesn't take too long to solve.
     *
     * The exact value isn't guaranteed to be stable.
     */
    static default(): Game;
    /**
     * An empty board.
     *
     * It only contains outer walls.
     */
    static empty(): Game;
    /**
     * Deserialize a compact representation in to a game.
     */
    static from_compact(state: string): Game;
    /**
     * Deserialize a DrifitingDroids game ID into a game.
     *
     * All valid DrifitingDroids codes can be deserialized.
     */
    static from_driftingdroids(str: string): Game;
    /**
     * Deserialize text representation into a game.
     */
    static from_text(text: string): Game;
    /**
     * Get the position of a robot.
     */
    robot(robot: number): Position;
    set_mirror(pos: Position, left: boolean, color: number): void;
    set_quadrant(quadrant: number, color: number, id: number): void;
    /**
     * Set the position of a robot.
     */
    set_robot(robot: number, pos: Position): void;
    set_walls(pos: Position, n: boolean, e: boolean, s: boolean, w: boolean): void;
    /**
     * Get a list of "good" target locations.
     */
    target_candidates(): Position[];
    /**
     * Serialize the game into the compact representation.
     */
    to_compact(): string;
    /**
     * Serialize a game into the DriftingDroids game ID if possible.
     *
     * This is used for interchange with [DriftingDroids](https://github.com/smack42/DriftingDroids). Note that only boards using stock tiles can be represented by this format.
     */
    to_driftingdroids(): string | undefined;
    /**
     * Get a HTML string representing the game.
     *
     * (actually SVG, but valid HTML)
     */
    to_html(): string;
    /**
     * Serialize the game into the text representation.
     */
    to_text(): string;
    target: Target;
}

/**
 * A pre-composed set of quarters of a game board with walls.
 */
export class Quarters {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    len(): number;
    /**
     * A HTML visualization of the specified quarter.
     */
    to_html(quadrant: number, i: number): string;
}

/**
 * A sequence of moves that solves a puzzle.
 */
export class Solution {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    static deserialize(v: SolutionSerialized): Solution;
    /**
     * The number of moves in the solution.
     */
    len(): number;
    /**
     * The game this solution solves.
     *
     * This is the state before any moves have been made.
     */
    start_game(): Game;
    /**
     * Get the nth step of a solution.
     */
    step(i: number): Step;
    /**
     * Serialize the game solution the text representation.
     */
    to_text(): SolutionSerialized;
    /**
     * The number of game states search to find this solution.
     *
     * This number isn't particularly accurate or anyting, but just gives a rough display of the difficulty of finding the solution.
     */
    visited_state_count(): number;
}

/**
 * A step in the solution.
 */
export class Step {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The state after this step.
     */
    after_game(): Game;
    /**
     * The state before this step.
     */
    before_game(): Game;
    /**
     * The direction that the robot was moved.
     *
     * Note that the robot may bounce, but this is the original movement direction.
     *
     * If you want the full movement path see `trace`.
     */
    direction(): number;
    /**
     * The robot that was moved in this step.
     */
    moved_robot(): number;
    /**
     * The position that the robot was before the move.
     *
     * This is the same as asking for the position of the robot in `before_game`.
     */
    starting_position(): Position;
    /**
     * Get the movement path of a robot during this move.
     *
     * If there are no mirrors this is just the destination. But with mirrors can contain an arbitrary number of positions.
     */
    trace(): Position[];
}

/**
 * Get the stock tiles marked with the given color.
 *
 * These are the tiles that shipped with the physical game.
 *
 * A quarter of a give colour always contains the gear target of that colour. (But right now this library doesn't track target locations.)
 */
export function quarters_for_color(color: number): Quarters;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_game_free: (a: number, b: number) => void;
    readonly __wbg_quarters_free: (a: number, b: number) => void;
    readonly __wbg_solution_free: (a: number, b: number) => void;
    readonly __wbg_step_free: (a: number, b: number) => void;
    readonly execute: (a: any) => [number, number, number];
    readonly game_clear_mirror: (a: number, b: any) => [number, number];
    readonly game_clone: (a: number) => number;
    readonly game_default: () => number;
    readonly game_empty: () => number;
    readonly game_from_compact: (a: number, b: number) => [number, number, number];
    readonly game_from_driftingdroids: (a: number, b: number) => [number, number, number];
    readonly game_from_text: (a: number, b: number) => [number, number, number];
    readonly game_robot: (a: number, b: number) => any;
    readonly game_set_mirror: (a: number, b: any, c: number, d: number) => [number, number];
    readonly game_set_quadrant: (a: number, b: number, c: number, d: number) => void;
    readonly game_set_robot: (a: number, b: number, c: any) => [number, number];
    readonly game_set_target: (a: number, b: any) => [number, number];
    readonly game_set_walls: (a: number, b: any, c: number, d: number, e: number, f: number) => [number, number];
    readonly game_target: (a: number) => any;
    readonly game_target_candidates: (a: number) => [number, number];
    readonly game_to_compact: (a: number) => [number, number];
    readonly game_to_driftingdroids: (a: number) => [number, number];
    readonly game_to_html: (a: number) => [number, number];
    readonly game_to_text: (a: number) => [number, number];
    readonly quarters_for_color: (a: number) => number;
    readonly quarters_len: (a: number) => number;
    readonly quarters_to_html: (a: number, b: number, c: number) => [number, number];
    readonly solution_deserialize: (a: any) => [number, number, number];
    readonly solution_len: (a: number) => number;
    readonly solution_start_game: (a: number) => number;
    readonly solution_step: (a: number, b: number) => number;
    readonly solution_to_text: (a: number) => any;
    readonly solution_visited_state_count: (a: number) => number;
    readonly step_after_game: (a: number) => number;
    readonly step_direction: (a: number) => number;
    readonly step_moved_robot: (a: number) => number;
    readonly step_starting_position: (a: number) => any;
    readonly step_trace: (a: number) => [number, number];
    readonly step_before_game: (a: number) => number;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_exn_store: (a: number) => void;
    readonly __externref_table_alloc: () => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __externref_drop_slice: (a: number, b: number) => void;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
