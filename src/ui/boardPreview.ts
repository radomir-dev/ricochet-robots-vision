import { ROBOT_COLORS, type Board, type RobotColor } from "../solver/boardState";

export const ROBOT_COLORS_CSS: Record<RobotColor, string> = {
  red: "#ef4444",
  yellow: "#eab308",
  green: "#22c55e",
  blue: "#3b82f6",
  black: "#1e293b",
};

export function robotCount(board: Board): number {
  return ROBOT_COLORS.filter((color) => board.robots[color] !== null).length;
}
