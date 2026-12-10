/* Shared GLSL: uniforms and noise helpers, prepended to both passes. */
export default String.raw`
precision highp float;
uniform vec2 R,OFF,M;
uniform float T,E,TK,SL,KS,DP,BR,IN;
uniform int TH;
uniform vec3 ORB,SC;
uniform vec4 MM;  /* dated moments (ui/moments.js): x Geminids, y Christmas Eve, z Christmas Day snow */
uniform float AMB; /* little touches: 1 shown, 0 hidden (switched off, cards out, asleep); eased */
#define PI 3.14159265
bool LTH(){return TH==3||TH==6||TH==8;} /* the bright themes */
float hash(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
float h2(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float s=0.,a=.5;for(int i=0;i<6;i++){s+=a*n3(p);p=p*2.02+vec3(3.1,1.7,5.3);a*=.5;}return s;}
float fbm4(vec3 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*n3(p);p=p*2.03+vec3(3.1,1.7,5.3);a*=.5;}return s;}
float ridge(vec3 p){float s=0.,a=.5;for(int i=0;i<5;i++){float n=1.-abs(n3(p)*2.-1.);s+=a*n*n;p=p*2.1+vec3(1.3,4.1,2.2);a*=.5;}return s;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
`;
