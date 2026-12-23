"use client";

import { useEffect, useRef } from "react";

/**
 * The valley behind the hero. The picture alone is a finished background; where
 * the device allows it, a small shader redraws it with falling water, ripples,
 * swaying trees, drifting mist and motes of light. No library and no video.
 */

const FRAME = 1000 / 30; // Slow water does not need more, and phones stay cool.

const VERTEX = `#version 300 es
in vec2 p; out vec2 v;
void main(){ v = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;

// The mask holds what moves: red for the falls, green for the river, blue for trees.
const FRAGMENT = `#version 300 es
precision highp float;
in vec2 v; out vec4 o;
uniform sampler2D scene, mask; uniform vec2 size, scale, offset; uniform float t;
float h(vec2 p){ p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
void main(){
  vec2 uv = vec2(v.x, 1. - v.y) * scale + offset;
  vec3 m = texture(mask, uv).rgb;
  float near = clamp((uv.y - .62) / .38, 0., 1.);
  vec2 d = vec2(0.);
  d.x += m.b * .0011 * sin(t * 1.1 + uv.x * 34. + uv.y * 9.) * (1. + .6 * sin(t * .43 + uv.x * 11.));
  float persp = 1. / (.06 + near);
  vec2 w = vec2((uv.x - .52) * persp * 9., persp * 7.);
  float r = n(w * vec2(1.6, 2.2) + vec2(0., t * .55)) - .5, r2 = n(w * vec2(3.1, 4.) - vec2(t * .2, -t * .8)) - .5;
  d += m.g * vec2(.0042, .0055) * (r + .5 * r2) * (.3 + near);
  vec2 q = uv + d;
  // Never let the river borrow colour from its banks.
  if (texture(mask, q).g < .5 * m.g) q = uv;
  vec3 c = texture(scene, q).rgb;
  float glint = smoothstep(.30, .46, r + .55 * r2) * m.g;
  c += vec3(1., .86, .62) * glint * .16;
  float fall = n(vec2(uv.x * 420., uv.y * 16. - t * 2.6)) * .6 + n(vec2(uv.x * 190., uv.y * 7. - t * 1.9)) * .4;
  c *= 1. + m.r * (fall - .5) * .62;
  // Spray at the foot of the falls, and mist along the valley floor.
  vec2 s = (uv - vec2(.522, .625)) * vec2(1.78, 1.);
  float puff = n(uv * vec2(26., 20.) + vec2(t * .10, t * .42)) * .6 + n(uv * vec2(60., 44.) + vec2(-t * .2, t * .7)) * .4;
  c = mix(c, vec3(1., .94, .86), exp(-dot(s, s) * 420.) * puff * .8);
  float band = exp(-pow((uv.y - .60) * 11., 2.));
  c = mix(c, vec3(.98, .84, .66), band * smoothstep(.42, .85, n(vec2(uv.x * 4. - t * .03, uv.y * 9.)) ) * .34);
  // Slow shafts of light from the sun, high on the right.
  vec2 a = (uv - vec2(1.02, -.12)) * vec2(1.78, 1.);
  float ang = atan(a.y, -a.x);
  float ray = smoothstep(.45, .95, n(vec2(ang * 13. + t * .03, 3.)) * .7 + n(vec2(ang * 31. - t * .05, 8.)) * .3);
  c += vec3(1., .72, .38) * ray * .20 * exp(-length(a) * .9);
  // Motes, a few per screen.
  vec2 px = v * size / min(size.x, size.y);
  for (int k = 0; k < 3; k++) {
    float f = float(k); vec2 g = px * (5. + f * 2.5) + vec2(t * .05 * (f + 1.), -t * .07 - sin(t * .3 + f) * .1 + f * 17.);
    vec2 id = floor(g); float x = h(id + f * 7.);
    if (x > .78) { vec2 e = fract(g) - .5 - .32 * vec2(sin(t * .4 + x * 40.), cos(t * .33 + x * 70.));
      c += vec3(1., .82, .46) * exp(-dot(e, e) * 2200.) * (.35 + .35 * sin(t * 1.3 + x * 90.)); }
  }
  o = vec4(c, 1.);
}`;

const loadImage = (src: string) => {
  const image = new Image();
  image.src = src;
  return image.decode().then(() => image);
};

function start(canvas: HTMLCanvasElement, scene: HTMLImageElement, mask: HTMLImageElement) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "low-power", failIfMajorPerformanceCaveat: true });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(gl.getAttribLocation(program, "p"));
  gl.vertexAttribPointer(gl.getAttribLocation(program, "p"), 2, gl.FLOAT, false, 0, 0);
  [scene, mask].forEach((image, unit) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    for (const key of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, key, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  });
  const at = (name: string) => gl.getUniformLocation(program, name);
  gl.uniform1i(at("mask"), 1);
  const [size, scale, offset, time] = ["size", "scale", "offset", "t"].map(at);

  return {
    /** Matches `object-fit: cover`, so the canvas lies exactly over the picture. */
    resize() {
      const ratio = Math.min(devicePixelRatio, 1.5);
      const width = Math.round(canvas.clientWidth * ratio);
      const height = Math.round(canvas.clientHeight * ratio);
      if (!width || !height) return;
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
      const picture = scene.naturalWidth / scene.naturalHeight;
      const x = Math.min(1, width / height / picture);
      const y = Math.min(1, picture / (width / height));
      const [left, top] = getComputedStyle(canvas).objectPosition.split(" ").map((part) => parseFloat(part) / 100);
      gl.uniform2f(size, width, height);
      gl.uniform2f(scale, x, y);
      gl.uniform2f(offset, (1 - x) * left, (1 - y) * top);
    },
    draw(seconds: number) {
      gl.uniform1f(time, seconds);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    stop: () => gl.getExtension("WEBGL_lose_context")?.loseContext(),
  };
}

export function HeroScenery() {
  const holder = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const box = holder.current;
    const section = box?.closest("section");
    if (!box || !section) return;
    const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || connection?.saveData) return;

    let gone = false;
    let frame = 0;
    let last = 0;
    let slow = 0;
    let seen = true;
    let view: ReturnType<typeof start> = null;
    // A fresh canvas each time: a lost context can never be used again.
    const canvas = document.createElement("canvas");
    canvas.className = "hero-canvas";

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      // The 3D introduction covers the page, so leave the graphics chip to it.
      if (now - last < FRAME - 4 || document.documentElement.dataset.intro === "play") return;
      // Too slow for this device: go back to the picture and stay there.
      const gap = now - last;
      if (gap < 500) slow = Math.max(0, slow + (gap > 75 ? 1 : -1));
      last = now;
      if (slow > 20) {
        cancelAnimationFrame(frame);
        view?.stop();
        return;
      }
      view?.draw(now / 1000);
      canvas.style.opacity = "1";
    };
    const run = () => {
      cancelAnimationFrame(frame);
      if (view && seen) frame = requestAnimationFrame(tick);
    };

    Promise.all([loadImage("/hero/valley.webp"), loadImage("/hero/valley-mask.webp")])
      .then(([scene, mask]) => {
        if (gone) return;
        box.append(canvas);
        view = start(canvas, scene, mask);
        if (!view) return canvas.remove();
        view.resize();
        run();
      })
      .catch(() => canvas.remove());
    canvas.addEventListener("webglcontextlost", () => {
      view = null;
      cancelAnimationFrame(frame);
      canvas.remove();
    });

    const resized = new ResizeObserver(() => view?.resize());
    resized.observe(box);
    const visible = new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting;
      if (seen) run();
      else cancelAnimationFrame(frame);
    });
    visible.observe(section);

    // Depth: the layers shift by different amounts as the pointer moves.
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      section.style.setProperty("--px", (event.clientX / innerWidth - 0.5).toFixed(3));
      section.style.setProperty("--py", (event.clientY / innerHeight - 0.5).toFixed(3));
    };
    section.addEventListener("pointermove", onMove, { passive: true });

    return () => {
      gone = true;
      cancelAnimationFrame(frame);
      resized.disconnect();
      visible.disconnect();
      section.removeEventListener("pointermove", onMove);
      const old = view;
      view = null;
      canvas.remove();
      old?.stop();
    };
  }, []);

  return (
    <div ref={holder} aria-hidden className="hero-scenery hero-fallback">
      {/* eslint-disable-next-line @next/next/no-img-element -- already the right size and format */}
      <img src="/hero/valley.webp" alt="" width={1920} height={1080} fetchPriority="high" />
    </div>
  );
}
