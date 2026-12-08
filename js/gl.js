/* WebGL-рендер нічного неба, гір, озера й північного сяйва. */
(function () {
  'use strict';

  var PREC = '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n';

  var VS_FULL = 'attribute vec2 a_p;varying vec2 v_uv;void main(){v_uv=a_p*0.5+0.5;gl_Position=vec4(a_p,0.,1.);}';

  var VS_RIB = [
    'precision highp float;',
    'attribute vec2 a_base; attribute vec3 a_suv;',
    'uniform float u_time,u_height,u_seed,u_aspect,u_grow,u_speed,u_resy;',
    'uniform vec4 u_fold;',
    'varying vec3 v_suv; varying float v_taper; varying float v_dpx;',
    'void main(){',
    ' float s=a_suv.x, u=a_suv.y, v=a_suv.z, t=u_time*u_speed;',
    ' vec2 b=a_base;',
    ' b.x += 0.006*sin(s*4.0+t*0.29+u_seed)/u_aspect;',
    ' b.y += 0.012*sin(s*4.3+t*0.31+u_seed*6.0)+0.007*sin(s*9.7-t*0.43+u_seed*3.0);',
    ' float q1=(u-u_fold.x)/u_fold.z; float q2=(u-u_fold.y)/u_fold.z;',
    ' b.y += u_fold.w*(exp(-q1*q1)+0.7*exp(-q2*q2))*(0.6+0.4*sin(t*0.37+u_seed*4.0));',
    ' float taper=smoothstep(0.0,0.18,u)*(1.0-smoothstep(0.82,1.0,u));',
    ' float g=u_grow*u_grow*(3.0-2.0*u_grow);',
    ' float hm=0.85+0.18*sin(s*2.7+t*0.12+u_seed)+0.1*sin(s*6.1-t*0.09+u_seed*2.0);',
    ' float h=u_height*mix(0.12,1.0,g)*hm*mix(0.2,1.0,taper);',
    ' vec2 p=b+vec2(max(v,0.0)*h*0.12*sin(s*3.0+t*0.21+u_seed*2.0)/u_aspect, -v*h);',
    ' v_suv=a_suv; v_taper=taper; v_dpx=-v*h*u_resy;',
    ' gl_Position=vec4(p.x*2.0-1.0, 1.0-p.y*2.0, 0.0, 1.0);',
    '}'
  ].join('\n');

  // М'яка світна стрічка: яскравіший низ, ореол навколо, рідкі широкі розмиті промені
  var FS_RIB = PREC + [
    'varying vec3 v_suv; varying float v_taper; varying float v_dpx;',
    'uniform vec3 u_col; uniform float u_int,u_seed,u_time,u_grow,u_detail,u_out,u_speed,u_rayf,u_thick;',
    'float h11(float n){return fract(sin(n*12.9898+u_seed*7.13)*43758.5453);}',
    'float n11(float x){float i=floor(x);float f=fract(x);f=f*f*(3.0-2.0*f);return mix(h11(i),h11(i+1.0),f);}',
    'void main(){',
    ' float s=v_suv.x, u=v_suv.y, v=v_suv.z, t=u_time*u_speed;',
    // рідкі широкі промені (~1 на 60 px), плавні, повільно пливуть
    ' float rA=n11(s*u_rayf+t*0.16);',
    ' float rB=n11(s*u_rayf*0.43-t*0.1+3.0);',
    ' float rays=smoothstep(0.2,0.95,rA*0.65+rB*0.35);',
    ' float shim=0.9+0.1*sin(u_time*1.1+s*6.0+u_seed);',
    ' float up=max(v,0.0);',
    ' float top=mix(0.55,1.0,rays);',
    ' float body=exp(-up*2.0/top)*(1.0-smoothstep(top*0.4,top,up));',
    ' body*=(0.6+0.4*rays)*shim;',
    ' float edge=exp(-up/(0.08*u_thick));',
    ' float dpx=max(v_dpx,0.0);',
    ' float sq=dpx/(11.0*u_thick);',
    ' float below=exp(-sq*sq);',
    ' float halo=exp(-dpx/(22.0*u_thick));',
    ' float aI=0.6*edge+0.6*body+0.08*(1.0-smoothstep(0.0,0.6,up));',
    ' float I=v>=0.0 ? aI : aI*(0.85*below+0.15*halo);',
    ' I*=0.8+0.2*n11(s*2.2+t*0.05+u_seed*5.0);',
    ' float rv=1.0-smoothstep(u_grow*0.62-0.08,u_grow*0.62+0.02,abs(u-0.5));',
    ' float g=u_grow*u_grow*(3.0-2.0*u_grow);',
    ' vec3 c=mix(u_col*1.15,u_col,smoothstep(0.0,0.2,up));',
    ' gl_FragColor=vec4(c*I*u_int*v_taper*rv*g*u_out,1.0);',
    '}'
  ].join('\n');

  var FS_DOWN = PREC + [
    'varying vec2 v_uv; uniform sampler2D u_tex; uniform vec2 u_texel;',
    'void main(){vec2 o=u_texel*0.5;',
    ' vec3 c=texture2D(u_tex,v_uv+vec2(-o.x,-o.y)).rgb+texture2D(u_tex,v_uv+vec2(o.x,-o.y)).rgb+texture2D(u_tex,v_uv+vec2(-o.x,o.y)).rgb+texture2D(u_tex,v_uv+vec2(o.x,o.y)).rgb;',
    ' gl_FragColor=vec4(c*0.25,1.0);}'
  ].join('\n');

  var FS_BLUR = PREC + [
    'varying vec2 v_uv; uniform sampler2D u_tex; uniform vec2 u_dir;',
    'void main(){',
    ' vec3 c=texture2D(u_tex,v_uv).rgb*0.227;',
    ' c+=(texture2D(u_tex,v_uv+u_dir*1.385).rgb+texture2D(u_tex,v_uv-u_dir*1.385).rgb)*0.316;',
    ' c+=(texture2D(u_tex,v_uv+u_dir*3.231).rgb+texture2D(u_tex,v_uv-u_dir*3.231).rgb)*0.070;',
    ' gl_FragColor=vec4(c,1.0);}'
  ].join('\n');

  var FS_COMP = PREC + [
    'varying vec2 v_uv;',
    'uniform sampler2D u_aur; uniform sampler2D u_bloom; uniform sampler2D u_mtn;',
    'uniform vec2 u_res; uniform float u_time,u_inv,u_hz,u_detail,u_px;',
    'float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}',
    'float n2(vec2 p){vec2 i=floor(p);vec2 f=fract(p);f=f*f*(3.0-2.0*f);',
    ' return mix(mix(h21(i),h21(i+vec2(1.0,0.0)),f.x),mix(h21(i+vec2(0.0,1.0)),h21(i+vec2(1.0,1.0)),f.x),f.y);}',
    'float fbm(vec2 p){float s=0.0;float a=0.5;for(int i=0;i<4;i++){if(float(i)>1.0+2.0*u_detail)break;s+=a*n2(p);p=p*2.03+vec2(1.7,9.2);a*=0.5;}return s;}',
    'vec3 star(vec2 q,float sc,float thr,float seed){',
    ' vec2 g=q*sc; vec2 id=floor(g); vec2 f=fract(g);',
    ' float h=h21(id+seed);',
    ' if(h<thr) return vec3(0.0);',
    ' vec2 pos=vec2(h21(id+seed+3.7),h21(id+seed+9.1))*0.6+0.2;',
    ' float d=length(f-pos)/sc*u_res.y;',
    ' float b=h21(id+seed+1.3);',
    ' float rr=(0.55+1.1*b*b)*u_px;',
    ' float core=exp(-d*d/(rr*rr));',
    ' float tw=0.6+0.4*sin(u_time*(0.7+2.6*h21(id+seed+5.5))+h*60.0);',
    ' vec3 tint=mix(vec3(0.75,0.85,1.0),vec3(1.0,0.93,0.82),h21(id+seed+7.7));',
    ' return tint*core*tw*(0.3+1.0*b*b);',
    '}',
    'vec3 sky(vec2 p,float refl){',
    ' float asp=u_res.x/u_res.y; vec2 q=vec2(p.x*asp,p.y);',
    ' float yy=clamp(p.y/u_hz,0.0,1.0);',
    ' vec3 c=mix(vec3(0.027,0.043,0.122),vec3(0.078,0.125,0.29),yy*yy*0.55+yy*0.45);',
    ' vec2 a=vec2(-0.1,0.66); vec2 ab=vec2(asp+0.2,-0.62);',
    ' float tt=clamp(dot(q-a,ab)/dot(ab,ab),0.0,1.0); float d=length(q-a-ab*tt);',
    ' float mwm=exp(-d*d/0.011);',
    ' float mw=mwm*(0.3+0.7*fbm(q*3.5+3.1));',
    ' float dust=fbm(q*8.0+11.0);',
    ' c+=vec3(0.45,0.5,0.68)*mw*0.17*(1.0-0.65*smoothstep(0.45,0.7,dust)*mwm);',
    ' vec3 st=star(q,52.0,0.885-mwm*0.05,0.0);',
    ' if(u_detail>0.3) st+=star(q,125.0,0.955-mwm*0.1,17.0)*0.6;',
    ' c+=st*smoothstep(1.0,0.72,yy)*(1.0-refl*0.55);',
    ' return c;',
    '}',
    'float rdec(vec4 t){return (t.r*255.0*256.0+t.g*255.0)/65535.0;}',
    'float rid(float i0,float f,float row){float N=512.0;float y=(row+0.5)/3.0;',
    ' return mix(rdec(texture2D(u_mtn,vec2((i0+0.5)/N,y))),rdec(texture2D(u_mtn,vec2((min(i0+1.0,N-1.0)+0.5)/N,y))),f);}',
    'vec3 ridges(float x){float fx=clamp(x,0.0,1.0)*511.0;float i0=floor(fx);float f=fx-i0;',
    ' return vec3(rid(i0,f,0.0),rid(i0,f,1.0),rid(i0,f,2.0));}',
    'vec3 mtns(vec2 p,vec3 c,vec3 bl){',
    ' vec3 r=ridges(p.x);',
    ' float aa=1.2/u_res.y;',
    ' c=mix(c,vec3(0.06,0.08,0.17)+bl*0.12,smoothstep(r.r-aa,r.r+aa,p.y));',
    ' c=mix(c,vec3(0.03,0.04,0.095)+bl*0.05,smoothstep(r.g-aa,r.g+aa,p.y));',
    ' float inN=smoothstep(r.b-aa,r.b+aa,p.y);',
    ' vec3 rimc=texture2D(u_bloom,vec2(p.x,1.0-(r.b-0.07))).rgb*u_inv*0.55;',
    ' float rim=exp(-max(p.y-r.b,0.0)*u_res.y/(3.5*u_px));',
    ' c=mix(c,vec3(0.008,0.01,0.022)+rimc*rim*1.1,inN);',
    ' return c;',
    '}',
    'vec3 glow(vec3 b){float m=max(b.r,max(b.g,b.b));return b*max(m-0.04,0.0)/max(m,0.001);}',
    'void main(){',
    ' vec2 p=vec2(v_uv.x,1.0-v_uv.y);',
    ' vec3 c;',
    ' if(p.y<u_hz){',
    '  vec3 au=texture2D(u_aur,v_uv).rgb*u_inv; vec3 bl=texture2D(u_bloom,v_uv).rgb*u_inv;',
    '  c=sky(p,0.0)+au+glow(bl)*0.58;',
    '  c=mtns(p,c,bl);',
    ' } else {',
    '  float d=p.y-u_hz; float k=d/(1.0-u_hz); float css=u_res.y/u_px;',
    '  float w1=sin(d*css*0.35+u_time*1.3+p.x*8.0);',
    '  float w2=sin(d*css*0.13-u_time*0.9+p.x*23.0);',
    '  vec2 rp=vec2(p.x+(w1*0.6+w2*0.4)*0.0028*(0.3+k*2.5), u_hz-d*0.98+w2*0.0012*k);',
    '  rp.y=max(rp.y,0.0);',
    '  vec2 rt=vec2(rp.x,1.0-rp.y);',
    '  vec3 bl=texture2D(u_bloom,rt).rgb*u_inv;',
    '  vec2 ra=vec2(rp.x,1.0-max(u_hz-d*2.1,0.02));',
    '  vec3 au=texture2D(u_aur,ra).rgb*u_inv; vec3 ab=texture2D(u_bloom,ra).rgb*u_inv;',
    '  vec3 ar=mix(au,ab,0.55)*1.25;',
    '  vec3 rc=mtns(rp,sky(rp,1.0)*0.85+ar,bl);',
    '  vec3 water=mix(vec3(0.03,0.05,0.12),vec3(0.008,0.012,0.03),k);',
    '  c=water+rc*0.4*(1.0-k*0.2)+ar*0.14;',
    '  c+=vec3(0.5,0.6,0.8)*0.05*exp(-d*css/2.0);',
    ' }',
    ' float mx=max(c.r,max(c.g,c.b));',
    ' if(mx>0.8){ c*=(0.8+0.2*(1.0-exp(-(mx-0.8)/0.2)))/mx; }',
    ' c+=(h21(gl_FragCoord.xy+fract(u_time))-0.5)/255.0;',
    ' gl_FragColor=vec4(c,1.0);',
    '}'
  ].join('\n');

  var QUALITY = [
    { dpr: 1.5, aur: 1.0, bloomDiv: 4, detail: 1.0, iters: 2 },
    { dpr: 1.0, aur: 0.6, bloomDiv: 4, detail: 0.5, iters: 1 },
    { dpr: 0.75, aur: 0.45, bloomDiv: 6, detail: 0.0, iters: 1 }
  ];

  function GLR(canvas, onLost) {
    var opts = { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, preserveDrawingBuffer: false };
    var gl = null, gl2 = false;
    try { gl = canvas.getContext('webgl2', opts); gl2 = !!gl; } catch (e) { gl = null; }
    if (!gl) {
      try { gl = canvas.getContext('webgl', opts) || canvas.getContext('experimental-webgl', opts); } catch (e2) { gl = null; }
    }
    if (!gl) throw new Error('WebGL недоступний');
    this.gl = gl; this.gl2 = gl2; this.canvas = canvas;
    this.kind = 'webgl';
    this.level = 0; this.q = QUALITY[0];
    this.ribbons = []; this.cssW = 1; this.cssH = 1;
    var self = this;
    canvas.addEventListener('webglcontextlost', function (e) {
      e.preventDefault();
      self.lost = true;
      if (onLost) onLost();
    }, false);

    this.pRib = this.prog(VS_RIB, FS_RIB, ['a_base', 'a_suv']);
    this.pDown = this.prog(VS_FULL, FS_DOWN, ['a_p']);
    this.pBlur = this.prog(VS_FULL, FS_BLUR, ['a_p']);
    this.pComp = this.prog(VS_FULL, FS_COMP, ['a_p']);

    this.tri = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.tri);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    this.vbo = gl.createBuffer();

    this.detectFormat();
    this.makeMountains();
  }

  GLR.prototype.prog = function (vs, fs, attrs) {
    var gl = this.gl;
    function sh(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    }
    var p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    attrs.forEach(function (a, i) { gl.bindAttribLocation(p, i, a); });
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    var n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS), u = {};
    for (var i = 0; i < n; i++) {
      var info = gl.getActiveUniform(p, i);
      u[info.name] = gl.getUniformLocation(p, info.name);
    }
    return { p: p, u: u };
  };

  GLR.prototype.detectFormat = function () {
    var gl = this.gl, self = this;
    var cands = [];
    if (this.gl2) {
      if (gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')) {
        cands.push({ ifmt: gl.RGBA16F, type: gl.HALF_FLOAT, out: 1 });
      }
    } else {
      var hf = gl.getExtension('OES_texture_half_float');
      var hfl = gl.getExtension('OES_texture_half_float_linear');
      gl.getExtension('EXT_color_buffer_half_float');
      if (hf && hfl) cands.push({ ifmt: gl.RGBA, type: hf.HALF_FLOAT_OES, out: 1 });
    }
    cands.push({ ifmt: gl.RGBA, type: gl.UNSIGNED_BYTE, out: 0.5 });
    for (var i = 0; i < cands.length; i++) {
      self.fmt = cands[i];
      var t = self.target(4, 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
      var ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      self.freeTarget(t);
      if (ok) return;
    }
  };

  GLR.prototype.target = function (w, h) {
    var gl = this.gl, f = this.fmt;
    var tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, f.ifmt, w, h, 0, gl.RGBA, f.type, null);
    var fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { tex: tex, fb: fb, w: w, h: h };
  };
  GLR.prototype.freeTarget = function (t) {
    if (!t) return;
    this.gl.deleteTexture(t.tex);
    this.gl.deleteFramebuffer(t.fb);
  };

  GLR.prototype.makeMountains = function () {
    var gl = this.gl, N = K.MTN_N, d = new Uint8Array(N * 4 * 3);
    for (var l = 0; l < 3; l++) {
      for (var i = 0; i < N; i++) {
        var v = Math.round(Math.max(0, Math.min(1, K.RIDGES[l][i])) * 65535), o = (l * N + i) * 4;
        d[o] = v >> 8; d[o + 1] = v & 255; d[o + 2] = 0; d[o + 3] = 255;
      }
    }
    this.mtn = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.mtn);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, 3, 0, gl.RGBA, gl.UNSIGNED_BYTE, d);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  };

  GLR.prototype.setQuality = function (level) {
    this.level = Math.max(0, Math.min(QUALITY.length - 1, level));
    this.q = QUALITY[this.level];
    this.resize(this.cssW, this.cssH);
  };

  GLR.prototype.resize = function (cssW, cssH) {
    this.cssW = cssW; this.cssH = cssH;
    var dpr = Math.min(window.devicePixelRatio || 1, this.q.dpr);
    this.px = dpr;
    this.setSize(Math.max(2, Math.round(cssW * dpr)), Math.max(2, Math.round(cssH * dpr)), this.q);
  };

  GLR.prototype.setSize = function (W, H, q) {
    var c = this.canvas;
    if (c.width !== W) c.width = W;
    if (c.height !== H) c.height = H;
    this.W = W; this.H = H;
    var aurScale = q.aur;
    if (W * H > 2600000) aurScale = Math.min(aurScale, 0.75);
    var aw = Math.max(2, Math.round(W * aurScale)), ah = Math.max(2, Math.round(H * aurScale));
    var bw = Math.max(2, Math.round(W / q.bloomDiv)), bh = Math.max(2, Math.round(H / q.bloomDiv));
    if (!this.aur || this.aur.w !== aw || this.aur.h !== ah) { this.freeTarget(this.aur); this.aur = this.target(aw, ah); }
    if (!this.bA || this.bA.w !== bw || this.bA.h !== bh) {
      this.freeTarget(this.bA); this.freeTarget(this.bB);
      this.bA = this.target(bw, bh); this.bB = this.target(bw, bh);
    }
    this.curQ = q;
  };

  GLR.prototype.setRibbons = function (list) {
    this.ribbons = list;
    var gl = this.gl, M = K.M, data = new Float32Array(list.length * M * 2 * 5), o = 0;
    list.forEach(function (r, ri) {
      r.first = ri * M * 2;
      r.count = M * 2;
      for (var i = 0; i < M; i++) {
        var u = i / (M - 1);
        for (var k = 0; k < 2; k++) {
          data[o++] = r.pts[2 * i];
          data[o++] = r.pts[2 * i + 1];
          data[o++] = r.s[i];
          data[o++] = u;
          data[o++] = k === 0 ? -0.4 : 1.0;
        }
      }
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  };

  GLR.prototype.full = function (prog) {
    var gl = this.gl;
    gl.useProgram(prog.p);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.tri);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  };

  GLR.prototype.render = function (t, grows) {
    if (this.lost) return;
    var gl = this.gl, q = this.curQ || this.q, out = this.fmt.out, i;
    var aspect = this.W / this.H;

    // 1. Сяйво: стрічки з адитивним змішуванням
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.aur.fb);
    gl.viewport(0, 0, this.aur.w, this.aur.h);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (this.ribbons.length) {
      var P = this.pRib, U = P.u;
      gl.useProgram(P.p);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
      gl.enableVertexAttribArray(0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 20, 0);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 20, 8);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.uniform1f(U.u_time, t);
      gl.uniform1f(U.u_aspect, aspect);
      gl.uniform1f(U.u_detail, q.detail);
      gl.uniform1f(U.u_out, out);
      gl.uniform1f(U.u_resy, this.H / this.px);
      gl.uniform1f(U.u_rayf, this.H / this.px / 60);
      for (i = 0; i < this.ribbons.length; i++) {
        var r = this.ribbons[i], g = grows ? grows[i] : 1;
        if (g === undefined) g = 1;
        if (g <= 0) continue;
        gl.uniform1f(U.u_grow, g);
        gl.uniform1f(U.u_height, r.height);
        gl.uniform1f(U.u_seed, r.seed);
        gl.uniform3f(U.u_col, r.col[0], r.col[1], r.col[2]);
        gl.uniform1f(U.u_int, r.intensity);
        gl.uniform1f(U.u_speed, r.speed);
        gl.uniform4f(U.u_fold, r.fold[0], r.fold[1], r.fold[2], r.fold[3]);
        gl.uniform1f(U.u_thick, r.thick || 1);
        gl.drawArrays(gl.TRIANGLE_STRIP, r.first, r.count);
      }
      gl.disable(gl.BLEND);
      gl.disableVertexAttribArray(1);
    }

    // 2. Світіння (bloom)
    this.full(this.pDown);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bA.fb);
    gl.viewport(0, 0, this.bA.w, this.bA.h);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.aur.tex);
    gl.uniform1i(this.pDown.u.u_tex, 0);
    gl.uniform2f(this.pDown.u.u_texel, 1 / this.aur.w, 1 / this.aur.h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.full(this.pBlur);
    gl.uniform1i(this.pBlur.u.u_tex, 0);
    for (i = 0; i < q.iters; i++) {
      var sc = i + 1;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bB.fb);
      gl.bindTexture(gl.TEXTURE_2D, this.bA.tex);
      gl.uniform2f(this.pBlur.u.u_dir, sc / this.bA.w, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bA.fb);
      gl.bindTexture(gl.TEXTURE_2D, this.bB.tex);
      gl.uniform2f(this.pBlur.u.u_dir, 0, sc / this.bA.h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // 3. Небо, гори, озеро
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.W, this.H);
    var C = this.pComp;
    this.full(C);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.aur.tex);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.bA.tex);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.mtn);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(C.u.u_aur, 0);
    gl.uniform1i(C.u.u_bloom, 1);
    gl.uniform1i(C.u.u_mtn, 2);
    gl.uniform2f(C.u.u_res, this.W, this.H);
    gl.uniform1f(C.u.u_time, t);
    gl.uniform1f(C.u.u_inv, 1 / out);
    gl.uniform1f(C.u.u_hz, K.HZ);
    gl.uniform1f(C.u.u_detail, q.detail);
    gl.uniform1f(C.u.u_px, this.px);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  // Рендер у високій якості для PNG; draw(canvas) викликається одразу після кадру
  GLR.prototype.snapshot = function (w, h, t, grows, draw) {
    var saved = { px: this.px };
    var maxV = this.gl.getParameter(this.gl.MAX_VIEWPORT_DIMS);
    var k = Math.min(1, maxV[0] / w, maxV[1] / h);
    w = Math.floor(w * k); h = Math.floor(h * k);
    this.px = h / this.cssH;
    this.setSize(w, h, QUALITY[0]);
    this.render(t, grows);
    draw(this.canvas);
    this.px = saved.px;
    this.resize(this.cssW, this.cssH);
    this.render(t, grows);
  };

  window.createGLRenderer = function (canvas, onLost) {
    try {
      return new GLR(canvas, onLost);
    } catch (e) {
      if (window.console) console.warn('WebGL off:', e && e.message);
      return null;
    }
  };
})();
