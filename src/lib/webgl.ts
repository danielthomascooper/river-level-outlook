// The trial context is released at once: a page may only hold a few.
let known: boolean | null = null;
export function hasWebGL(): boolean {
  if (known !== null) return known;
  try {
    const c = document.createElement("canvas");
    const gl = (c.getContext("webgl2") ?? c.getContext("webgl")) as WebGLRenderingContext | null;
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    known = !!gl;
  } catch { known = false; }
  return known;
}
