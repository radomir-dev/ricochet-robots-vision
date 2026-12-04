import { solve, type SolveRequest, type SolveResponse } from "./solver";

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<SolveRequest>) => void) | null;
  postMessage: (message: SolveResponse) => void;
};

scope.onmessage = (event) => {
  const { id, board, target } = event.data;
  const result = solve(board, target);
  scope.postMessage({ id, ...result });
};
