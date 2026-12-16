// WebGL 1 pipeline shared by the mini program and the web client.
const WishGL = (() => {
  const vert = `
precision highp float;
attribute vec3 pos, normal, tint, info;
uniform vec3 eye,side,top,back;
uniform float time;
uniform vec2 lens;
varying vec3 rgb,world,nrm;
varying vec3 meta;
void main(){
 vec3 p=pos;
 if(info.z<2.5 && info.z>.5){
  float wind=sin(p.x*2.0+time*.96+p.y)*.038+sin(p.z*3.0+time*1.7)*.026;
  p.x+=wind;p.y+=wind*info.y*.76;
 }
 world=p;rgb=tint;meta=info;nrm=normal;
 vec3 delta=p-eye;
 float d=-dot(delta,back);
 gl_Position=vec4(dot(delta,side)*lens.x,dot(delta,top)*lens.y,d*1.001-.08004,d);
 if(info.z>19.5)gl_Position=vec4(pos.xy,.99999,1.);
}`;
  const frag = `
precision highp float;
varying vec3 rgb,world,nrm,meta;
uniform vec3 eye,back;
uniform sampler2D sky,plaque,letters,personal,smallPlaque,scene;
uniform vec2 blur;
uniform float time,theme;
vec3 grade(vec3 c){
 if(theme>1.5)return c*vec3(.36,.52,.77)+vec3(.0,.03,.085);
 if(theme>.5)return c*vec3(1.09,.90,.77)+vec3(.068,.025,.05);
 return c;
}
void main(){
 float kind=meta.z;
 vec2 uv=meta.xy;
 if(kind>21.5){
   vec3 sum=vec3(0.);
   for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){
     vec2 p=vec2(float(i),float(j));
     sum+=texture2D(scene,uv+p*blur).rgb*exp(-dot(p,p)*.5);
   }
   gl_FragColor=vec4(mix(sum/6.168925,grade(vec3(.77,.93,.92)),.17),1.);return;
 }
 if(kind>19.5){
   vec2 coords=vec2(uv.x,1.-uv.y);
   coords=.5+(coords-.5)*.89+vec2(.048*back.x,-.049*back.y);
   vec3 bg=texture2D(sky,coords).rgb;
   bg=mix(bg,vec3(1.,.962,.853),.08);
   gl_FragColor=vec4(grade(bg),1.);return;
 }
 if(kind>14.5){
   vec2 p=(uv-.5)*2.;float r=length(p);
   if(kind>18.5){
     float halo=1.-smoothstep(.15,1.,r);
     float edge=1.-smoothstep(.018,.065,abs(r-.71));
     gl_FragColor=vec4(mix(rgb,vec3(1.,.96,.69),edge),.54*edge+.44*halo*smoothstep(.15,.39,r));return;
   }
   if(kind>17.5){
     if(r>.99||r<.70)discard;
     gl_FragColor=vec4(r>.88?vec3(.76,.35,.05):vec3(1.,.96,.65),1.);return;
   }
   if(kind>16.5){
    if(r>.99)discard;
    vec3 col=r>.83?vec3(.63,.37,.12):vec3(1.,.96863,.85882);
    if(min(abs(p.x),abs(p.y))<.07&&max(abs(p.x),abs(p.y))<.45)col=vec3(.55,.29,.07);
    gl_FragColor=vec4(col,1.);return;
   }
   float g=pow(max(0.,1.-r),3.)+max(0.,1.-r*8.);
   if(kind>15.5)g+=max(0.,1.-abs(p.x)*abs(p.y)*130.)*max(0.,1.-r)*.65;
   gl_FragColor=vec4(rgb,g*.64);return;
 }
 vec3 n=normalize(nrm),v=normalize(eye-world),l=normalize(vec3(.6,.86,.49));
 float diffuse=dot(l,n)*.5+.5;
 float rim=pow(max(0.,1.-abs(dot(n,v))),3.);
 vec3 color;float coverage=1.;
 if(kind>9.5){
   vec4 t=kind>12.5?texture2D(smallPlaque,uv):kind>11.5?texture2D(personal,uv):kind>10.5?texture2D(letters,uv):texture2D(plaque,uv);
   if(t.a<.045)discard;
   color=t.rgb*(.84+.20*diffuse)+.055*rim;
   gl_FragColor=vec4(color,t.a);return;
 }
 if(kind<.5){
  float line=uv.x*6.283185;
  float grain=sin(line*17.+uv.y*42.+2.*sin(line*4.+uv.y*23.))*.035+sin(line*47.+uv.y*124.)*.015;
  float cavity=.87+.13*cos(line*5.+uv.y*9.);
  float highlight=pow(max(dot(normalize(l+v),n),0.),18.);
  color=rgb*(.39+diffuse*.76+grain)*cavity+vec3(.20,.16,.084)*highlight+.17*rim;
  color+=vec3(.013,.05,.083)*(1.-diffuse);
 }else if(kind<2.5){
  float edge=abs(uv.x*2.-1.);
  float width=pow(max(.0,sin(uv.y*3.14159)),.67)*(1.09-uv.y*.28);
  float distanceFade=smoothstep(5.,26.,length(eye-world));
  coverage=smoothstep(-.025,.04+.26*distanceFade,width-edge);
  if(coverage<.02)discard;
  float light=.62+.29*diffuse+.17*uv.y+.06*sin(world.x*4.+world.z*3.);
  color=rgb*light+vec3(.085,.054,.012)*rim;
  if(kind<1.5){
    float vein=1.-smoothstep(.0,.05,edge);
    float stripe=abs(fract((uv.y-.26*edge)*6.)-.5);
    vein+=.21*(1.-smoothstep(.0,.1,stripe))*(1.-edge);
    color*=.95+.105*sqrt(max(.0,width-edge));
    color+=vec3(.14,.11,.045)*vein*(1.-distanceFade);
    color*=.91+.15*uv.x;
  }
  float patchLight=.5+.25*sin(world.x*2.1+world.y*3.)+.25*cos(world.z*2.3-world.y*2.);
  color=mix(color,vec3(.12,.50,.38)+vec3(.35,.25,.13)*patchLight,.16*distanceFade);
  color*=.89+.14*patchLight+.08*diffuse;
  if(kind>1.5 && world.y>3.)color=rgb*(.82+.21*diffuse+.07*uv.y)+vec3(.045,.023,.02)*rim;
  if(kind<1.5&&theme>.5&&theme<1.5)color=mix(color,vec3(1.,.66,.21),.49);
  if(theme>1.5)color+=vec3(.10,.24,.17);
 }else if(kind<4.5){color=rgb*(.93+.21*diffuse);}
 else if(kind<5.5){color=rgb*(.58+.46*diffuse)+.05*rim;}
 else if(kind<6.5){color=mix(rgb,vec3(1.),.5+.32*sin(uv.y*25.-time*4.));}
 else {color=rgb*(.59+.50*diffuse)+.19*rim;}
 float mist=smoothstep(.05,1.55,-world.y)*.97;
 float farMist=clamp((-dot(world-vec3(0.,5.,0.),back)-.25)*.066,0.,.32);
 color=mix(color,vec3(.83,.94,1.),max(mist,farMist));
 gl_FragColor=vec4(grade(color),coverage);
}`;
  function renderer(gl, sky, plaque, geometry, labelCanvas) {
    function shader(type, src) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS))
        throw Error(gl.getShaderInfoLog(sh));
      return sh;
    }
    const program = gl.createProgram();
    for (const sh of [
      shader(gl.VERTEX_SHADER, vert),
      shader(gl.FRAGMENT_SHADER, frag),
    ]) {
      gl.attachShader(program, sh);
      gl.deleteShader(sh);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const loc = (n) => gl.getUniformLocation(program, n);
    const uniforms = {};
    for (const n of ["eye", "side", "top", "back", "lens", "time", "theme"])
      uniforms[n] = loc(n);
    for (const n of ["pos", "normal", "tint", "info"])
      gl.enableVertexAttribArray(gl.getAttribLocation(program, n));
    const attributes = ["pos", "normal", "tint", "info"].map((n) =>
      gl.getAttribLocation(program, n),
    );
    const mesh = gl.createBuffer(),
      live = gl.createBuffer(),
      meshCount = geometry.length / 12;
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh);
    gl.bufferData(gl.ARRAY_BUFFER, geometry, gl.STATIC_DRAW);
    const textures = [
      "sky",
      "plaque",
      "letters",
      "personal",
      "smallPlaque",
    ].map((name, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.uniform1i(loc(name), i);
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      for (const par of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
        gl.texParameteri(gl.TEXTURE_2D, par, gl.CLAMP_TO_EDGE);
      for (const par of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
        gl.texParameteri(gl.TEXTURE_2D, par, gl.LINEAR);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        1,
        1,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        new Uint8Array([219, 242, 255, 255]),
      );
      return tex;
    });
    const uploaded = [false, false];
    let lastID = -1,
      lastBody = "";
    function upload(id, source) {
      if (!source || !source.width || source.complete === false) return;
      gl.activeTexture(gl.TEXTURE0 + id);
      gl.bindTexture(gl.TEXTURE_2D, textures[id]);
      if (id >= 2) {
        const pixels = source
          .getContext("2d")
          .getImageData(0, 0, 512, 512).data;
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          512,
          512,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          new Uint8Array(pixels.buffer),
        );
      } else
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          source,
        );
      if (id >= 2) {
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(
          gl.TEXTURE_2D,
          gl.TEXTURE_MIN_FILTER,
          gl.LINEAR_MIPMAP_LINEAR,
        );
      }
      uploaded[id] = true;
    }
    function bind(b) {
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      attributes.forEach((a, i) =>
        gl.vertexAttribPointer(a, 3, gl.FLOAT, false, 48, i * 12),
      );
    }
    // Keep the focused pendant at full resolution over a soft, reduced-resolution scene.
    const frame = gl.createFramebuffer(),
      depth = gl.createRenderbuffer(),
      scene = gl.createTexture();
    const W = gl.drawingBufferWidth,
      H = gl.drawingBufferHeight,
      bw = Math.ceil(W / 5),
      bh = Math.ceil(H / 5);
    gl.activeTexture(gl.TEXTURE5);
    gl.uniform1i(loc("scene"), 5);
    gl.bindTexture(gl.TEXTURE_2D, scene);
    for (const par of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, par, gl.CLAMP_TO_EDGE);
    for (const par of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, par, gl.LINEAR);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      bw,
      bh,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null,
    );
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      scene,
      0,
    );
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, bw, bh);
    gl.framebufferRenderbuffer(
      gl.FRAMEBUFFER,
      gl.DEPTH_ATTACHMENT,
      gl.RENDERBUFFER,
      depth,
    );
    const supported =
      gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    const blur = loc("blur");
    let focusing = false;
    function begin(camera, time, theme, id, d, body) {
      focusing = supported && id != null && d < 5;
      gl.activeTexture(gl.TEXTURE5);
      gl.bindTexture(gl.TEXTURE_2D, textures[0]);
      gl.bindFramebuffer(gl.FRAMEBUFFER, focusing ? frame : null);
      const amount = Math.min(1, (5 - d) / 3);
      gl.uniform2f(blur, amount * 0.005, (amount * 0.005 * W) / H);

      if (!uploaded[0]) upload(0, sky);
      if (!uploaded[1]) {
        upload(1, plaque);
        if (uploaded[1] && labelCanvas) {
          // WebGL 1 needs power-of-two textures for trilinear filtering.
          try {
            const ctx = labelCanvas.getContext("2d");
            ctx.clearRect(0, 0, 512, 512);
            ctx.drawImage(plaque, 0, 0, 512, 512);
            upload(4, labelCanvas);
          } catch (e) {
            // Some native 2D contexts can't consume a WebGL Image.
            gl.uniform1i(loc("smallPlaque"), 1);
          }
        }
      }
      if ((!uploaded[2] || id !== lastID || body !== lastBody) && labelCanvas) {
        function paint(text, unit) {
          const c = labelCanvas.getContext("2d");
          c.clearRect(0, 0, 512, 512);
          c.textAlign = "center";
          c.textBaseline = "middle";
          c.fillStyle = "#593114";
          const clean = text.replace(/\s+/gu, " ").trim();
          const glyphs =
            typeof Intl !== "undefined" && Intl.Segmenter
              ? Array.from(
                  new Intl.Segmenter("zh", { granularity: "grapheme" }).segment(
                    clean,
                  ),
                  (g) => g.segment,
                )
              : Array.from(clean);
          const n = glyphs.length,
            cols = n <= 4 ? 1 : Math.ceil(Math.sqrt(n * 0.84)),
            rows = Math.ceil(n / cols);
          const dx = 382 / cols,
            dy = 398 / rows;
          c.font =
            Math.floor(Math.min(172, dx * 0.91, dy * 0.86)) +
            'px "Kaiti SC","STKaiti","KaiTi","Songti SC",serif';
          glyphs.forEach((ch, i) =>
            c.fillText(
              ch,
              256 + ((cols - 1) / 2 - Math.floor(i / rows)) * dx,
              211 + ((i % rows) - (rows - 1) / 2) * dy,
              dx * 0.96,
            ),
          );
          c.font = "40px Georgia,serif";
          c.fillStyle = "#885328";
          c.fillText("·  " + String(id + 1).padStart(5, "0") + "  ·", 256, 469);
          upload(unit, labelCanvas);
        }
        paint("如愿", 2);
        if (body || lastBody) paint(body || "如愿", 3);
        lastBody = body;
        lastID = id;
      }
      gl.viewport(0, 0, focusing ? bw : W, focusing ? bh : H);
      gl.clearColor(0.8, 0.93, 1, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.uniform1f(uniforms.time, time);
      gl.uniform1f(uniforms.theme, theme);
      for (const key of ["eye", "side", "top", "back"])
        gl.uniform3fv(uniforms[key], camera[key]);
      gl.uniform2fv(uniforms.lens, camera.lens);
    }
    function send(data) {
      bind(live);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, data.length / 12);
    }
    return {
      begin,
      send,
      pendants(data) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        send(data);
        gl.disable(gl.BLEND);
      },
      resolve(data) {
        if (!focusing) return;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, W, H);
        gl.activeTexture(gl.TEXTURE5);
        gl.bindTexture(gl.TEXTURE_2D, scene);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        send(data);
      },
      mesh() {
        bind(mesh);
        gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        gl.drawArrays(gl.TRIANGLES, 0, meshCount);
        gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      },
      blessing(data) {
        gl.disable(gl.DEPTH_TEST);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        send(data);
        gl.disable(gl.BLEND);
        gl.enable(gl.DEPTH_TEST);
      },
      lights(data) {
        gl.depthMask(false);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        send(data);
        gl.disable(gl.BLEND);
        gl.depthMask(true);
      },
      markers(data) {
        gl.disable(gl.DEPTH_TEST);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        send(data);
        gl.disable(gl.BLEND);
        gl.enable(gl.DEPTH_TEST);
      },
      destroy() {
        gl.deleteFramebuffer(frame);
        gl.deleteRenderbuffer(depth);
        gl.deleteTexture(scene);
        textures.forEach((t) => gl.deleteTexture(t));
        gl.deleteBuffer(mesh);
        gl.deleteBuffer(live);
        gl.deleteProgram(program);
      },
    };
  }
  return renderer;
})();
if (typeof module !== "undefined") module.exports = WishGL;
