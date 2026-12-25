// The halftone head. Nine poses are blended by weight, then screened into ink
// dots in a fragment shader, so turning is smooth and stays sharp at any size.
// It draws only while something is moving.

const VERTEX = "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";
const FRAGMENT = `precision highp float;
uniform sampler2D t; uniform float w[9], pitch, open; uniform vec2 res;
vec4 at(vec2 u){
  vec4 c=vec4(0.);
  if(u.x<0.||u.x>1.||u.y<0.||u.y>1.) return c;
  for(int i=0;i<9;i++){ if(w[i]>.004){ float f=float(i),r=floor(f/3.+.01); c+=w[i]*texture2D(t,(u+vec2(f-3.*r,r))/3.); } }
  return c;
}
// Where the skull splits, as a curve across the forehead
float brow(float x){ float d=(x-.505)/.27; return .33+.032*(1.-d*d); }
void main(){
  vec2 p=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y);
  vec2 u=vec2(.05,.02)+.9*(p/res*vec2(1.9,1.45)-vec2(.45,.45));
  vec4 c=at(u);
  if(open>.004){
    if(u.y<brow(u.x)) c=vec4(0.);
    vec2 hinge=vec2(.775,.335), d=u-hinge+vec2(0.,.02*open);
    float a=open*1.5, k=cos(a), n=sin(a);
    vec2 q=hinge+vec2(d.x*k+d.y*n,-d.x*n+d.y*k);
    if(q.y<brow(q.x)){ vec4 lid=at(q); c=lid+c*(1.-lid.a); }
  }
  float alpha=smoothstep(.35,.65,c.a);
  vec3 rgb=c.rgb/max(c.a,.01);
  float light=pow(clamp((dot(rgb,vec3(.3,.59,.11))-.07)/.72,0.,1.),.85);
  vec2 g=vec2(p.x*.940-p.y*.342,p.x*.342+p.y*.940)*6.28318/pitch;
  float dots=.5+.25*(cos(g.x)+cos(g.y)), soft=clamp(2.6/pitch,.1,.5);
  float ink=smoothstep(-soft*.5,soft*.5,dots-light);
  gl_FragColor=vec4(mix(vec3(.984,.945,.878),vec3(.090,.071,.055),ink)*alpha,alpha);
}`;

// Atlas cells, left to right and top to bottom
export const POSE = { upLeft: 0, up: 1, upRight: 2, left: 3, center: 4, right: 5, downLeft: 6, down: 7, downRight: 8 };
const BY_ANGLE = [POSE.right, POSE.downRight, POSE.down, POSE.downLeft, POSE.left, POSE.upLeft, POSE.up, POSE.upRight];

const COMPACT = 760;
export const isSmall = () => window.innerWidth <= COMPACT;
const smooth = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

export class Head {
  ready = false;
  /** 0 on the first screen, 1 once shrunk into the corner. Always 0 on phones, where he scrolls away with the first screen. */
  dock = 0;
  private pose = POSE.down;
  private weights = new Float32Array(9);
  private locked = 0;
  private lid = 0;
  private lidNow = 0;
  private lidSpeed = 0;
  private bonked = 0;
  private bonkNow = 0;
  private nodded = 0;
  private nodNow = 0;
  private last = 0;
  private pointer = [-1, -1];
  private size = 0;
  private running = false;
  private still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  private draw: ((pixels: number, pitch: number) => void) | null = null;

  constructor(private root: HTMLElement, private canvas: HTMLCanvasElement) {
    this.weights[this.pose] = 1;
    window.addEventListener("pointermove", (event) => {
      // Scrolling can report a move from a pointer that stayed put
      const moved = event.clientX !== this.pointer[0] || event.clientY !== this.pointer[1];
      this.pointer = [event.clientX, event.clientY];
      if (this.ready && moved) this.aim(event.clientX, event.clientY);
    }, { passive: true });
    document.documentElement.addEventListener("pointerleave", () => { if (!this.isLocked()) this.look(POSE.center); });
    window.addEventListener("scroll", () => this.place(), { passive: true });
    window.addEventListener("resize", () => this.place());
    this.place();
  }

  async load(): Promise<void> {
    this.canvas.addEventListener("webglcontextlost", () => this.showStill());
    try {
      const gl = this.canvas.getContext("webgl", { premultipliedAlpha: true, antialias: false });
      if (!gl) throw new Error("No WebGL");
      const image = new Image();
      image.src = this.root.dataset.atlas ?? "";
      await image.decode();
      this.draw = this.compile(gl, image);
    } catch {
      this.showStill();
      return;
    }
    this.kick();
    await new Promise((done) => window.setTimeout(done, this.still ? 0 : 550));
    this.ready = true;
    this.look(POSE.center);
  }

  /** If he can't be drawn, show a still portrait. Everything else still works. */
  private showStill() {
    this.draw = null;
    this.ready = false;
    if (this.root.querySelector(".still")) return;
    const image = new Image();
    image.src = this.root.dataset.still ?? "";
    image.className = "still";
    image.alt = "";
    this.canvas.hidden = true;
    this.canvas.before(image);
  }

  look(pose: number) { if (pose !== this.pose) { this.pose = pose; this.kick(); } }
  lookAt(element: Element) {
    const box = element.getBoundingClientRect();
    this.aim(box.left + box.width / 2, box.top + box.height / 2);
  }
  lock(ms: number) { this.locked = performance.now() + ms; }
  isLocked() { return performance.now() < this.locked; }
  setLid(open: number) { if (open !== this.lid) { this.lid = open; this.kick(); } }
  bonk(amount: number) { this.bonked = amount; this.kick(); }
  nod() { this.nodded = 1; this.kick(); }

  private aim(x: number, y: number) {
    // The skull only splits cleanly when he faces forward
    if (this.isLocked() || this.lid > 0) return;
    const box = this.root.getBoundingClientRect();
    const dx = x - box.left - box.width / 2;
    const dy = y - box.top - box.height * 0.48;
    if (Math.hypot(dx, dy) < box.width * 0.2) return this.look(POSE.center);
    this.look(BY_ANGLE[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8]);
  }

  private place() {
    this.dock = isSmall() ? 0 : Math.min(1, Math.max(0, window.scrollY / (window.innerHeight * 0.6)));
    this.paintTransform(); // now, so anything aiming him in this scroll event sees where he is
    this.kick();
  }

  private scale() {
    // Shrink first, then slide, so he clears the Projects list and the next headline
    const full = this.root.offsetWidth;
    const scale = 1 + (170 / full - 1) * smooth(0, 0.5, this.dock);
    return { scale, x: (window.innerWidth / 2 - (full * scale) / 2 - 14) * smooth(0.07, 0.75, this.dock), shown: full * scale };
  }

  private kick() {
    if (this.running || !this.draw) { if (!this.draw) this.paintTransform(); return; }
    this.running = true;
    this.last = performance.now();
    requestAnimationFrame(this.frame);
  }

  private paintTransform() {
    const { scale, x } = this.scale();
    this.root.style.transform = `translateX(${x}px) scale(${scale}) translateY(${this.nodNow * 1.1}%) scale(${1 + this.bonkNow * 0.06},${1 - this.bonkNow * 0.11})`;
  }

  private frame = (now: number) => {
    const dt = Math.min(0.05, Math.max(0, now - this.last) / 1000);
    this.last = now;
    const ease = this.still ? 1 : 1 - Math.exp(-dt * 17);
    let total = 0;
    let moving = 0;
    for (let i = 0; i < 9; i += 1) {
      const step = (i === this.pose ? 1 : 0) - this.weights[i];
      moving = Math.max(moving, Math.abs(step));
      this.weights[i] = Math.abs(step) < 0.002 ? this.weights[i] + step : this.weights[i] + step * ease;
      total += this.weights[i];
    }
    for (let i = 0; i < 9; i += 1) this.weights[i] /= total;

    this.nodded *= Math.exp(-dt * 14);
    this.nodNow += (this.nodded - this.nodNow) * (1 - Math.exp(-dt * 30));
    this.bonked *= Math.exp(-dt * 11);
    this.bonkNow += (this.bonked - this.bonkNow) * (1 - Math.exp(-dt * 45));
    // The lid is a spring, stepped finely so it stays stable at low frame rates
    const [pull, drag] = this.lid ? [520, 19] : [900, 38];
    for (let i = 0; i < 4; i += 1) {
      this.lidSpeed += ((this.lid - this.lidNow) * pull - this.lidSpeed * drag) * (dt / 4);
      this.lidNow += this.lidSpeed * (dt / 4);
    }
    if (this.lidNow < 0) { this.lidNow = 0; this.lidSpeed = 0; }

    this.paintTransform();
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const { shown } = this.scale();
    this.draw?.(Math.round(shown * ratio), Math.max(3.2, Math.min(7, shown / 88)) * ratio);

    const settled = moving < 0.002 && this.nodNow < 0.002 && this.bonkNow < 0.002
      && Math.abs(this.lid - this.lidNow) < 0.002 && Math.abs(this.lidSpeed) < 0.01;
    if (settled) this.running = false;
    else requestAnimationFrame(this.frame);
  };

  private compile(gl: WebGLRenderingContext, image: HTMLImageElement) {
    const program = gl.createProgram()!;
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? "Shader failed");
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, "a");
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, filter, gl.LINEAR);
    for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, wrap, gl.CLAMP_TO_EDGE);
    const at = (name: string) => gl.getUniformLocation(program, name);
    const uniforms = { w: at("w"), pitch: at("pitch"), open: at("open"), res: at("res") };
    return (pixels: number, pitch: number) => {
      // Render at the size shown, so the dots stay crisp when the head shrinks
      if (Math.abs(pixels - this.size) > 1) {
        this.size = pixels;
        this.canvas.width = Math.round(pixels * 1.9);
        this.canvas.height = Math.round(pixels * 1.45);
        gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      }
      gl.uniform2f(uniforms.res, this.canvas.width, this.canvas.height);
      gl.uniform1f(uniforms.open, this.lidNow);
      gl.uniform1f(uniforms.pitch, pitch);
      gl.uniform1fv(uniforms.w, this.weights);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
  }
}
