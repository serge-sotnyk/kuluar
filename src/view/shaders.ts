// All the shaders. The full picture lights every pixel; the simple ones are
// lit in the vertices, and the plainest has no texture at all. Old chips of
// televisions (Mali-4xx) have only `mediump` in fragment shaders.

// `tone` keeps the brightest snow from burning out; `air` adds the haze of
// distance and the mist that lies in the valley of a morning (ML: its level, how thick).
const LIGHT = `
uniform vec3 E,S,SL,SH,FC,GC;uniform vec2 ML;uniform float fog;
vec3 tone(vec3 c){return min(c,.82)+.18*(1.-exp(-max(c-.82,0.)*4.5));}
vec3 air(vec3 c,vec3 v,float d){float f=1.-exp(-pow(d*fog,1.35));
float m=clamp((ML.x-E.y-v.y*d)*.016,0.,1.)*clamp(d*.0022-.5,0.,1.)*ML.y;
c=mix(c,FC+.05,m);return mix(c,mix(FC,GC,pow(max(dot(v,S),0.),4.)*.55),f);}`;

export const GROUND_FULL = {
  attributes: ['p', 'n', 'm'],
  vs: `attribute vec3 p;attribute vec4 n,m;uniform mat4 M;varying vec3 P,N;varying vec4 K;
void main(){P=p;N=n.xyz;K=m;gl_Position=M*vec4(p,1.);}`,
  fs: `precision highp float;
varying vec3 P,N;varying vec4 K;uniform sampler2D T;uniform vec3 SN,IC,RK;uniform float gloss;${LIGHT}
void main(){
vec3 n=normalize(N),v=P-E;float d=length(v);v/=d;
float near=exp(-d*.02),mid=exp(-d*.006),ice=K.x,l=K.z;
vec4 a=texture2D(T,P.xz*vec2(.013,.0085)),b=texture2D(T,P.xz*vec2(.052,.021)+a.xy*.12),c=texture2D(T,P.xz*.31);
vec4 r=texture2D(T,vec2(P.x*.021+P.z*.017,P.y*.05)),q=texture2D(T,vec2((P.x+P.z)*.09,P.y*.17));
float rk=smoothstep(.36,.6,K.y+(r.r-.5)*.75+(q.g-.5)*.3)*step(.02,K.y);
float ledge=smoothstep(.66,.8,n.y+(r.g-.5)*.5);rk*=1.-ledge*.85;
vec3 sn=mix(SN,IC,ice*(.45+.4*b.r));ice*=gloss;
sn*=1.-(K.w-.5)*.36;sn*=1.-.10*mid*(1.-b.r)-.05*near*c.b;
vec3 rc=RK*(.62+.75*r.r)*(.78+.5*q.r);
vec3 al=mix(sn,rc,rk);
float sm=(1.-rk);
n=normalize(n+vec3((b.r-.5)*.62*mid*(1.-ice*.75)+(a.r-.5)*.24,0.,(b.g-.5)*.34*mid+(c.r-.5)*.3*near)*sm+vec3(q.r-.5,(r.g-.5)*.6,q.b-.5)*rk*.9);
float dl=max(dot(n,S),0.);
vec3 o=al*(SH*(.56+.44*n.y)*1.06+SL*dl*l);
o+=vec3(.075,.012,.03)*l*(1.-l)*4.*sm;
vec3 h=normalize(S-v);float g=pow(max(dot(n,h),0.),mix(22.,120.,ice));
o+=SL*g*l*mix(.05,.62,ice)*sm;
o+=SL*step(.985,c.a)*near*near*l*.6*sm;
gl_FragColor=vec4(air(tone(o),v,d),1.);}`,
};

const GROUND_BAKED_VS = (textured: boolean): string => `attribute vec3 p,b;uniform mat4 M;varying vec3 C;${textured ? 'uniform vec3 O;varying vec2 U;varying float F;' : ''}${LIGHT}
void main(){vec3 v=p-E;float d=length(v);v/=d;C=air(b,v,d);${textured ? 'U=(p.xz-O.xy)*vec2(.055,.032);F=.3*exp(-d*.011);' : ''}gl_Position=M*vec4(p,1.);}`;

export const GROUND_SIMPLE = {
  attributes: ['p', 'b'],
  vs: GROUND_BAKED_VS(true),
  fs: `precision mediump float;varying vec3 C;varying vec2 U;varying float F;uniform sampler2D T;
void main(){float t=texture2D(T,U).r;gl_FragColor=vec4(C*(1.+(t-.5)*F*vec3(.95,.85,.55)),1.);}`,
};
export const GROUND_PLAIN = {
  attributes: ['p', 'b'],
  vs: GROUND_BAKED_VS(false),
  fs: `precision mediump float;varying vec3 C;void main(){gl_FragColor=vec4(C,1.);}`,
};

const PAINT_FS = `precision mediump float;varying vec3 C;void main(){gl_FragColor=vec4(C,1.);}`;
const LIT = `vec3 lit(vec3 a,vec3 n,float w,float glow){return mix(a*(SH*(.6+.4*n.y)*1.22+SL*max(dot(n,S),0.)*w),a*1.3,glow);}`;

export const THINGS = {
  attributes: ['p', 'n', 'c'],
  vs: `attribute vec3 p;attribute vec4 n,c;uniform mat4 M;varying vec3 C;${LIGHT}${LIT}
void main(){vec3 v=p-E;float d=length(v);v/=d;C=air(tone(lit(c.rgb,n.xyz,n.w,c.a)),v,d);gl_Position=M*vec4(p,1.);}`,
  fs: PAINT_FS,
};

/** Shadows, tracks, lines on the snow: a colour with transparency, a little nearer to the eye than the ground. */
export const FLAT = {
  attributes: ['p', 'n', 'c'],
  vs: `attribute vec3 p;attribute vec4 n,c;uniform mat4 M;uniform vec3 E;uniform float fade;varying vec4 C;
void main(){float d=length(p-E);C=vec4(c.rgb,c.a*(1.-smoothstep(fade*.55,fade,d)));gl_Position=M*vec4(p,1.);gl_Position.z-=.0005*gl_Position.w+.004;}`,
  fs: `precision mediump float;varying vec4 C;void main(){gl_FragColor=C;}`,
};

/** A skier: every vertex belongs to one bone; colours come from a palette. `squash` presses the figure flat onto a plane along the sunlight: its shadow. */
export const BONES = 17;
export const FIGURE = {
  attributes: ['p', 'n', 'c'],
  vs: `attribute vec3 p;attribute vec4 n,c;uniform mat4 M;uniform vec4 B[${BONES * 3}];uniform vec3 pal[8];uniform vec4 plane;uniform vec4 tint;uniform float w,ski;varying vec4 C;${LIGHT}${LIT}
void main(){int i=int(c.x*255.+.5)*3;vec4 q=vec4(p,1.);vec4 a=B[i],b=B[i+1],e=B[i+2];
vec3 P=vec3(dot(a,q),dot(b,q),dot(e,q)),N=normalize(vec3(dot(a.xyz,n.xyz),dot(b.xyz,n.xyz),dot(e.xyz,n.xyz)));
if(tint.a<0.){P-=S*((dot(plane.xyz,P)-plane.w)/dot(plane.xyz,S));C=vec4(tint.rgb,-tint.a);gl_Position=M*vec4(P,1.);gl_Position.z-=.0006*gl_Position.w+.006;}
else{vec3 v=P-E;float d=length(v);v/=d;int k=int(c.y*255.+.5);vec3 al=pal[k];float gl=k==5?ski:0.;
C=vec4(mix(air(tone(lit(al,N,w,gl)),v,d),tint.rgb,tint.a),1.);gl_Position=M*vec4(P,1.);}}`,
  fs: `precision mediump float;varying vec4 C;uniform float alpha;void main(){gl_FragColor=vec4(C.rgb,C.a*alpha);}`,
};

export const DOTS = {
  attributes: ['p', 'a'],
  vs: `attribute vec4 p;attribute float a;uniform mat4 M;uniform float z,most;varying float A;
void main(){A=a;gl_Position=M*vec4(p.xyz,1.);gl_PointSize=clamp(p.w*z/gl_Position.w,1.,most);}`,
  fs: `precision mediump float;varying float A;uniform vec3 tint;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(tint,A*(1.-smoothstep(.15,1.,d)));}`,
};

/** The sky: a dome with ready colours, always around the eye. */
export const SKY = {
  attributes: ['p', 'c'],
  vs: `attribute vec3 p,c;uniform mat4 M;uniform vec3 E;varying vec3 C;void main(){C=c;gl_Position=M*vec4(E+p*900.,1.);}`,
  fs: PAINT_FS,
};

/** Signs, names, lines of speed: flat pictures in pixels of the canvas. */
export const SPRITES = {
  attributes: ['p', 'c'],
  vs: `attribute vec4 p;attribute vec4 c;uniform vec2 size;varying vec2 U;varying vec4 C;
void main(){U=p.zw;C=c;gl_Position=vec4(p.x/size.x*2.-1.,1.-p.y/size.y*2.,0.,1.);}`,
  fs: `precision mediump float;varying vec2 U;varying vec4 C;uniform sampler2D T;void main(){gl_FragColor=texture2D(T,U)*C;}`,
};
