// Thin helpers over WebGL 1.

export interface Program {
  p: WebGLProgram;
  u: Record<string, WebGLUniformLocation | null>;
}

export function program(gl: WebGLRenderingContext, vs: string, fs: string, attributes: readonly string[]): Program {
  const p = gl.createProgram()!;
  for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
    gl.attachShader(p, s);
  }
  attributes.forEach((name, i) => gl.bindAttribLocation(p, i, name));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) ?? 'program');
  const u: Program['u'] = {};
  for (let i = 0, n = (gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number | null) ?? 0; i < n; i++) {
    const name = gl.getActiveUniform(p, i)!.name;
    u[name.replace('[0]', '')] = gl.getUniformLocation(p, name);
  }
  return { p, u };
}

export function buffer(gl: WebGLRenderingContext, data: AllowSharedBufferSource, target: number = gl.ARRAY_BUFFER): WebGLBuffer {
  const b = gl.createBuffer()!;
  gl.bindBuffer(target, b);
  gl.bufferData(target, data, gl.STATIC_DRAW);
  return b;
}

/** Bytes per vertex of the two formats (build.ts). */
export const GROUND_STRIDE = 24;
export const THING_STRIDE = 20;

/** Turns on exactly the first `n` attributes. */
const enabled = new WeakMap<WebGLRenderingContext, number>();
export function enable(gl: WebGLRenderingContext, n: number): void {
  const was = enabled.get(gl) ?? 0;
  for (let i = was; i < n; i++) gl.enableVertexAttribArray(i);
  for (let i = n; i < was; i++) gl.disableVertexAttribArray(i);
  enabled.set(gl, n);
}
export const forget = (gl: WebGLRenderingContext): void => void enabled.delete(gl);
