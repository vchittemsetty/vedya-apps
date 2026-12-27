// Every picture in the app is drawn by these small GPU programs. Nothing is a photo.
// World units: the short side of the screen is 1. y goes up. Colours are worked out in linear light.
const GLSL = {};

GLSL.head = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
#define PI 3.14159265
uniform vec2 uSize;            // screen in world units
uniform float uTime;
float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
vec4 h4(vec2 p){ vec4 q=fract(vec4(p.xyxy)*vec4(.1031,.1030,.0973,.1099)); q+=dot(q,q.wzxy+33.33); return fract((q.xxyz+q.yzzw)*q.zywx); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<6;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=.5; } return s; }
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,s,-s,c); }
// Where the beach begins, measured up from the bottom of the screen.
float shoreAt(float x){ return .20*uSize.y*.55+.05+.035*sin(x*2.3+.6)+.018*sin(x*5.1+2.)+.007*sin(x*13.); }
vec3 film(vec3 c){ c=max(c,0.); c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); return pow(clamp(c,0.,1.),vec3(1./2.2)); }
`;

GLSL.full = `#version 300 es
out vec2 uv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); uv=p; gl_Position=vec4(p*2.-1.,0,1); }`;

/* ---------- Made once: tiles that repeat ---------- */

// A patch of small waves: slope in xy, height in z.
GLSL.waves = `in vec2 uv; out vec4 o;
void main(){ vec2 g=vec2(0); float h=0.;
  for(int i=0;i<56;i++){ vec4 r=h4(vec2(float(i)*1.7,9.1)); float m=2.+13.*r.x*r.x; float a=r.y*2.*PI;
    vec2 k=floor(vec2(cos(a),sin(a))*m+.5); float l=max(length(k),1.); float amp=pow(l,-1.75);
    float ph=2.*PI*dot(k,uv)+r.z*2.*PI; h+=amp*sin(ph); g+=amp*k*cos(ph); }
  o=vec4(g*.62,h,1); }`;

// Sunlight bent by that patch, landing on a flat bed: real caustics, one point of light per vertex.
GLSL.lightVS = `uniform sampler2D uWaves; uniform int uN;
void main(){ vec2 c=vec2(gl_VertexID%uN,gl_VertexID/uN); vec2 p=(c+h2(c))/float(uN);
  vec2 g=textureLod(uWaves,p,0.).xy; p=fract(p-g*.021); gl_Position=vec4(p*2.-1.,0,1); gl_PointSize=1.; }`;
GLSL.lightFS = `out vec4 o; void main(){ o=vec4(.25,0,0,1); }`;

// r: caustics, g: soft noise, b: foam lace, a: fine noise. All of it repeats.
GLSL.tile = `uniform sampler2D uLight; in vec2 uv; out vec4 o;
float pn(vec2 p,float n){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec2 a=mod(i,n),b=mod(i+1.,n);
  return mix(mix(h1(a),h1(vec2(b.x,a.y)),f.x),mix(h1(vec2(a.x,b.y)),h1(b),f.x),f.y); }
float pf(vec2 p,float n){ float a=.5,s=0.; for(int i=0;i<6;i++){ s+=a*pn(p*n+float(i)*3.,n); n*=2.; a*=.5; } return s; }
float cell(vec2 p,float n){ p*=n; vec2 i=floor(p),f=fract(p); float a=9.,b=9.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 c=vec2(x,y); vec2 q=c+h2(mod(i+c,n))-f; float d=length(q); if(d<a){b=a;a=d;}else if(d<b)b=d; } return b-a; }
void main(){ float l=0.,w=0.; for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){ float g=exp(-float(x*x+y*y)*.55); w+=g; l+=g*texture(uLight,uv+vec2(x,y)/vec2(textureSize(uLight,0))).r; }
  vec2 q=uv+.035*vec2(pf(uv,4.),pf(uv+.37,4.));
  float e=1.-smoothstep(0.,.34,cell(q,9.)), e2=1.-smoothstep(0.,.38,cell(q+.21,21.));
  o=vec4(l/w*.25, pf(uv,4.), clamp(e*.75+e2*.5,0.,1.), pf(uv+.13,16.)); }`;

/* ---------- Made once per scene: what lies below and what is reflected ---------- */

GLSL.bed = `in vec2 uv; out vec4 o; uniform vec4 uRocks[6];
vec3 stoneColour(vec4 r){ vec3 c=mix(vec3(.16,.15,.13),vec3(.42,.36,.27),r.x); c=mix(c,vec3(.36,.17,.10),step(.84,r.y)*.75); c=mix(c,vec3(.10,.13,.16),step(r.y,.24)*.8); c=mix(c,vec3(.62,.58,.50),step(.93,r.z)); return c*(.65+.6*r.w); }
float stones(vec2 p,float seed,float fill,out vec4 id){ vec2 i=floor(p),f=fract(p); float best=0.; id=vec4(0);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 c=vec2(x,y); vec4 r=h4(i+c+seed); if(r.w>fill)continue; vec4 s=h4(i+c+seed+51.7);
    vec2 q=rot(r.z*6.28)*(c+.5+(r.xy-.5)*.75-f); q.y*=1.+.6*s.x; float R=.42+.24*s.y; float a=atan(q.y,q.x);
    float d=length(q)/R*(1.+.07*sin(a*2.+r.x*6.)+.05*sin(a*3.+s.z*6.)); float h=pow(max(0.,1.-d*d),.42)*R; if(h>best){best=h; id=h4(i+c+seed+17.3);} }
  return best; }
vec3 pebbles(vec2 p,float seed,float fill,vec3 under){ vec4 id,t; float h=stones(p,seed,fill,id); 
  float sh=stones(p+vec2(-.13,.17),seed,fill,t); under*=1.-.62*smoothstep(0.,.3,sh);
  if(h<=0.)return under; float e=.03; vec2 g=vec2(stones(p+vec2(e,0),seed,fill,t)-h,stones(p+vec2(0,e),seed,fill,t)-h)/e;
  g=clamp(g,-2.5,2.5)+.25*(vec2(vn(p*22.),vn(p*22.+9.))-.5);
  vec3 n=normalize(vec3(-g*.75,1)); float l=max(dot(n,normalize(vec3(-.5,.65,.75))),0.);
  vec3 c=stoneColour(id)*(.72+.5*fbm(p*9.+id.xy*40.)); float band=smoothstep(.06,.0,abs(fract(dot(rot(id.z*6.)*p,vec2(1.2,0))+.1*vn(p*4.))-.5)-.02)*step(.7,id.w); c=mix(c,vec3(.6,.57,.5),band*.45);
  c*=.28+1.05*l; return mix(under,c,smoothstep(0.,.10,h)); }
float boulder(vec2 p,vec4 k,out float edge){ vec2 q=(p-k.xy)/k.z; float a=atan(q.y,q.x); float R=1.+.10*sin(a*2.+k.w)+.07*sin(a*3.+k.w*2.3)+.04*sin(a*5.+k.w*4.)+.05*(fbm(p*9.+k.w)-.5); edge=(R-length(q))*k.z; return pow(max(0.,1.-dot(q,q)/(R*R)),.5)*k.z; }
void main(){ vec2 p=uv*uSize; vec3 c; float a=0.;
#if SCENE==0
  float edge=length((uv-vec2(.5,.5))*vec2(1.05,1.)); vec2 w=p+.02*vec2(vn(p*7.),vn(p*7.+4.));
  c=mix(vec3(.19,.155,.095),vec3(.30,.25,.155),fbm(p*5.))*(.75+.45*vn(p*210.));
  c=pebbles(w*30.,3.,.92,c); c=pebbles(w*14.,11.,.55,c); c=pebbles(w*6.3+.4,23.,.24+.2*edge,c);
  float moss=smoothstep(.47,.72,fbm(p*3.1+3.)+.10*vn(p*60.)); c=mix(c,vec3(.075,.13,.035)*(.6+.9*vn(p*90.)),moss*.62); a=1.;
#elif SCENE==1
  // Seen at a slant: stones shrink with distance.
  float y=uv.y; float z=1./(1.05-y*.86); vec2 w=vec2((p.x-.5*uSize.x)*z,z*2.6);
  c=vec3(.17,.14,.10)*(.6+.6*fbm(w*7.)); c=pebbles(w*13.,5.,.95,c); c=pebbles(w*6.,31.,.5,c); c=pebbles(w*2.9+.3,43.,.3,c); a=1.;
#elif SCENE==2
  vec2 w=vec2(p.x*1.12,p.y*.86)+.02*vec2(vn(p*6.),vn(p*6.+4.));
  c=mix(vec3(.20,.17,.115),vec3(.33,.28,.19),fbm(p*vec2(7.,2.5)))*(.75+.4*vn(p*190.));
  c=pebbles(w*26.,7.,.95,c); c=pebbles(w*12.,13.,.7,c); c=pebbles(w*5.6,29.,.42,c);
  for(int i=0;i<6;i++){ vec4 k=uRocks[i]; if(k.z<=0.)continue; float e,t; float h=boulder(p,k,e); float s=boulder(p+vec2(-.035,.045),k,t); c*=1.-.7*smoothstep(-.015,.05,t);
    if(e>-.02){ float d=.004; float hx=boulder(p+vec2(d,0),k,t),hy=boulder(p+vec2(0,d),k,t); vec2 g=clamp(vec2(hx-h,hy-h)/d,-2.,2.)+1.1*(vec2(fbm(p*26.+k.w),fbm(p*26.+k.w+7.))-.5);
      vec3 n=normalize(vec3(-g,1.)); float l=max(dot(n,normalize(vec3(-.5,.65,.75))),0.); vec3 r=mix(vec3(.07,.068,.066),vec3(.27,.255,.23),fbm(p*14.+k.w*3.));
      float m=smoothstep(.42,.62,fbm(p*11.+k.w)+.45*h/k.z-.25); r=mix(r,vec3(.060,.095,.026)*(.5+.9*fbm(p*70.)),m*.8);
      float wet=1.-smoothstep(.0,.035,e+.012*vn(p*40.)); r*=mix(1.,.36,wet); r*=.22+1.15*l; float in_=smoothstep(-.004,.004,e); c=mix(c,r,in_); a=max(a,in_); } }
#else
  float sd=p.y-shoreAt(p.x); vec2 q=p+.03*vec2(vn(p*5.),vn(p*5.+3.)); float f=fbm(p*4.);
  c=mix(vec3(.60,.44,.26),vec3(.78,.62,.41),f)*(.86+.22*vn(p*330.));
  float rp=sin((q.y+.25*vn(q*3.))*95.+5.*fbm(q*4.)); c*=1.+.10*rp*smoothstep(-.02,.18,sd);
  c=mix(c,vec3(.30,.33,.22),smoothstep(.52,.70,fbm(p*2.7+11.))*smoothstep(.35,.9,sd)*.75);
  // Small shells and pebbles, mostly near the water line.
  for(int L=0;L<2;L++){ float S=L==0?17.:34.; vec2 i=floor(p*S),g=fract(p*S)-.5; vec4 r=h4(i+float(L)*40.); if(r.w<(L==0?.055:.10)&&sd<.35){ vec2 v=rot(r.x*6.28)*(g-(r.yz-.5)*.5); 
      float d=length(v*vec2(1.,1.35+r.y*.5)); float R=.17+.08*r.z; float sh=smoothstep(R*1.35,R*.8,length(v+vec2(.05,-.06))); c*=1.-.35*sh;
      float ribs=.82+.18*sin(atan(v.y+R*.9,v.x)*26.); vec3 k=mix(vec3(.95,.82,.70),vec3(.80,.45,.34),r.y); c=mix(c,k*(L==0?ribs:.8)*(.75+.5*smoothstep(-R,R,v.y-v.x)),smoothstep(R,R*.86,d)); } }
#endif
  o=vec4(sqrt(clamp(c,0.,1.)),a); }`;

// The sky, trees and hills the water mirrors. TIME of day comes in as colours.
GLSL.sky = `in vec2 uv; out vec4 o; uniform vec3 uHigh,uLow,uSunCol; uniform vec2 uSunAt; uniform float uNight,uDusk;
float ridge(float x,float s){ float a=.5,v=0.; for(int i=0;i<7;i++){ v+=a*(1.-abs(vn(vec2(x,s))*2.-1.)); x=x*2.03+3.1; a*=.48; } return v; }
vec3 stars(vec2 p){ vec3 c=vec3(0); for(int L=0;L<3;L++){ float S=26.+float(L)*31.; vec2 i=floor(p*S),f=fract(p*S)-.5; vec4 r=h4(i+float(L)*9.); float b=step(.72,r.w)*pow(r.z,6.)*2.2; c+=b*smoothstep(.11,0.,length(f-(r.xy-.5)*.75))*mix(vec3(.7,.82,1.),vec3(1.,.85,.65),r.x); } return c; }
void main(){ vec2 p=uv*uSize; float up=(1.-uv.y); vec3 c;
  float t=pow(clamp(up*(SCENE==1?1.15:1.),0.,1.),.62); c=mix(uLow,uHigh,t);
  vec2 q=vec2(p.x,p.y*1.9); float cl=fbm(q*1.7+vec2(3.,1.)+.6*fbm(q*2.3)); float c2=fbm(q*1.7+vec2(3.06,1.13)+.6*fbm(q*2.3+.1));
  float d=smoothstep(.50,.80,cl); vec3 lit=mix(uSunCol*.62+uLow*.4,uHigh*.8+uLow*.25,clamp(.5+(c2-cl)*5.,0.,1.)); c=mix(c,lit,d*mix(.85,.25,uNight));
  vec2 sp=p-uSunAt*uSize; float sd=length(sp); c+=uSunCol*(.60*exp(-sd*sd*34.)+.17*exp(-sd*3.2))*(1.-.55*uNight);
  if(uNight>.5){ float band=exp(-pow((p.x-.5*uSize.x)*.8+(p.y-.45*uSize.y)*.55,2.)*9.); c+=vec3(.020,.026,.055)*band*(.3+1.6*pow(fbm(p*5.),2.)); c+=stars(p)*(1.-.8*d)*(.8+1.2*band);
    
#if SCENE==1
    float m=smoothstep(.058,.052,sd); vec3 moon=vec3(1.15,1.08,.92)*(.55+.7*fbm(sp*26.+4.)); c=mix(c,moon,m);
#endif
  }
#if SCENE==1
  else c+=uSunCol*8.*smoothstep(.052,.036,sd);
#endif
#if SCENE==1
  float y=uSize.y-p.y; float x=p.x/max(uSize.x,1.)*1.; float s=min(uSize.y,1.9);
  // Far shore upside down: hills first, then nearer woods.
  float m1=s*(.10+.23*pow(ridge(p.x*1.05+4.4,2.),1.6)*smoothstep(-.35,.45,abs(p.x/uSize.x-.42)+.18)); 
  float far=smoothstep(.004,-.004,y-m1), lift=y/max(m1,.01);
  // Ribs run down from the ridge; each has a sunny side and a shaded side.
  float rib=ridge(p.x*3.1+y*1.9+4.,7.)-ridge(p.x*3.1+y*1.9+4.09,7.); float rock=fbm(vec2(p.x*15.+y*8.,y*11.)); float face=smoothstep(-.16,.20,rib+.34*(rock-.48));
  vec3 hill=mix(uHigh*.30+uLow*.10,uSunCol*.20+uLow*.16,face); float snow=smoothstep(.50,.78,lift+.42*(rock-.5)); hill=mix(hill,mix(uHigh*.55+uLow*.26,uSunCol*.60+uLow*.20,face),snow); hill=mix(hill,uLow*.62+uHigh*.18,.55*exp(-y*9./s)+.10);
  c=mix(c,hill,far);
  float m2=s*(.055+.075*fbm(vec2(p.x*2.1+8.,1.))); vec3 h2c=mix(uHigh*.16,uLow*.16,.35); c=mix(c,mix(h2c,uLow*.5,.12*smoothstep(.05,.0,y)),smoothstep(.003,-.003,y-m2-.006*vn(vec2(p.x*90.,1.))));
  float tr=0.; for(int L=0;L<3;L++){ float S=26.-float(L)*5.; float gx=p.x*S+float(L)*.37,i=floor(gx); for(float k=-1.;k<=1.;k++){ vec4 r=h4(vec2(i+k,float(L)*7.+3.)); float hgt=s*(.030+.052*r.x*(.45+.8*vn(vec2((i+k)*.23,5.)))); float cx=abs(gx-(i+k+.5+(r.y-.5)*.6))/S; float yy=y/hgt; float w=(1.-yy)*.32*hgt*(.62+.38*abs(fract(yy*7.+r.z)*2.-1.))+.0008; tr=max(tr,smoothstep(.0016,-.0016,cx-w)*step(yy,1.)); } }
  vec3 wood=uHigh*.055+vec3(.004,.008,.006); c=mix(c,wood+uLow*.02,max(tr,smoothstep(.014,.008,y)));
#elif SCENE!=3
  // Branches leaning over the water, out of focus.
  float side=min(p.x,uSize.x-p.x); float top=uSize.y-p.y; float r=SCENE==0?min(length(vec2(p.x,top*.8)),length(vec2(uSize.x-p.x,p.y*.8))+.1):side*1.5+.1;
  float lf=fbm(p*6.+2.)*.6+fbm(p*17.)*.4; float tree=smoothstep(.10,-.12,r-.30-.55*(lf-.36)*1.6); c=mix(c,vec3(.010,.022,.008)*(1.+2.*lf)*(1.-.75*uNight)+uLow*.02,tree*.94);
#endif
  o=vec4(sqrt(clamp(c*.25,0.,1.)),1); }`;

/* ---------- Moving water ---------- */

// The surface: x is height, y is speed. Rings spread, bounce softly off the sides and are carried by the current.
GLSL.surface = `in vec2 uv; out vec4 o; uniform sampler2D uState,uVel,uBed; uniform float uDt,uCalm,uEdge;
uniform int uDrops,uSegs; uniform vec4 uDrop[24]; uniform vec4 uSeg[12]; uniform vec2 uSegK[12]; uniform vec4 uTide[3],uTideK[3]; uniform vec4 uVortex[2]; uniform float uTideLevel;
vec4 cubic(vec2 p,vec2 px){ vec2 q=p/px-.5,i=floor(q),f=q-i; vec2 a=f*(-.5+f*(1.-.5*f)),b=1.+f*f*(-2.5+1.5*f),c=f*(.5+f*(2.-1.5*f)),d=f*f*(-.5+.5*f); vec2 m=b+c;
  vec2 t0=(i-.5)*px,t1=(i+.5+c/m)*px,t3=(i+2.5)*px;
  return texture(uState,t1)*m.x*m.y+(texture(uState,vec2(t0.x,t1.y))*a.x*m.y+texture(uState,vec2(t3.x,t1.y))*d.x*m.y+texture(uState,vec2(t1.x,t0.y))*m.x*a.y+texture(uState,vec2(t1.x,t3.y))*m.x*d.y); }
void main(){ vec2 px=1./vec2(textureSize(uState,0)); vec2 w=uv*uSize; vec2 vel=texture(uVel,uv).xy; vec2 p=uv; vec2 s; vec2 mv=vel*uDt/uSize; float sp=length(mv/px);
  if(sp>.004){ p=uv-mv; s=cubic(p,px).xy; } else s=texture(uState,uv).xy;
#define S(i,j) texture(uState,p+vec2(i,j)*px).x
  float c=texture(uState,p).x; float lap=(4.*(S(1,0)+S(-1,0)+S(0,1)+S(0,-1))+S(1,1)+S(-1,1)+S(1,-1)+S(-1,-1)-20.*c)/6.;
  s.y+=.35*lap;
  for(int i=0;i<uDrops;i++){ vec4 d=uDrop[i]; vec2 q=w-d.xy; s.y+=d.w*exp(-dot(q,q)/(d.z*d.z)); }
  for(int i=0;i<uSegs;i++){ vec4 d=uSeg[i]; vec2 ab=d.zw-d.xy,q=w-d.xy; float t=clamp(dot(q,ab)/max(dot(ab,ab),1e-7),0.,1.); q-=ab*t; float r=uSegK[i].x; s.y+=uSegK[i].y*exp(-dot(q,q)/(r*r)); }
  for(int i=0;i<3;i++){ vec4 k=uTideK[i]; if(k.x==0.)continue; vec2 q=w-uTide[i].xy,dir=uTide[i].zw; float a=dot(q,dir),b=dot(q,vec2(-dir.y,dir.x)); a+=.35*b*b+.02*sin(b*9.); s.y+=k.x*exp(-a*a/(k.y*k.y))*smoothstep(k.z,k.z*.4,abs(b)); }
  for(int i=0;i<2;i++){ vec4 v=uVortex[i]; if(v.z<=0.)continue; vec2 q=w-v.xy; float r=length(q),R=.05+.10*v.z; float g=exp(-r*r/(R*R)); s.x=mix(s.x,-.62*v.z*g+.07*v.z*sin(atan(q.y,q.x)*2.*sign(v.w)+log(r+.02)*9.+uTime*7.)*exp(-r*2.6),.045*smoothstep(.62,.1,r)*min(v.z*2.,1.)); }
  vec2 e=min(uv,1.-uv)*uSize; float side=smoothstep(.10,0.,min(e.x,e.y));
  s.y*=uCalm*(1.-uEdge*side); s.x*=.9992; s.x+=s.y;
#if SCENE==2
  float so=texture(uBed,uv).a; s*=1.-.35*so;
#elif SCENE==3
  float dep=w.y-shoreAt(w.x)+uTideLevel; s*=mix(.90,1.,smoothstep(-.10,.10,dep));
#endif
  o=vec4(clamp(s,-1.6,1.6),0,1); }`;

// Slope and curve of the surface, ready for light.
GLSL.slope = `in vec2 uv; out vec4 o; uniform sampler2D uState;
void main(){ vec2 px=1./vec2(textureSize(uState,0));
#define T(i,j) texture(uState,uv+vec2(i,j)*px).x
  float a=T(-1,-1),b=T(0,-1),c=T(1,-1),d=T(-1,0),e=T(0,0),f=T(1,0),g=T(-1,1),h=T(0,1),i=T(1,1);
  o=vec4((c+2.*f+i-a-2.*d-g)*.125*8.,(g+2.*h+i-a-2.*b-c)*.125*8.,(4.*(b+d+f+h)+a+c+g+i-20.*e)/6.*30.,e); }`;

// The current: carried along by itself, pushed by fingers, wound up by whirlpools.
GLSL.current = `in vec2 uv; out vec4 o; uniform sampler2D uVel,uBed; uniform float uDt; uniform vec2 uFlow; uniform float uHold;
uniform int uSegs; uniform vec4 uSeg[12]; uniform vec4 uPush[12]; uniform vec4 uVortex[2]; uniform vec4 uTide[3],uTideK[3];
void main(){ vec2 w=uv*uSize; vec2 px=1./vec2(textureSize(uVel,0)),at=uv-texture(uVel,uv).xy*uDt/uSize; vec2 v=texture(uVel,at).xy*.8+.05*(texture(uVel,at+vec2(px.x,0)).xy+texture(uVel,at-vec2(px.x,0)).xy+texture(uVel,at+vec2(0,px.y)).xy+texture(uVel,at-vec2(0,px.y)).xy);
  vec2 f=uFlow; if(uFlow.y!=0.){ float x=uv.x; f*=.45+.85*pow(max(sin(PI*x),0.),.6); f.x+=uFlow.y*.22*sin(w.y*2.1+1.)*sin(PI*x); }
  v=mix(v,f,1.-exp(-uHold*uDt));
  for(int i=0;i<uSegs;i++){ vec4 d=uSeg[i]; vec2 ab=d.zw-d.xy,q=w-d.xy; float t=clamp(dot(q,ab)/max(dot(ab,ab),1e-7),0.,1.); q-=ab*t; float r=uPush[i].z; v=mix(v,uPush[i].xy,uPush[i].w*exp(-dot(q,q)/(r*r))); }
  for(int i=0;i<3;i++){ vec4 k=uTideK[i]; if(k.x==0.)continue; vec2 q=w-uTide[i].xy,dir=uTide[i].zw; float a=dot(q,dir),b=dot(q,vec2(-dir.y,dir.x)); a+=.35*b*b; v+=dir*uDt*1.1*k.w*exp(-a*a/.02)*smoothstep(k.z,k.z*.4,abs(b)); }
  for(int i=0;i<2;i++){ vec4 k=uVortex[i]; if(k.z<=0.)continue; vec2 q=w-k.xy; float r=length(q)+1e-4,R=.07+.13*k.z; float sp=k.w*(r/R)*exp(.5-.5*pow(r/R,1.15)); vec2 n=q/r; vec2 g=vec2(-n.y,n.x)*sp-n*abs(sp)*.16; v=mix(v,g,min(1.,uDt*6.*min(k.z*2.5,1.))*smoothstep(R*5.5,R*2.,r)); }
#if SCENE==2
  v*=1.-smoothstep(.2,.8,texture(uBed,uv).a);
#endif
  o=vec4(clamp(v,-2.5,2.5),0,1); }`;
GLSL.diverge = `in vec2 uv; out vec4 o; uniform sampler2D uVel;
void main(){ vec2 px=1./vec2(textureSize(uVel,0)); o=vec4(.5*(texture(uVel,uv+vec2(px.x,0)).x-texture(uVel,uv-vec2(px.x,0)).x+texture(uVel,uv+vec2(0,px.y)).y-texture(uVel,uv-vec2(0,px.y)).y),0,0,1); }`;
GLSL.pressure = `in vec2 uv; out vec4 o; uniform sampler2D uP,uDiv;
void main(){ vec2 px=1./vec2(textureSize(uP,0)); o=vec4((texture(uP,uv+vec2(px.x,0)).x+texture(uP,uv-vec2(px.x,0)).x+texture(uP,uv+vec2(0,px.y)).x+texture(uP,uv-vec2(0,px.y)).x-texture(uDiv,uv).x)*.25,0,0,1); }`;
GLSL.project = `in vec2 uv; out vec4 o; uniform sampler2D uP,uVel;
void main(){ vec2 px=1./vec2(textureSize(uP,0)); vec2 g=.5*vec2(texture(uP,uv+vec2(px.x,0)).x-texture(uP,uv-vec2(px.x,0)).x,texture(uP,uv+vec2(0,px.y)).x-texture(uP,uv-vec2(0,px.y)).x); o=vec4(texture(uVel,uv).xy-g,0,1); }`;

// Foam in x, and in y the living light that wakes at night.
GLSL.foam = `in vec2 uv; out vec4 o; uniform sampler2D uFoam,uVel,uSlope,uBed,uTile; uniform float uDt,uFade,uFroth; uniform int uSegs,uDrops; uniform vec4 uSeg[12],uPush[12],uDrop[24]; uniform vec4 uVortex[2];
void main(){ vec2 w=uv*uSize; vec2 v=texture(uVel,uv).xy; vec2 f=texture(uFoam,uv-v*uDt/uSize).xy; vec4 s=texture(uSlope,uv);
  f.x*=exp(-uDt*uFade); f.y*=exp(-uDt*.85);
  float steep=dot(s.xy,s.xy); f.x+=uDt*uFroth*smoothstep(.30,1.4,steep)*2.6; f.y+=uDt*smoothstep(.02,.5,steep)*2.4;
  for(int i=0;i<uSegs;i++){ vec4 d=uSeg[i]; vec2 ab=d.zw-d.xy,q=w-d.xy; float t=clamp(dot(q,ab)/max(dot(ab,ab),1e-7),0.,1.); q-=ab*t; float g=exp(-dot(q,q)/.0009),k=smoothstep(.5,2.6,length(uPush[i].xy)); f.x+=g*k*uFroth*.14; f.y+=g*.35; }
  for(int i=0;i<2;i++){ vec4 k=uVortex[i]; if(k.z<=.05)continue; vec2 q=w-k.xy; float r=length(q),a=atan(q.y,q.x)*sign(k.w); float arm=.5+.5*sin(a*3.+log(r+.01)*8.5); float R=.10+.34*k.z; f.x+=uDt*k.z*2.6*pow(arm,4.)*smoothstep(R,R*.25,r)*smoothstep(.02,.09,r)*(1.-.9*smoothstep(.45,.85,k.z)); f.y+=uDt*1.5*k.z*arm*arm*smoothstep(R,0.,r); }
#if SCENE==2
  float up=texture(uBed,uv+vec2(0,.028)/uSize).a,here=texture(uBed,uv).a; float n=texture(uTile,uv*3.+vec2(0,uTime*.2)).g; f.x+=uDt*1.15*up*(1.-here)*smoothstep(.35,.65,n)+uDt*.55*max(0.,texture(uBed,uv-vec2(0,.012)/uSize).a-here); f*=1.-here;
#endif
  o=vec4(min(f,vec2(1.3,1.6)),0,1); }`;

/* ---------- What you see ---------- */

GLSL.light = `uniform vec3 uSunCol,uAmb,uSun; uniform float uNight,uStorm,uFlash; uniform sampler2D uSlope,uTile;
vec4 soft(sampler2D t,vec2 uv){ vec2 n=vec2(textureSize(t,0)),q=uv*n-.5,i=floor(q),f=q-i; vec2 f2=f*f,f3=f2*f; vec2 a=(1.-3.*f+3.*f2-f3)/6.,b=(4.-6.*f2+3.*f3)/6.,c=(1.+3.*f+3.*f2-3.*f3)/6.,d=f3/6.; vec2 g0=a+b,g1=c+d; vec2 p0=(i-.5+b/g0)/n,p1=(i+1.5+d/g1)/n;
  return (texture(t,vec2(p0.x,p0.y))*g0.x+texture(t,vec2(p1.x,p0.y))*g1.x)*g0.y+(texture(t,vec2(p0.x,p1.y))*g0.x+texture(t,vec2(p1.x,p1.y))*g1.x)*g1.y; }
`;

GLSL.plain = `in vec2 uv; out vec4 o; uniform sampler2D uTex; void main(){ o=vec4(texture(uTex,uv).rgb,1); }`;

GLSL.water = `in vec2 uv; out vec4 o; uniform sampler2D uUnder,uBed,uSky,uWaves,uVel,uFoam; uniform vec3 uTint,uDeep; uniform vec4 uLamp[8]; uniform float uTideLevel,uWet;
vec2 small(vec2 p,float s,vec2 dir){ return texture(uWaves,p*s+dir*uTime).xy+rot(1.1)*texture(uWaves,rot(-1.1)*p*s*1.63-dir.yx*uTime*1.2+.37).xy; }
float caust(vec2 p,float s){ vec2 a=p*s+vec2(.013,.021)*uTime,b=p*s*1.13+vec2(-.019,.011)*uTime+.43; return min(texture(uTile,a).r,texture(uTile,b).r); }
vec2 flowed(vec2 p,vec2 v,float k,out float w,out vec2 q){ float a=fract(uTime*.45),b=fract(uTime*.45+.5); w=abs(1.-2.*a); q=p-v*(b-.5)*k+.37; return p-v*(a-.5)*k; }
void main(){ vec2 p=uv*uSize; vec4 s=soft(uSlope,uv); vec2 v=soft(uVel,uv).xy; float speed=length(v); v*=1./(1.+max(0.,speed-.18)*2.6);
  float w; vec2 pb; vec2 pa=flowed(p,v,1.9,w,pb); vec2 n=s.xy; vec2 amb; float body=1.,depth=.5,fres,refr,spw=1.; vec3 c;
  vec4 fm=texture(uFoam,uv); float foam=fm.x;
#if SCENE==0
  amb=small(p,.62,vec2(.010,.014))*.050+small(p,1.9,vec2(-.02,.017))*.014; depth=.75-.35*length(uv-.5); refr=.055; 
#elif SCENE==1
  float far=uv.y; amb=vec2(.55,1.)*small(p*vec2(1.,1.+far*1.6),.8,vec2(.008,.016))*mix(.022,.012,far)+small(p*vec2(1.,2.4),2.6,vec2(.012,.03))*.007; depth=.25+1.7*far; refr=.05;
#elif SCENE==2
  amb=mix(small(pa,1.05,vec2(0,.02)),small(pb,1.05,vec2(0,.02)),w)*(.055+.16*speed)+mix(small(pa,2.9,vec2(.01,.02)),small(pb,2.9,vec2(.01,.02)),w)*(.018+.07*speed); depth=.55; refr=.040;
#else
  float sh=shoreAt(p.x),sd=p.y-sh; float nn=texture(uTile,vec2(p.x*.35,uTime*.011)).g-.5; float lvl=uTideLevel+.040*sin(uTime*.62+nn*5.)+.05*nn+s.w*.10; float wd=sd+lvl; 
  // Lines of surf rolling in, breaking up as they reach the sand.
  float ph=sd*2.1+uTime*.085+.55*(texture(uTile,vec2(p.x*.22,.3+uTime*.004)).g-.5)+.05*sin(p.x*4.); float q=fract(ph),id=floor(ph); float gust=.45+.55*h1(vec2(id,3.)); float near=smoothstep(1.05,.12,sd)*smoothstep(-.02,.10,wd);
  float crest=smoothstep(.0,.05,q)*smoothstep(.32,.05,q)*gust*near; n.y+=(smoothstep(.12,.03,q)*smoothstep(0.,.03,q)*-1.+smoothstep(.10,.35,q)*smoothstep(.6,.3,q)*.35)*.55*gust*near;
  amb=mix(small(pa,.72,vec2(.006,-.02)),small(pb,.72,vec2(.006,-.02)),w)*.115+mix(small(pa,2.3,vec2(.01,-.03)),small(pb,2.3,vec2(.01,-.03)),w)*.035; amb*=smoothstep(-.02,.25,wd)*.8+.2;
  foam=max(foam,crest*1.05*smoothstep(.85,.2,sd)); foam=max(foam,smoothstep(.045,.004,wd)*.95); foam=max(foam,.62*smoothstep(.24,.0,wd)*(.55+.45*sin(uTime*.62+2.2+nn*5.))); body=smoothstep(-.001,.006,wd); depth=max(wd,0.); refr=.045*smoothstep(0.,.3,wd); 
#endif
  amb*=1.+1.8*uStorm; n+=amb; float st=length(n); n*=1./(1.+.28*st);
  vec2 off=n*refr; vec2 at=uv-off/uSize;
  vec3 u=vec3(texture(uUnder,at-off*.10/uSize).r,texture(uUnder,at).g,texture(uUnder,at+off*.10/uSize).b); u*=u;
  // Sunlight gathered by the ripples and thrown on the bed.
  float foc=1./max(.24,1.+clamp(s.z,-.72,2.)*.95); float ca;
#if SCENE==2
  ca=mix(caust(pa,1.15),caust(pb,1.15),w);
#elif SCENE==3
  ca=caust(p,1.0);
#else
  ca=caust(p-off*2.,SCENE==0?.82:1.1);
#endif
  float sunny=(1.-.86*uStorm); vec3 lit=uAmb*(.75+.0*st)+uSunCol*sunny*(.34+.62*pow(ca*1.45,2.2)+.34*(foc-1.)); 
#if SCENE==3
  lit=mix(uAmb+uSunCol*.62*sunny,lit,smoothstep(.0,.16,wd));
#endif
  c=u*lit; 
#if SCENE==3
  vec3 ab=vec3(4.6,1.05,.62); vec3 tr=exp(-ab*depth*1.15); float dk=smoothstep(.15,1.75,depth); vec3 scat=mix(uTint,uDeep,dk)*(uAmb+uSunCol*.8*sunny); c=c*tr+scat*(1.-exp(-depth*2.3));
#elif SCENE==1
  vec3 tr=exp(-vec3(2.1,1.15,.95)*depth*1.5); c=c*tr+uDeep*(uAmb+uSunCol*.6*sunny)*(1.-tr);
#else
  vec3 tr=exp(-uTint*depth); c=c*tr+uDeep*(uAmb+uSunCol*.75*sunny)*(1.-tr);
#endif
  // Relief: the side of each ripple that faces the sun is brighter.
  float rel=dot(n,-uSun.xy); c*=1.+clamp(rel,-.7,.9)*.55*sunny;
  // Mirror.
#if SCENE==1
  vec2 m=uv+n*vec2(.30,.42)/max(uSize*.8,1.); fres=mix(.30,.93,smoothstep(-.05,.62,uv.y+.12*rel)); 
#elif SCENE==3
  vec2 m=uv+n*.55; fres=.05+.20*pow(clamp(st*.9,0.,1.),1.5)+.05; fres*=smoothstep(.0,.12,depth);
#else
  vec2 m=uv+n*vec2(.42,.36)/uSize; fres=(SCENE==0?.052:.050)+.26*pow(clamp(st*.8,0.,1.),1.6);
#endif
  m=abs(m); m=1.-abs(1.-m); vec3 k=texture(uSky,m).rgb; k=k*k*4.; k*=mix(1.,.34,uStorm); c=mix(c,k,fres);
  // Glints.
  vec2 fine=texture(uWaves,p*4.3+vec2(.05,.03)*uTime).xy+texture(uWaves,p.yx*6.1-vec2(.04,.06)*uTime).xy; vec3 N=normalize(vec3(-n*1.25-fine*(SCENE==1?.035:.085)*(.35+st),1.)); vec3 H=normalize(uSun+vec3(0,0,1)); float sp=max(dot(N,H),0.); 
#if SCENE==1
  float gl=pow(sp,900.)*3.2+pow(sp,90.)*.10;
#else
  float gl=pow(sp,700.)*5.+pow(sp,60.)*.10;
#endif
  c+=uSunCol*gl*sunny*mix(1.,.8,uNight)*(SCENE==3?smoothstep(.0,.1,depth):1.);
  // Lamps afloat at night, each with a long shaking reflection.
  for(int i=0;i<8;i++){ if(uLamp[i].z<=0.)continue; vec2 d=p-uLamp[i].xy+n*.16; float r=length(d*vec2(1.,.8)); float r2=dot(d*vec2(1.5,.55),d*vec2(1.5,.55)); c+=vec3(1.,.42,.10)*uLamp[i].z*(.26*exp(-r*r*110.)+.055*exp(-r*7.)+.30*exp(-r2*90.)*smoothstep(.0,.35,st+.08)); }
  // Living light.
  float glow=fm.y*uNight; glow=glow/(1.+.75*glow); if(glow>.003){ float L=texture(uTile,mix(pa,pb,step(.5,w))*2.1).b; float spark=pow(texture(uTile,p*3.7+n*.1).a,5.)*9.; c+=(SCENE==3?vec3(.02,.55,.95):vec3(.05,.35,.42)*.35)*(glow*glow*.34+glow*(.42*L+spark*.55))*(SCENE==3?1.35:.8); }
  // Foam: lace that thins out as it fades.
  if(foam>.01){ float la=mix(texture(uTile,pa*1.55).b,texture(uTile,pb*1.55).b,w)*.72+mix(texture(uTile,pa*4.1).b,texture(uTile,pb*4.1).b,w)*.40; float fi=mix(texture(uTile,pa*3.).a,texture(uTile,pb*3.).a,w); float dn=clamp(foam,0.,1.2); float f=smoothstep(1.00-dn*.80,1.42-dn*.62,la+fi*.42)*smoothstep(.0,.30,dn); vec3 fc=vec3(.86,.93,.95)*(uAmb*1.05+uSunCol*.72*sunny)*(1.+.5*rel)*(.80+.3*fi); c=mix(c,fc,clamp(f,0.,1.)*.90); }
#if SCENE==2
  vec4 bd=texture(uBed,uv); vec3 rk=bd.rgb*bd.rgb*(uAmb+uSunCol*.85*sunny)*1.35; c=mix(c,rk,smoothstep(.35,.75,bd.a));
#elif SCENE==3
  vec3 sand=texture(uBed,uv).rgb; sand*=sand; float wet=smoothstep(-.03,.012,sd+uWet+.03*nn); sand*=mix(vec3(1.),vec3(.42,.40,.40),wet); vec3 sl=uAmb+uSunCol*.70*sunny; vec3 ds=sand*sl; vec3 k2=texture(uSky,vec2(uv.x,.5+.3*uv.y)).rgb; ds=mix(ds,k2*k2*4.*mix(1.,.4,uStorm),wet*.12); ds*=1.-.35*smoothstep(-.02,.0,wd)*(1.-body); c=mix(ds,c,body);
#endif
  c*=mix(1.,.52,uStorm); c+=vec3(.30,.36,.5)*uFlash*.35*(.4+st);
  vec2 g=uv-.5; c*=1.-.42*dot(g,g)*1.3; o=vec4(film(c*1.08)+(h1(gl_FragCoord.xy)-.5)/255.,1); }`;

// Storm clouds seen from above, winding round a clear eye.
GLSL.cloud = `in vec2 uv; out vec4 o; uniform vec4 uVortex[2]; uniform float uSpin[2]; uniform vec2 uBolt;
float dens(vec2 q,float k,float sg,float sp,out float r){ r=length(q); float a=atan(q.y,q.x)*sg; float lr=log(r+.012); float R=.18+.86*k;
  float th=a+lr*2.3-sp; vec2 t1=vec2(th/(2.*PI)*2.,lr*.34+.1),t2=vec2(th/(2.*PI)*5.+.3,lr*.95+sp*.02); vec2 t3=vec2((a+lr*1.7-sp*1.25)/(2.*PI)*9.,lr*2.1);
  float n=textureLod(uTile,t1,1.).g*.50+textureLod(uTile,t2,0.).g*.34+textureLod(uTile,t3,0.).g*.24+(textureLod(uTile,q*rot(-sg*sp*.6)*3.1,0.).a-.5)*.16; float arm=.5+.5*sin(th*2.+lr*1.4); float eye=.032+.030*k;
  float wall=exp(-pow((r-eye*2.1)/(eye*1.25),2.)); float d=n*1.35+arm*.36+wall*.20-.43-.62*smoothstep(R*.34,R*1.2,r); return smoothstep(.10,.95,d)*smoothstep(eye*.80,eye*1.55,r+.03*(n-.5)); }
void main(){ vec2 p=uv*uSize; vec3 c=vec3(0); float A=0.;
  for(int i=0;i<2;i++){ vec4 v=uVortex[i]; float k=smoothstep(.46,1.,v.z); if(k<=0.)continue; vec2 q=p-v.xy; float r,r2; float sg=sign(v.w); float d=dens(q,k,sg,uSpin[i],r); if(d<=.002)continue;
    float d2=dens(q+vec2(-.022,.028),k,sg,uSpin[i],r2); float l=clamp(.50+(d-d2)*2.6+.25*(d-.5),.06,1.25); float rr=length(q),ey=.032+.030*k; l*=mix(.45+.55*smoothstep(-.2,.6,dot(q/rr,uSun.xy)*-1.),1.,smoothstep(ey*1.2,ey*2.6,rr)); vec3 lit=mix(uAmb*.55+vec3(.02),uAmb*.75+uSunCol*.62,l)*(.40+.46*d); lit=mix(lit,vec3(.35,.4,.5)*.35,.25*(1.-uNight));
    lit+=vec3(.75,.82,1.)*uFlash*1.6*exp(-dot(p-uBolt,p-uBolt)*14.)*d; float al=d*mix(.0,.93,smoothstep(0.,.35,k)); c=mix(c,lit,al/(A+al-A*al+1e-4)); A=A+al-A*al; }
  if(A<=.002)discard; o=vec4(film(c)*A,A); }`;

/* ---------- Things that swim and float ---------- */

GLSL.fishVS = `uniform vec4 uAt; uniform vec4 uLook; uniform vec2 uShade; out vec2 q; 
// uAt: place, heading, length. uLook: swim phase, bend, seed, kind.
void main(){ int i=gl_VertexID/2; float s=float(i)/22.; float side=float(gl_VertexID&1)*2.-1.; q=vec2(s,side); float L=uAt.w; float x=(.42-s)*L; float am=(.018+.105*s*s)*L; float y=sin(uLook.x-s*4.3)*am+uLook.y*L*s*s*.55; float dy=cos(uLook.x-s*4.3)*am*4.3+uLook.y*L*s*1.1; vec2 t=normalize(vec2(-L,dy)); vec2 nn=vec2(-t.y,t.x); vec2 p=vec2(x,y)+nn*side*L*.24; float c=cos(uAt.z),k=sin(uAt.z); p=mat2(c,k,-k,c)*p+uAt.xy+uShade; gl_Position=vec4(p/uSize*2.-1.,0,1); }`;
GLSL.fishFS = `in vec2 q; out vec4 o; uniform vec4 uLook; uniform vec2 uShade;
float bodyW(float s){ return s<.8? .098*pow(sin(PI*pow(clamp(s/.86,0.,1.),.62)),.75)+.010:.0; }
void main(){ float s=q.x,y=q.y*.24,ay=abs(y); float aa=.006; float bw=bodyW(s); float body=smoothstep(aa,-aa,ay-bw)*smoothstep(.0,.012,s);
  float tw=smoothstep(.72,1.,s); float fork=.030+.15*pow(tw,.8); float tail=smoothstep(.71,.76,s)*smoothstep(aa*1.6,-aa,ay-fork)*smoothstep(1.0,.965,s+.13*(1.-smoothstep(0.,.09,ay)))*(.55+.25*sin(ay*240.+s*9.));
  vec2 f=vec2(s-.30,ay-.075); f=rot(-.95)*f; float pec=smoothstep(1.,.82,length((f-vec2(.055,.0))/vec2(.072,.030)))*(.55+.25*sin(f.y*420.)); vec2 g=rot(-.8)*vec2(s-.56,ay-.055); float pel=smoothstep(1.,.8,length((g-vec2(.032,0.))/vec2(.042,.018)))*.55;
  float fin=max(tail,max(pec,pel)); float a=max(body,fin*.8);
  if(uShade!=vec2(0)){ o=vec4(0,0,0,a*.34); if(a<.01)discard; return; }
  if(a<.01)discard; float sd=uLook.z; vec3 white=vec3(.90,.86,.78),red=vec3(.86,.20,.035); float kind=uLook.w; vec3 c;
  float bl=vn(vec2(s*5.5+sd*7.,y*9.+sd*3.))+.35*vn(vec2(s*13.+sd,y*22.)); 
  if(kind<.5)c=mix(white,red,smoothstep(.58,.66,bl)); else if(kind<1.5)c=mix(vec3(.93,.43,.045),vec3(1.,.66,.16),smoothstep(.02,.09,ay)); else if(kind<2.5){ c=mix(white,red,smoothstep(.62,.70,bl)); c=mix(c,vec3(.02,.02,.025),smoothstep(.72,.78,vn(vec2(s*8.+sd*11.,y*14.+4.)))); } else c=mix(vec3(.10,.15,.13),vec3(.50,.56,.50),smoothstep(.02,.085,ay));
  float r=clamp(ay/max(bw,.001),0.,1.); vec3 b=c*(1.12-.62*r*r); b*=1.-.16*smoothstep(.5,1.,sin(s*150.)*sin((y+.5)*170.))*smoothstep(.2,.3,s); b*=1.-.25*smoothstep(.012,.0,ay)*step(.16,s)*step(s,.7); b+=.10*smoothstep(.45,0.,r)*smoothstep(.1,.35,s);
  float eye=smoothstep(.013,.009,length(vec2(s-.085,ay-bodyW(.085)*.72))); b=mix(b,vec3(.01),eye); vec3 fc=mix(c,white,.35)*.85; a*=.96; o=vec4(sqrt(clamp(mix(fc,b,body),0.,1.)*vec3(.80,.86,.80))*a,a); }`;

// Kinds: 0 lily pad, 1 lotus, 2 leaf, 3 lamp.
GLSL.floatVS = `uniform vec4 uAt; uniform vec4 uLook; uniform vec2 uShade; uniform sampler2D uSlopeV; out vec2 q; out vec2 tilt; 
void main(){ vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vec4 s=textureLod(uSlopeV,uAt.xy/uSize,0.); tilt=clamp(s.xy,-1.,1.); q=c; float k=cos(uAt.z),l=sin(uAt.z); vec2 p=mat2(k,l,-l,k)*c*uAt.w; 
  p*=1.+.16*clamp(s.w,-1.,1.); p*=1.-.10*abs(tilt); p+=uAt.xy+tilt*-.012+uShade; gl_Position=vec4(p/uSize*2.-1.,0,1); }`;
GLSL.floatFS = `in vec2 q; in vec2 tilt; out vec4 o; uniform vec4 uAt; uniform vec4 uLook; uniform vec2 uShade;
float petal(vec2 p,float n,float off,float len,float wid,out float along,out float across){ float a=atan(p.y,p.x)+off,r=length(p); float st=2.*PI/n; float k=mod(a+st*.5,st)-st*.5; vec2 e=r*vec2(cos(k),sin(k)); along=e.x/len; float w=wid*pow(max(sin(PI*clamp(along*.88+.10,0.,1.)),0.),.8)*(1.-.35*smoothstep(.6,1.,along)); across=e.y/max(w,1e-3); return smoothstep(.02,-.012,abs(e.y)-w)*step(along,1.02)*step(0.,along); }
void main(){ float kind=uLook.x,sd=uLook.y; float r=length(q),a=atan(q.y,q.x); vec3 c=vec3(0); float A=0.; vec3 L=uAmb+uSunCol*.85*(1.-.8*uStorm); mat2 back=rot(-uAt.z); vec2 sun=back*uSun.xy; float sh=1.+dot(tilt,-uSun.xy)*.9;
  if(kind<.5){ float R=.93+.018*sin(a*7.+sd*9.)+.012*sin(a*13.+sd); float notch=abs(a)-(.17+.12*r*(.6+.4*sin(sd*5.))); A=smoothstep(R+.012,R-.012,r)*smoothstep(-.02,.02,notch*r+.0); 
    float v=abs(fract((a+PI)/(2.*PI)*17.)-.5)*2.; float vein=smoothstep(.10*(1.2-r)+.02,.0,(1.-v)*r*.36); float v2=smoothstep(.05,.0,abs(abs(fract((a+PI)/(2.*PI)*34.)-.5)*2.-1.)*r*.4)*smoothstep(.45,.7,r); 
    c=mix(vec3(.030,.098,.022),vec3(.075,.175,.036),fbm(q*2.3+sd*9.)); c=mix(c,vec3(.15,.26,.075),vein*.5+v2*.18); c*=.80+.30*fbm(q*11.+sd); c=mix(c,vec3(.25,.12,.035),smoothstep(.86,.95,r)*.55+smoothstep(.70,.86,fbm(q*3.+sd*21.))*.6); 
    float dome=dot(normalize(q+1e-4),sun)*smoothstep(.2,1.,r)*.16; float rim=smoothstep(.87,.93,r); c*=sh*(1.+dome+rim*dot(normalize(q),sun)*.6); float gl=pow(max(0.,1.-length(q*.9-sun*.55-tilt*.7)),3.); c=c*L+uSunCol*gl*.10*(1.-uNight*.4);
    vec2 bead=fract(q*4.+sd*7.)-.5; vec4 br=h4(floor(q*4.+sd*7.)); if(br.x>.80&&r<.8){ vec2 e=bead-(br.yz-.5)*.5; float b=.05+.09*br.w; float in_=smoothstep(b,b-.02,length(e)); c=mix(c,c*1.35+.02,in_); c+=uSunCol*.9*smoothstep(b*.32,0.,length(e-sun*b*.45))*in_; } }
  else if(kind<1.5){ c=vec3(0); for(int i=0;i<5;i++){ float f=float(i); float len=.97-.155*f,al,ac; float g=petal(q,i<3?9.:7.,f*.37+sd,len,.215-.022*f,al,ac); float al2,ac2; float g2=petal(q+sun*.035,i<3?9.:7.,f*.37+sd,len,.215-.022*f,al2,ac2); c*=1.-.42*g2*(1.-g)*A; 
      vec3 k=mix(vec3(.98,.80,.80),uLook.z>.5?vec3(.93,.90,.95):vec3(.90,.17,.36),smoothstep(.25,1.05,al)); k*=.62+.10*f+.30*smoothstep(0.,.9,al); k*=1.-.28*ac*ac; k*=1.+.10*sin(ac*13.); k*=.94+.22*dot(normalize(q+1e-4),sun); c=mix(c,k,g); A=max(A,g); }
    float m=smoothstep(.225,.205,r); vec3 y=mix(vec3(.96,.62,.08),vec3(.99,.80,.24),fbm(q*30.)); y*=.7+.5*step(.35,fract(a*5.7)); c=mix(c,y,m); float pod=smoothstep(.125,.112,r); vec3 pg=vec3(.50,.58,.13)*(.9+.2*dot(q,sun)*6.); vec2 dt=fract(q*17.)-.5; pg*=1.-.5*smoothstep(.24,.16,length(dt)); c=mix(c,pg,pod); c*=L*1.02*sh; }
  else if(kind<2.5){ vec2 p=q; p.y+=.16*sin(p.x*1.7+sd); float w=.40*pow(max(1.-p.x*p.x,0.),.8)*(1.-.28*p.x); w*=1.+.05*sin(p.x*34.); A=smoothstep(.02,-.02,abs(p.y)-w)*step(abs(p.x),1.); float st=smoothstep(.022,.012,abs(p.y))*smoothstep(1.,.96,p.x*-1.-.0)*step(-1.,p.x); vec3 k1=sd<.35?vec3(.72,.17,.025):sd<.7?vec3(.85,.42,.045):vec3(.42,.36,.055); c=k1*(.62+.7*fbm(p*4.+sd*20.)); float vv=smoothstep(.05,.0,abs(fract(p.x*5.-abs(p.y)*4.2)-.5)-.44+.0); c*=1.-.22*(1.-vv); c=mix(c,c*1.7,st*.6); c*=1.+.35*p.y*sign(sun.y); c*=L*sh; }
  else { float fl=.86+.14*sin(uTime*9.+sd*40.)*sin(uTime*5.3+sd*11.); float al,ac; float g=petal(q,8.,sd,.78,.23,al,ac); vec3 k=mix(vec3(.13,.24,.04),vec3(.28,.40,.08),al)*(1.-.3*ac*ac); c=k*(L+vec3(1.,.42,.10)*1.5*fl*exp(-r*2.1)); A=g; float cup=smoothstep(.36,.34,r); vec3 cl=mix(vec3(.42,.15,.06),vec3(.20,.06,.02),smoothstep(.27,.31,r)); c=mix(c,cl*(L+vec3(1.5,.7,.2)*fl*(1.3-r*2.)),cup); A=max(A,cup); vec2 e=(q-vec2(.05*sin(uTime*7.+sd*9.),.03))*rot(uAt.z); float f=length(e*vec2(1.,.62)+vec2(0,-.05)); c+=vec3(3.4,1.55,.32)*exp(-f*f*52.)*fl+vec3(3.,2.7,1.9)*exp(-f*f*260.)*fl; float halo=exp(-r*r*6.)*.16*fl*smoothstep(1.,.7,r); c+=vec3(1.,.45,.12)*halo*(1.-A); A=max(A,halo); }
  if(uShade!=vec2(0)){ if(kind>2.5)A*=step(r,.75); o=vec4(0,0,0,A*.42); if(A<.01)discard; return; }
  if(A<.01)discard; c*=mix(1.,.62,uStorm); o=vec4(film(c*1.08)*A,A); }`;
