import { answerer, type Ask } from "./riverTiles";

const answer = answerer();
addEventListener("message", async (e: MessageEvent<{ n: number; q: Ask }>) => {
  const { n, q } = e.data, r = await answer(q);
  postMessage({ n, r }, { transfer: r instanceof ArrayBuffer ? [r] : [] });
});
